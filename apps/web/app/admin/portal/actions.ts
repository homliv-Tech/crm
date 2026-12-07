"use server";

import { getWorkOS } from "@workos-inc/authkit-nextjs";
import { and, eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";
import { accountRole } from "@/lib/access-policy";
import { getAccess } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { portalAccounts } from "@/lib/db/schema";

export async function managePortalAccess(_state: string, form: FormData) {
  const access = await getAccess();
  if (access.status !== 200 || access.role !== "admin")
    return "Administrator access is required.";
  const client = z.uuid().safeParse(form.get("client"));
  if (!client.success) return "Choose a CRM client.";
  try {
    const db = getDb();
    if (form.get("action") === "revoke") {
      const userId = z.string().min(1).max(128).safeParse(form.get("userId"));
      if (!userId.success) return "This account is unavailable.";
      await db
        .delete(portalAccounts)
        .where(
          and(
            eq(portalAccounts.userId, userId.data),
            eq(portalAccounts.companyId, client.data),
          ),
        );
    } else if (form.get("action") === "grant") {
      const email = z
        .email()
        .max(254)
        .safeParse(
          String(form.get("email") ?? "")
            .trim()
            .toLowerCase(),
        );
      if (!email.success) return "Enter a valid email address.";
      const users = getWorkOS().userManagement;
      const accounts = await users.listUsers({ email: email.data });
      const user = accounts.data.find(
        (entry) =>
          entry.email.toLowerCase() === email.data && entry.emailVerified,
      );
      if (!user)
        return "Ask the client to accept their invitation and verify this email first.";
      const memberships = await users.listOrganizationMemberships({
        organizationId: access.organizationId,
        userId: user.id,
      });
      if (
        !memberships.data.some(
          (entry) =>
            accountRole(entry, access.organizationId, user.id) === "client",
        )
      )
        return "This account needs an active WorkOS client role.";
      const added = await db
        .insert(portalAccounts)
        .values({ companyId: client.data, userId: user.id, email: email.data })
        .onConflictDoNothing()
        .returning({ id: portalAccounts.userId });
      if (!added.length)
        return "This account is already linked. Revoke its current link to assign it again.";
    } else {
      return "Choose an access action.";
    }
    refresh();
    return "";
  } catch {
    return "Could not update portal access. Refresh and try again.";
  }
}
