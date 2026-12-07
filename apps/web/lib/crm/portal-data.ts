import { and, asc, desc, eq, exists, isNotNull, sql } from "drizzle-orm";
import type { getDb } from "@/lib/db";
import {
  companies,
  deals,
  feeMilestones,
  portalAccounts,
  portalComments,
  projectDecisions,
} from "@/lib/db/schema";

export type PortalScope = { companyId: string; clientUserId?: string };
type Db = ReturnType<typeof getDb>;

function grant(db: Db, scope: PortalScope) {
  if (!scope.clientUserId) return undefined;
  return exists(
    db
      .select({ userId: portalAccounts.userId })
      .from(portalAccounts)
      .where(
        and(
          eq(portalAccounts.companyId, scope.companyId),
          eq(portalAccounts.userId, scope.clientUserId),
        ),
      ),
  );
}

function sharedRequest(db: Db, scope: PortalScope, requestId?: string) {
  return and(
    eq(projectDecisions.companyId, scope.companyId),
    eq(projectDecisions.portalVisible, true),
    requestId ? eq(projectDecisions.id, requestId) : undefined,
    grant(db, scope),
  );
}

const decisionVersion = sql<string>`${projectDecisions}.xmin::text`;

export async function loadPortal(
  db: Db,
  scope: PortalScope,
  requestId?: string,
) {
  const [, [company], projects, invoices, requests, comments] = await db.batch([
    db.execute(sql`set transaction isolation level repeatable read read only`),
    db
      .select({ name: companies.name })
      .from(companies)
      .where(and(eq(companies.id, scope.companyId), grant(db, scope))),
    db
      .select({
        id: deals.id,
        title: deals.title,
        progress: deals.probability,
        phase: deals.stage,
        handover: deals.closeDate,
      })
      .from(deals)
      .where(and(eq(deals.companyId, scope.companyId), grant(db, scope)))
      .orderBy(asc(deals.title), asc(deals.id)),
    db
      .select({
        id: feeMilestones.id,
        projectId: feeMilestones.projectId,
        title: feeMilestones.title,
        amount: feeMilestones.amount,
        receivedAmount: feeMilestones.receivedAmount,
        invoiceNumber: feeMilestones.invoiceNumber,
        invoiceDate: feeMilestones.invoiceDate,
        dueDate: feeMilestones.dueDate,
      })
      .from(feeMilestones)
      .where(
        and(
          eq(feeMilestones.companyId, scope.companyId),
          isNotNull(feeMilestones.invoiceNumber),
          grant(db, scope),
        ),
      )
      .orderBy(desc(feeMilestones.invoiceDate), asc(feeMilestones.id)),
    db
      .select({
        id: projectDecisions.id,
        projectId: projectDecisions.projectId,
        title: projectDecisions.title,
        kind: projectDecisions.kind,
        phase: projectDecisions.phase,
        description: projectDecisions.description,
        dueDate: projectDecisions.dueDate,
        revision: projectDecisions.revision,
        status: projectDecisions.status,
        approvedRevision: projectDecisions.approvedRevision,
        decisionDate: projectDecisions.decisionDate,
        decidedBy: projectDecisions.portalDecidedByName,
        additionalFee: projectDecisions.additionalFee,
        scheduleImpactDays: projectDecisions.scheduleImpactDays,
        version: decisionVersion,
      })
      .from(projectDecisions)
      .where(sharedRequest(db, scope))
      .orderBy(
        asc(sql`${projectDecisions.status} <> 'Pending'`),
        asc(projectDecisions.dueDate),
        asc(projectDecisions.id),
      ),
    db
      .select({
        id: portalComments.id,
        author: portalComments.authorName,
        byClient: portalComments.byClient,
        body: portalComments.body,
        createdAt: portalComments.createdAt,
      })
      .from(portalComments)
      .innerJoin(
        projectDecisions,
        eq(portalComments.decisionId, projectDecisions.id),
      )
      .where(requestId ? sharedRequest(db, scope, requestId) : sql`false`)
      .orderBy(asc(portalComments.createdAt), asc(portalComments.id)),
  ]);
  return company ? { company, projects, invoices, requests, comments } : null;
}

export async function postPortalComment(
  db: Db,
  scope: PortalScope,
  requestId: string,
  author: { id: string; name: string },
  body: string,
) {
  const result = await db.execute(sql`
    insert into ${portalComments} (decision_id, author_id, author_name, by_client, body)
    select ${projectDecisions.id}, ${author.id}, ${author.name}, ${Boolean(scope.clientUserId)}, ${body}
    from ${projectDecisions}
    where ${sharedRequest(db, scope, requestId)}
    for share
    returning id
  `);
  return result.rows.length > 0;
}

export async function recordPortalDecision(
  db: Db,
  scope: PortalScope & { clientUserId: string },
  requestId: string,
  version: string,
  name: string,
  outcome: "Approved" | "Rejected",
) {
  const saved = await db
    .update(projectDecisions)
    .set({
      status: outcome,
      approvedRevision:
        outcome === "Approved" ? sql`${projectDecisions.revision}` : "",
      decisionDate: sql`(now() at time zone 'UTC')::date`,
      portalDecidedAt: sql`now()`,
      portalDecidedBy: scope.clientUserId,
      portalDecidedByName: name,
      updatedAt: sql`now()`,
    })
    .where(
      and(
        sharedRequest(db, scope, requestId),
        eq(projectDecisions.status, "Pending"),
        eq(decisionVersion, version),
      ),
    )
    .returning({ id: projectDecisions.id });
  return saved.length > 0;
}
