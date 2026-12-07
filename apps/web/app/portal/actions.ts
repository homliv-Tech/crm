"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { getPortalAccess } from "@/lib/crm/portal-access";
import { postPortalComment, recordPortalDecision } from "@/lib/crm/portal-data";

export async function respondToRequest(_state: string, form: FormData) {
  const request = z.uuid().safeParse(form.get("requestId"));
  if (!request.success) return "This request is unavailable.";
  try {
    const access = await getPortalAccess(form.get("client"));
    if (access.status !== 200 || !access.canComment)
      return "You no longer have access to this request.";
    const name =
      [access.user.firstName, access.user.lastName].filter(Boolean).join(" ") ||
      (access.role === "client" ? "Client" : "Studio team");
    const action = form.get("action");
    if (action === "comment") {
      const body = z
        .string()
        .trim()
        .min(1)
        .max(4000)
        .safeParse(form.get("body"));
      if (!body.success) return "Enter a comment of 1 to 4,000 characters.";
      if (
        !(await postPortalComment(
          getDb(),
          access.scope,
          request.data,
          { id: access.user.id, name },
          body.data,
        ))
      )
        return "This request is no longer shared.";
    } else {
      const outcome = z.enum(["Approved", "Rejected"]).safeParse(action);
      const version = z
        .string()
        .regex(/^\d{1,10}$/)
        .safeParse(form.get("version"));
      if (access.role !== "client" || !outcome.success || !version.success)
        return "This decision could not be submitted.";
      const saved = await recordPortalDecision(
        getDb(),
        { companyId: access.scope.companyId, clientUserId: access.user.id },
        request.data,
        version.data,
        name,
        outcome.data,
      );
      if (!saved) {
        refresh();
        return "This request changed. Review the latest details before responding.";
      }
    }
    refresh();
    return "";
  } catch {
    return "Could not save your response. Try again.";
  }
}
