import { asc } from "drizzle-orm";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { logout } from "@/app/actions";
import { getDb } from "@/lib/db";
import { companies } from "@/lib/db/schema";
import { getPortalAccess } from "@/lib/crm/portal-access";
import { loadPortal } from "@/lib/crm/portal-data";
import { PortalAccessGuard } from "./portal-controls";
import { portalViews, PortalView } from "./portal-view";
import styles from "./portal.module.css";

export default async function PortalPage({
  searchParams,
}: {
  searchParams: Promise<{ client?: string; view?: string; request?: string }>;
}) {
  const { client, view, request } = await searchParams;
  const access = await getPortalAccess(client);
  if (access.status === 401) redirect("/login?next=%2Fportal");
  if (access.status === 503) {
    return (
      <main className={styles.notice}>
        <h1>Client portal unavailable</h1>
        <p>{access.error}</p>
        <Link href="/login?next=%2Fportal">Back to sign-in</Link>
      </main>
    );
  }
  if (access.status === 403) {
    if ("chooseClient" in access) {
      const clients = await getDb()
        .select({ id: companies.id, name: companies.name })
        .from(companies)
        .orderBy(asc(companies.name));
      return (
        <main className={styles.notice}>
          <Link href="/">Back to CRM</Link>
          <h1>Client portal</h1>
          <p>
            Choose a client to view their portal and approval conversations.
          </p>
          {clients.length ? (
            <ul className={styles.directory}>
              {clients.map((company) => (
                <li key={company.id}>
                  <Link href={`/portal?client=${company.id}`} prefetch={false}>
                    {company.name}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p>No client records yet.</p>
          )}
        </main>
      );
    }
    if ("unassigned" in access)
      return (
        <main className={styles.notice}>
          <h1>Client portal</h1>
          <p>Your studio hasn’t linked this account to a client record yet.</p>
          <form action={logout}>
            <button className={styles.button}>Sign out</button>
          </form>
        </main>
      );
    redirect("/access-denied");
  }

  const requestId = z.uuid().safeParse(request).data;
  const data = await loadPortal(getDb(), access.scope, requestId);
  if (!data) notFound();
  const selected = data.requests.find((entry) => entry.id === requestId);
  if (request !== undefined && !selected) notFound();
  const activeView = selected
    ? "Approvals"
    : (portalViews.find((name) => name.toLowerCase() === view) ?? "Overview");

  return (
    <PortalAccessGuard
      companyId={access.scope.companyId}
      key={access.scope.companyId}
    >
      <PortalView
        data={data}
        view={activeView}
        selected={selected}
        today={new Date().toISOString().slice(0, 10)}
        client={access.role === "client" ? undefined : access.scope.companyId}
        canComment={access.canComment}
      />
    </PortalAccessGuard>
  );
}
