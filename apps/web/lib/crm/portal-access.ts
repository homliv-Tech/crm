import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getAccountAccess } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { portalAccounts } from "@/lib/db/schema";

export async function getPortalAccess(company: unknown) {
  const account = await getAccountAccess();
  if (account.status !== 200) return account;
  if (account.role === "client") {
    const [grant] = await getDb()
      .select({ companyId: portalAccounts.companyId })
      .from(portalAccounts)
      .where(eq(portalAccounts.userId, account.user.id));
    if (!grant) return { status: 403 as const, unassigned: true as const };
    return {
      ...account,
      scope: { companyId: grant.companyId, clientUserId: account.user.id },
      canComment: true,
    };
  }
  const id = z.uuid().safeParse(company);
  if (!id.success) return { status: 403 as const, chooseClient: true as const };
  return {
    ...account,
    scope: { companyId: id.data },
    canComment: account.role !== "viewer",
  };
}
