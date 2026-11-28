import { feeCents, feeMoney } from "./billing";
import type { ProjectSection } from "./project-navigation";
import type { CrmSnapshot } from "./types";

export const ACTION_CATEGORIES = {
  drawings: "Overdue drawings",
  decisions: "Pending client decisions",
  submissions: "Consultant submissions",
  visits: "Upcoming visits",
  invoices: "Unpaid invoices",
} as const;

export type ActionCategory = keyof typeof ACTION_CATEGORIES;

type ActionRecord = {
  id: string;
  companyId: string;
  projectId?: string | null;
  title: string;
};

export type InboxAction = ActionRecord & {
  category: ActionCategory;
  section: ProjectSection;
  date: string;
  dateLabel: "Due" | "Scheduled";
  overdue: boolean;
  status: string;
  detail: string;
};

type InboxSources = Pick<
  CrmSnapshot,
  | "tasks"
  | "projectDeliverables"
  | "projectDecisions"
  | "projectPartners"
  | "projectSubmissions"
  | "feeMilestones"
>;

const drawingTitle =
  /\b(?:drawings?|elevations?|(?:floor|site|space|concept|architectural|construction|lighting|electrical|ceiling|demolition|structural)[ -]plans?|(?:site|furniture|lighting|electrical|services)[ -]layouts?)\b/i;
const visitTitle = /\b(?:visits?|site[ -](?:inspections?|walkthroughs?))\b/i;

export function getInboxActions(source: InboxSources, today: string) {
  const actions: InboxAction[] = [];
  function add(
    record: ActionRecord,
    category: ActionCategory,
    section: ProjectSection,
    date: string,
    status: string,
    detail: string,
    dateLabel: InboxAction["dateLabel"] = "Due",
    overdue = dateLabel === "Due" && date < today,
  ) {
    const { id, companyId, projectId, title } = record;
    actions.push({
      id,
      companyId,
      projectId,
      title,
      category,
      section,
      date,
      dateLabel,
      overdue,
      status: overdue ? `Overdue · ${status}` : status,
      detail,
    });
  }

  function addOpenWork(
    record: ActionRecord & { completed: boolean; dueDate: string | null },
    section: "tasks" | "schedule",
    assignee: string,
  ) {
    const { completed, dueDate, title } = record;
    if (completed || !dueDate) return;
    if (dueDate < today && drawingTitle.test(title)) {
      add(record, "drawings", section, dueDate, "Open", assignee);
    } else if (dueDate >= today && visitTitle.test(title)) {
      add(
        record,
        "visits",
        section,
        dueDate,
        "Upcoming",
        assignee,
        "Scheduled",
      );
    }
  }

  for (const task of source.tasks) addOpenWork(task, "tasks", task.owner);
  for (const deliverable of source.projectDeliverables) {
    addOpenWork(deliverable, "schedule", deliverable.assigneeName);
  }
  for (const decision of source.projectDecisions) {
    if (decision.status !== "Pending") continue;
    add(
      decision,
      "decisions",
      decision.kind === "Design change" ? "changes" : "approvals",
      decision.dueDate,
      "Awaiting decision",
      decision.decisionMaker,
    );
  }
  const partnerNames = new Map(
    source.projectPartners.map((p) => [p.id, p.name]),
  );
  for (const submission of source.projectSubmissions) {
    if (submission.status === "Accepted") continue;
    const submitted = submission.status === "Submitted";
    add(
      submission,
      "submissions",
      "coordination",
      submission.dueDate,
      submitted ? "Ready for review" : submission.status,
      partnerNames.get(submission.partnerId) ?? "",
      "Due",
      !submitted && submission.dueDate < today,
    );
  }
  for (const milestone of source.feeMilestones) {
    if (!milestone.invoiceNumber) continue;
    const received = feeCents(milestone.receivedAmount);
    const balance = feeCents(milestone.amount) - received;
    if (balance <= BigInt(0)) continue;
    add(
      milestone,
      "invoices",
      "fees",
      milestone.dueDate,
      received > BigInt(0) ? "Part paid" : "Unpaid",
      `${milestone.invoiceNumber} · ${feeMoney(balance)} outstanding`,
    );
  }

  return actions.sort(
    (a, b) =>
      Number(b.overdue) - Number(a.overdue) ||
      a.date.localeCompare(b.date) ||
      a.title.localeCompare(b.title),
  );
}
