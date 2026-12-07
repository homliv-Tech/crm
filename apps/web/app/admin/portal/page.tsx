import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAccess } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { companies, portalAccounts } from "@/lib/db/schema";
import { AccessForm } from "./access-form";

export default async function AdminPortalPage() {
  const access = await getAccess();
  if (access.status === 401) redirect("/login");
  if (access.status !== 200 || access.role !== "admin")
    redirect("/access-denied");
  const db = getDb();
  const [clients, accounts] = await db.batch([
    db
      .select({ id: companies.id, name: companies.name })
      .from(companies)
      .orderBy(asc(companies.name)),
    db
      .select({
        userId: portalAccounts.userId,
        email: portalAccounts.email,
        companyId: portalAccounts.companyId,
        companyName: companies.name,
      })
      .from(portalAccounts)
      .innerJoin(companies, eq(companies.id, portalAccounts.companyId))
      .orderBy(asc(companies.name), asc(portalAccounts.email)),
  ]);

  return (
    <main className="mx-auto max-w-4xl space-y-8 p-5 sm:p-8">
      <header className="space-y-3">
        <Link className="text-soft text-sm underline" href="/admin">
          Back to users and access
        </Link>
        <h1 className="text-2xl font-semibold">Client portal access</h1>
      </header>
      <section className="border-border space-y-4 rounded-lg border p-5">
        <h2 className="font-semibold">Link a client account</h2>
        <p className="text-soft text-sm">
          Invite the account with the <strong>client</strong> role from Users
          and access. Once the client accepts, link their email to the CRM
          client record they can view.
        </p>
        <AccessForm clients={clients} />
      </section>
      <section>
        <h2 className="mb-3 font-semibold">Linked accounts</h2>
        {accounts.length ? (
          <ul className="divide-border divide-y">
            {accounts.map((account) => (
              <li
                className="flex flex-wrap items-center justify-between gap-3 py-3"
                key={account.userId}
              >
                <div className="min-w-0 break-words">
                  <Link
                    className="text-sm underline"
                    href={`/portal?client=${account.companyId}`}
                    prefetch={false}
                  >
                    {account.companyName}
                  </Link>
                  <p className="text-soft text-sm">{account.email}</p>
                </div>
                <AccessForm account={account} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-soft text-sm">No client accounts are linked.</p>
        )}
      </section>
    </main>
  );
}
