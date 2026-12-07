import Link from "next/link";
import Image from "next/image";
import { logout } from "@/app/actions";
import { feeCents, feeMoney, milestoneStatus } from "@/lib/crm/billing";
import { DELIVERY_PHASES } from "@/lib/crm/projects";
import type { loadPortal } from "@/lib/crm/portal-data";
import { ResponseForm } from "./portal-controls";
import styles from "./portal.module.css";

export const portalViews = [
  "Overview",
  "Projects",
  "Invoices",
  "Approvals",
] as const;
export type PortalViewName = (typeof portalViews)[number];
type PortalData = NonNullable<Awaited<ReturnType<typeof loadPortal>>>;
type Approval = PortalData["requests"][number];

const calendar = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeZone: "UTC",
});
function dateLabel(date: string) {
  return calendar.format(new Date(`${date}T00:00:00Z`));
}
function tone(status: string) {
  if (["Paid", "Approved"].includes(status)) return styles.positive;
  if (["Overdue", "Rejected"].includes(status)) return styles.negative;
  return status === "Pending" ? styles.pending : styles.meta;
}

export function PortalView({
  data,
  view,
  selected,
  client,
  canComment,
  today,
}: {
  data: PortalData;
  view: PortalViewName;
  selected?: Approval;
  client?: string;
  canComment: boolean;
  today: string;
}) {
  const { company, projects, invoices, requests, comments } = data;
  const pending = requests.filter((request) => request.status === "Pending");
  const overview = view === "Overview";
  const projectNames = new Map(
    projects.map((project) => [project.id, project.title]),
  );
  const href = (destination: PortalViewName, request?: string) => {
    const query = new URLSearchParams();
    if (client) query.set("client", client);
    if (destination !== "Overview")
      query.set("view", destination.toLowerCase());
    if (request) query.set("request", request);
    return query.size ? `/portal?${query}` : "/portal";
  };

  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <Link href={href("Overview")} className={styles.brand} prefetch={false}>
          <Image src="/icon.svg" unoptimized alt="" width={28} height={28} />
          Client portal
        </Link>
        <nav aria-label="Client portal">
          {portalViews.map((name) => (
            <Link
              key={name}
              href={href(name)}
              prefetch={false}
              aria-current={view === name ? "page" : undefined}
            >
              {name}
            </Link>
          ))}
        </nav>
      </aside>
      <div className={styles.workspace}>
        <header className={styles.topbar}>
          <span className={styles.company}>{company.name}</span>
          {client ? (
            <Link className={styles.utility} href="/portal" prefetch={false}>
              Switch client
            </Link>
          ) : (
            <form action={logout}>
              <button className={styles.utility}>Sign out</button>
            </form>
          )}
        </header>
        <main className={styles.canvas}>
          <header className={styles.title}>
            <h1>
              {selected ? selected.title : overview ? "Project overview" : view}
            </h1>
            {overview && (
              <p>
                {pending.length ? (
                  <Link
                    href={href("Approvals", pending[0].id)}
                    prefetch={false}
                  >
                    {pending.length}{" "}
                    {pending.length === 1 ? "request needs" : "requests need"} a
                    decision
                  </Link>
                ) : (
                  "No approval requests awaiting a decision."
                )}
              </p>
            )}
            {selected && (
              <p>
                <Link href={href("Approvals")} prefetch={false}>
                  Back to approvals
                </Link>
              </p>
            )}
          </header>

          {selected ? (
            <div className={styles.grid}>
              <section className={styles.panel}>
                <h2>Approval request</h2>
                <dl className={styles.facts}>
                  <div>
                    <dt>Project</dt>
                    <dd>{projectNames.get(selected.projectId)}</dd>
                  </div>
                  <div>
                    <dt>Type</dt>
                    <dd>{selected.kind}</dd>
                  </div>
                  <div>
                    <dt>Phase</dt>
                    <dd>{selected.phase}</dd>
                  </div>
                  <div>
                    <dt>Revision for review</dt>
                    <dd>{selected.revision}</dd>
                  </div>
                  <div>
                    <dt>Decision deadline</dt>
                    <dd>{dateLabel(selected.dueDate)}</dd>
                  </div>
                  <div>
                    <dt>Status</dt>
                    <dd className={tone(selected.status)}>{selected.status}</dd>
                  </div>
                  {selected.decisionDate && (
                    <div>
                      <dt>Decision date</dt>
                      <dd>{dateLabel(selected.decisionDate)}</dd>
                    </div>
                  )}
                  {selected.decidedBy && (
                    <div>
                      <dt>Decided by</dt>
                      <dd>{selected.decidedBy}</dd>
                    </div>
                  )}
                  {selected.approvedRevision && (
                    <div>
                      <dt>Approved revision</dt>
                      <dd>{selected.approvedRevision}</dd>
                    </div>
                  )}
                  {selected.kind === "Design change" && (
                    <>
                      <div>
                        <dt>Additional fee</dt>
                        <dd>{feeMoney(feeCents(selected.additionalFee))}</dd>
                      </div>
                      <div>
                        <dt>Schedule impact</dt>
                        <dd>
                          {selected.scheduleImpactDays === 0
                            ? "No change"
                            : `${Math.abs(selected.scheduleImpactDays)} days ${selected.scheduleImpactDays > 0 ? "later" : "earlier"}`}
                        </dd>
                      </div>
                    </>
                  )}
                </dl>
                {selected.description && (
                  <p className={styles.body}>{selected.description}</p>
                )}
                {!client && selected.status === "Pending" && (
                  <div className={styles.response}>
                    <ResponseForm
                      key={selected.version}
                      requestId={selected.id}
                      version={selected.version}
                    />
                  </div>
                )}
              </section>
              <section className={`${styles.panel} ${styles.discussion}`}>
                <h2>Comments</h2>
                {comments.length ? (
                  <ol className={styles.list}>
                    {comments.map((comment) => (
                      <li className={styles.comment} key={comment.id}>
                        <div>
                          <strong>{comment.author}</strong>
                          <span className={styles.meta}>
                            {" "}
                            · {comment.byClient ? "Client" : "Studio"}
                          </span>
                        </div>
                        <time
                          className={styles.meta}
                          dateTime={comment.createdAt.toISOString()}
                        >
                          {calendar.format(comment.createdAt)}
                        </time>
                        <p className={styles.body}>{comment.body}</p>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className={styles.empty}>No comments yet.</p>
                )}
                {canComment && (
                  <div className={styles.response}>
                    <ResponseForm
                      key={selected.id}
                      requestId={selected.id}
                      client={client}
                    />
                  </div>
                )}
              </section>
            </div>
          ) : (
            <div className={`${styles.grid} ${styles.summaryGrid}`}>
              {(overview || view === "Projects") && (
                <section className={`${styles.panel} ${styles.projects}`}>
                  <div className={styles.panelHeader}>
                    <h2>Project progress</h2>
                    {overview && projects.length > 2 && (
                      <Link href={href("Projects")} prefetch={false}>
                        All projects
                      </Link>
                    )}
                  </div>
                  {projects.length ? (
                    <ul className={styles.list}>
                      {(overview ? projects.slice(0, 2) : projects).map(
                        (project) => (
                          <li className={styles.project} key={project.id}>
                            <div className={styles.row}>
                              <div>
                                <h3>{project.title}</h3>
                                <p className={styles.meta}>{project.phase}</p>
                              </div>
                              <strong className={styles.percent}>
                                {project.progress}%
                              </strong>
                            </div>
                            <progress
                              className={styles.progress}
                              value={project.progress}
                              max={100}
                              aria-label={`${project.title} progress`}
                            />
                            <ol
                              className={styles.phases}
                              aria-label="Delivery phases"
                            >
                              {DELIVERY_PHASES.map((phase) => (
                                <li
                                  key={phase}
                                  aria-current={
                                    project.phase === phase ? "step" : undefined
                                  }
                                >
                                  {phase}
                                </li>
                              ))}
                            </ol>
                            <p className={styles.meta}>
                              Target handover ·{" "}
                              {project.handover
                                ? dateLabel(project.handover)
                                : "Not scheduled"}
                            </p>
                          </li>
                        ),
                      )}
                    </ul>
                  ) : (
                    <p className={styles.empty}>
                      Your studio hasn’t added any projects yet.
                    </p>
                  )}
                </section>
              )}

              {(overview || view === "Approvals") && (
                <section className={styles.panel}>
                  <div className={styles.panelHeader}>
                    <h2>Approval requests</h2>
                    {overview && requests.length > 3 && (
                      <Link href={href("Approvals")} prefetch={false}>
                        All approvals
                      </Link>
                    )}
                  </div>
                  {requests.length ? (
                    <ul className={styles.list}>
                      {(overview ? requests.slice(0, 3) : requests).map(
                        (request) => (
                          <li key={request.id}>
                            <Link
                              className={`${styles.row} ${styles.request}`}
                              href={href("Approvals", request.id)}
                              prefetch={false}
                            >
                              <div>
                                <h3>{request.title}</h3>
                                <p className={styles.meta}>
                                  {projectNames.get(request.projectId)} ·{" "}
                                  {request.revision}
                                </p>
                              </div>
                              <div className={styles.amount}>
                                <span className={tone(request.status)}>
                                  {request.status}
                                </span>
                                <p className={styles.meta}>
                                  {request.decisionDate
                                    ? dateLabel(request.decisionDate)
                                    : `Due ${dateLabel(request.dueDate)}`}
                                </p>
                              </div>
                            </Link>
                          </li>
                        ),
                      )}
                    </ul>
                  ) : (
                    <p className={styles.empty}>
                      Your studio hasn’t shared any approval requests yet.
                    </p>
                  )}
                </section>
              )}

              {(overview || view === "Invoices") && (
                <section className={styles.panel}>
                  <div className={styles.panelHeader}>
                    <h2>Invoices</h2>
                    {overview && invoices.length > 3 && (
                      <Link href={href("Invoices")} prefetch={false}>
                        All invoices
                      </Link>
                    )}
                  </div>
                  {invoices.length ? (
                    <ul className={styles.list}>
                      {(overview ? invoices.slice(0, 3) : invoices).map(
                        (invoice) => {
                          const status = milestoneStatus(invoice, today);
                          const balance =
                            feeCents(invoice.amount) -
                            feeCents(invoice.receivedAmount);
                          return (
                            <li className={styles.row} key={invoice.id}>
                              <div>
                                <h3>
                                  {invoice.invoiceNumber} · {invoice.title}
                                </h3>
                                <p className={styles.meta}>
                                  {projectNames.get(invoice.projectId)}
                                </p>
                                <p className={styles.meta}>
                                  {invoice.invoiceDate &&
                                    `Issued ${dateLabel(invoice.invoiceDate)} · `}
                                  Due {dateLabel(invoice.dueDate)}
                                </p>
                              </div>
                              <div className={styles.amount}>
                                <strong>
                                  {feeMoney(feeCents(invoice.amount))}
                                </strong>
                                <p className={tone(status)}>{status}</p>
                                {balance > BigInt(0) &&
                                  balance !== feeCents(invoice.amount) && (
                                    <p className={styles.meta}>
                                      {feeMoney(balance)} due
                                    </p>
                                  )}
                              </div>
                            </li>
                          );
                        },
                      )}
                    </ul>
                  ) : (
                    <p className={styles.empty}>
                      Your studio hasn’t issued any invoices yet.
                    </p>
                  )}
                </section>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
