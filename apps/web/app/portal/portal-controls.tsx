"use client";

import { useActionState, useEffect, useState, type ReactNode } from "react";
import { respondToRequest } from "./actions";
import styles from "./portal.module.css";

export function PortalAccessGuard({
  companyId,
  children,
}: {
  companyId: string;
  children: ReactNode;
}) {
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    const verify = async () => {
      if (pending || document.visibilityState !== "visible") return;
      pending = true;
      try {
        const response = await fetch(`/api/portal/access?client=${companyId}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!controller.signal.aborted && response.status !== 204)
          setUnavailable(true);
      } catch {
        if (!controller.signal.aborted) setUnavailable(true);
      } finally {
        pending = false;
      }
    };
    void verify();
    const interval = window.setInterval(verify, 5000);
    window.addEventListener("focus", verify);
    window.addEventListener("pageshow", verify);
    document.addEventListener("visibilitychange", verify);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      window.removeEventListener("focus", verify);
      window.removeEventListener("pageshow", verify);
      document.removeEventListener("visibilitychange", verify);
    };
  }, [companyId]);
  if (unavailable)
    return (
      <main className={styles.notice}>
        <h1>Portal access unavailable</h1>
        <p role="alert">Your access could not be verified.</p>
        <button
          className={styles.button}
          onClick={() => window.location.reload()}
        >
          Try again
        </button>
      </main>
    );
  return children;
}

export function ResponseForm({
  requestId,
  client,
  version,
}: {
  requestId: string;
  client?: string;
  version?: string;
}) {
  const [body, setBody] = useState("");
  const [outcome, setOutcome] = useState("");
  const [error, action, pending] = useActionState(
    async (state: string, form: FormData) => {
      form.set("action", version ? outcome : "comment");
      const result = await respondToRequest(state, form);
      if (!result) setBody("");
      return result;
    },
    "",
  );

  return (
    <form action={action} className={styles.form}>
      <input type="hidden" name="requestId" value={requestId} />
      {client && <input type="hidden" name="client" value={client} />}
      {version ? (
        <>
          <input type="hidden" name="version" value={version} />
          <label>
            Decision
            <select
              required
              value={outcome}
              onChange={(event) => setOutcome(event.target.value)}
              disabled={pending}
            >
              <option value="" disabled>
                Choose a decision
              </option>
              <option value="Approved">Approve revision</option>
              <option value="Rejected">Reject revision</option>
            </select>
          </label>
          <p className={styles.meta}>
            Your name and the decision date will be recorded.
          </p>
        </>
      ) : (
        <label>
          Add a comment
          <textarea
            name="body"
            required
            rows={3}
            maxLength={4000}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            disabled={pending}
          />
        </label>
      )}
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      <button
        className={version ? styles.primary : styles.button}
        disabled={pending || (version ? !outcome : !body.trim())}
      >
        {pending ? "Saving…" : version ? "Record decision" : "Post comment"}
      </button>
    </form>
  );
}
