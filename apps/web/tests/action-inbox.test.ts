import assert from "node:assert/strict";
import { test } from "node:test";
import { getInboxActions } from "../lib/crm/action-inbox";
import type {
  FeeMilestone,
  ProjectDecision,
  ProjectDeliverable,
  ProjectSubmission,
  Task,
} from "../lib/crm/types";

const today = "2026-11-28";
const yesterday = "2026-11-27";
const tomorrow = "2026-11-29";
const scope = { companyId: "client", projectId: "project" };
const empty = {
  tasks: [],
  projectDeliverables: [],
  projectDecisions: [],
  projectPartners: [],
  projectSubmissions: [],
  feeMilestones: [],
};

test("drawing and visit reminders use the due date, title, and completion state", () => {
  const task = (
    id: string,
    title: string,
    dueDate: string,
    completed = false,
  ): Task => ({
    ...scope,
    id,
    title,
    dueDate,
    completed,
    owner: "Designer",
  });
  const deliverable: ProjectDeliverable = {
    ...scope,
    id: "deliverable",
    title: "Floor plans",
    dueDate: yesterday,
    phase: "Detailed design",
    assigneeName: "Designer",
    assigneeId: null,
    rowVersion: "1",
    notes: "",
    completed: false,
    completedAt: null,
    templateKey: null,
    templateItemKey: null,
  };
  const actions = getInboxActions(
    {
      ...empty,
      tasks: [
        task("completed", "Issue drawings", yesterday, true),
        task("overdue", "Review drawings", yesterday),
        task("due-today", "Review drawings", today),
        task("past-visit", "Site visit", yesterday),
        task("today-visit", "Site visit", today),
        task("next-visit", "Site inspection", tomorrow),
        task("general", "Confirm plans for the meeting", yesterday),
      ],
      projectDeliverables: [
        deliverable,
        { ...deliverable, id: "undated", dueDate: null },
      ],
    },
    today,
  );
  assert.deepEqual(
    actions.map(({ id, category, section, overdue }) => [
      id,
      category,
      section,
      overdue,
    ]),
    [
      ["deliverable", "drawings", "schedule", true],
      ["overdue", "drawings", "tasks", true],
      ["today-visit", "visits", "tasks", false],
      ["next-visit", "visits", "tasks", false],
    ],
  );
});

test("resolved records clear and partially paid invoices show the remaining balance", () => {
  const decision: ProjectDecision = {
    ...scope,
    id: "decision",
    title: "Approve joinery",
    kind: "Design change",
    phase: "Detailed design",
    description: "",
    decisionMaker: "Client",
    dueDate: tomorrow,
    revision: "A",
    status: "Pending",
    approvedRevision: "",
    decisionDate: null,
    decisionNote: "",
    additionalFee: "0",
    scheduleImpactDays: 0,
  };
  const submission: ProjectSubmission = {
    ...scope,
    id: "submission",
    partnerId: "partner",
    title: "Structural details",
    dueDate: yesterday,
    status: "Submitted",
    url: "",
    notes: "",
  };
  const milestone: FeeMilestone = {
    ...scope,
    id: "invoice",
    title: "Design fees",
    phase: "Concept design",
    amount: "2500.00",
    receivedAmount: "1500.25",
    dueDate: yesterday,
    invoiceNumber: "INV-01",
    invoiceDate: "2026-11-20",
    quotationId: null,
    notes: "",
  };
  const actions = getInboxActions(
    {
      ...empty,
      projectDecisions: [
        decision,
        { ...decision, id: "approved", status: "Approved" },
      ],
      projectSubmissions: [
        submission,
        { ...submission, id: "accepted", status: "Accepted" },
        { ...submission, id: "changes", status: "Changes requested" },
      ],
      feeMilestones: [
        milestone,
        { ...milestone, id: "paid", receivedAmount: "2500.00" },
        { ...milestone, id: "planned", invoiceNumber: null, invoiceDate: null },
      ],
    },
    today,
  );
  assert.deepEqual(
    actions.map(({ id, category, section, status }) => [
      id,
      category,
      section,
      status,
    ]),
    [
      ["invoice", "invoices", "fees", "Overdue · Part paid"],
      ["changes", "submissions", "coordination", "Overdue · Changes requested"],
      ["submission", "submissions", "coordination", "Ready for review"],
      ["decision", "decisions", "changes", "Awaiting decision"],
    ],
  );
  assert.equal(actions[0].detail, "INV-01 · ₹999.75 outstanding");
});
