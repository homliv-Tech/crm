import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { eq, sql, type SQLWrapper } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { accountRole, membershipRole } from "../lib/access-policy";
import {
  loadPortal,
  postPortalComment,
  recordPortalDecision,
} from "../lib/crm/portal-data";
import type { getDb } from "../lib/db";
import * as schema from "../lib/db/schema";
import { createDecisionHandler } from "../lib/crm/decision-handler";

test("a WorkOS client membership grants sign-in without a studio role", () => {
  const membership = {
    organizationId: "org_studio",
    userId: "user_client",
    status: "active",
    role: { slug: "client" },
  };
  assert.equal(accountRole(membership, "org_studio", "user_client"), "client");
  assert.equal(membershipRole(membership, "org_studio", "user_client"), null);
  assert.equal(
    accountRole(
      {
        ...membership,
        roles: [{ slug: "client" }, { slug: "viewer" }],
      },
      "org_studio",
      "user_client",
    ),
    null,
  );
  assert.equal(
    accountRole(
      { ...membership, status: "inactive" },
      "org_studio",
      "user_client",
    ),
    null,
  );
  assert.equal(accountRole(membership, "org_other", "user_client"), null);
});

test("portal queries isolate accounts and preserve client decisions on shared revisions", async () => {
  const pg = new PGlite();
  try {
    const db = drizzle(pg, { schema });
    await migrate(db, { migrationsFolder: "./drizzle" });
    const migration = readMigrationFiles({ migrationsFolder: "./drizzle" })[10];
    for (const statement of migration.sql) await db.execute(sql.raw(statement));
    const portalDb = Object.assign(db, {
      batch: (queries: (SQLWrapper & PromiseLike<unknown>)[]) =>
        Promise.all([undefined, ...queries.slice(1)]),
    }) as unknown as ReturnType<typeof getDb>;
    const [client, other] = await db
      .insert(schema.companies)
      .values([
        { name: "Birch Residence", owner: "Studio" },
        { name: "Linden House", owner: "Studio" },
      ])
      .returning();
    const [project, otherProject] = await db
      .insert(schema.deals)
      .values([
        {
          companyId: client.id,
          title: "Birch design",
          owner: "Studio",
          brief: "Private brief",
          probability: 40,
        },
        { companyId: other.id, title: "Linden design", owner: "Studio" },
      ])
      .returning();
    const scope = { companyId: client.id, clientUserId: "user_birch" };
    await db.insert(schema.portalAccounts).values({
      companyId: client.id,
      userId: scope.clientUserId,
      email: "client@example.com",
    });
    const invoice = {
      title: "Concept design",
      phase: "Concept design",
      amount: "25000.00",
      dueDate: "2027-01-20",
    } as const;
    await db.insert(schema.feeMilestones).values([
      {
        ...invoice,
        companyId: client.id,
        projectId: project.id,
        invoiceNumber: "B-104",
        invoiceDate: "2027-01-03",
        notes: "Internal notes",
      },
      {
        ...invoice,
        companyId: client.id,
        projectId: project.id,
        title: "Unissued",
      },
      {
        ...invoice,
        companyId: other.id,
        projectId: otherProject.id,
        invoiceNumber: "L-106",
        invoiceDate: "2027-01-03",
      },
    ]);
    const details = {
      companyId: client.id,
      projectId: project.id,
      title: "Kitchen layout",
      kind: "Approval",
      phase: "Concept design",
      revision: "Rev B",
      decisionMaker: "Homeowner",
      dueDate: "2027-01-20",
      decisionNote: "Internal evidence",
    } as const;
    const [shared, draft, foreign] = await db
      .insert(schema.projectDecisions)
      .values([
        { ...details, portalVisible: true },
        { ...details, title: "Internal draft" },
        {
          ...details,
          companyId: other.id,
          projectId: otherProject.id,
          portalVisible: true,
        },
      ])
      .returning();

    const initial = await loadPortal(portalDb, scope);
    assert.ok(initial);
    assert.deepEqual(
      initial.projects.map(({ id, progress }) => ({ id, progress })),
      [{ id: project.id, progress: 40 }],
    );
    assert.equal("brief" in initial.projects[0], false);
    assert.deepEqual(
      initial.invoices.map((row) => row.invoiceNumber),
      ["B-104"],
    );
    assert.equal("notes" in initial.invoices[0], false);
    assert.deepEqual(
      initial.requests.map((row) => row.id),
      [shared.id],
    );
    assert.equal("decisionNote" in initial.requests[0], false);
    assert.equal(
      await loadPortal(portalDb, { ...scope, companyId: other.id }),
      null,
    );

    const author = { id: scope.clientUserId, name: "Birch client" };
    assert.equal(
      await postPortalComment(
        portalDb,
        scope,
        foreign.id,
        author,
        "Other account",
      ),
      false,
    );
    assert.equal(
      await postPortalComment(portalDb, scope, draft.id, author, "Draft"),
      false,
    );
    assert.equal(
      await postPortalComment(
        portalDb,
        scope,
        shared.id,
        author,
        "The island location works.",
      ),
      true,
    );
    assert.equal(
      await postPortalComment(
        portalDb,
        { companyId: client.id },
        shared.id,
        { id: "user_studio", name: "Studio lead" },
        "Thanks.",
      ),
      true,
    );

    const stale = initial.requests[0].version;
    await db
      .update(schema.projectDecisions)
      .set({ revision: "Rev C", updatedAt: new Date("2027-01-04") })
      .where(eq(schema.projectDecisions.id, shared.id));
    assert.equal(
      await recordPortalDecision(
        portalDb,
        scope,
        shared.id,
        stale,
        author.name,
        "Approved",
      ),
      false,
    );
    const thread = await loadPortal(portalDb, scope, shared.id);
    assert.ok(thread);
    assert.deepEqual(
      thread.comments.map((comment) => comment.byClient).sort(),
      [false, true],
    );
    assert.ok(
      thread.comments.every((comment) => comment.createdAt instanceof Date),
    );
    const version = thread.requests[0].version;
    const results = await Promise.all([
      recordPortalDecision(
        portalDb,
        scope,
        shared.id,
        version,
        author.name,
        "Approved",
      ),
      recordPortalDecision(
        portalDb,
        scope,
        shared.id,
        version,
        author.name,
        "Approved",
      ),
    ]);
    assert.equal(results.filter(Boolean).length, 1);
    const outcome = await loadPortal(portalDb, scope, shared.id);
    assert.equal(outcome?.requests[0].approvedRevision, "Rev C");
    assert.equal(outcome?.requests[0].decidedBy, author.name);
    assert.match(
      outcome?.requests[0].decisionDate ?? "",
      /^\d{4}-\d{2}-\d{2}$/,
    );

    const mutate = createDecisionHandler({
      getDb: () => portalDb,
      authorize: async () => ({}),
    });
    for (const method of ["PATCH", "DELETE"]) {
      const response = await mutate(
        new Request("https://crm.example/api/crm/projectDecisions", {
          method,
          headers: { origin: "https://crm.example" },
          body: JSON.stringify({ ...details, id: shared.id }),
        }),
      );
      assert.equal(response.status, 409);
    }

    await db
      .delete(schema.portalAccounts)
      .where(eq(schema.portalAccounts.userId, scope.clientUserId));
    assert.equal(await loadPortal(portalDb, scope), null);
    assert.equal(
      await postPortalComment(portalDb, scope, shared.id, author, "Revoked"),
      false,
    );
  } finally {
    await pg.close();
  }
});
