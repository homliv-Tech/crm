"use client";

import { useActionState } from "react";
import { managePortalAccess } from "./actions";

export function AccessForm({
  clients,
  account,
}: {
  clients?: { id: string; name: string }[];
  account?: { companyId: string; userId: string; email: string };
}) {
  const [error, action, pending] = useActionState(managePortalAccess, "");

  return (
    <form action={action} className="space-y-3">
      {account ? (
        <>
          <input type="hidden" name="action" value="revoke" />
          <input type="hidden" name="client" value={account.companyId} />
          <input type="hidden" name="userId" value={account.userId} />
        </>
      ) : (
        <div className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="action" value="grant" />
          <label className="flex flex-col gap-2 text-sm">
            Client record
            <select
              required
              name="client"
              defaultValue=""
              className="border-input h-10 rounded-lg border px-3"
            >
              <option value="" disabled>
                Choose a client
              </option>
              {clients?.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-2 text-sm">
            Client email
            <input
              required
              name="email"
              type="email"
              autoComplete="email"
              maxLength={254}
              className="border-input h-10 rounded-lg border px-3"
            />
          </label>
          <button
            disabled={pending || !clients?.length}
            className="bg-foreground text-background min-h-10 rounded-lg px-4 text-sm disabled:opacity-50"
          >
            {pending ? "Linking…" : "Link account"}
          </button>
        </div>
      )}
      {account && (
        <button
          disabled={pending}
          aria-label={`Revoke access for ${account.email}`}
          className="border-input min-h-10 rounded-lg border px-3 text-sm disabled:opacity-50"
        >
          {pending ? "Revoking…" : "Revoke access"}
        </button>
      )}
      {error && (
        <p role="alert" className="text-danger text-sm">
          {error}
        </p>
      )}
    </form>
  );
}
