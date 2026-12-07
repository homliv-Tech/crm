"use client";

import {
  createContext,
  useContext,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/_ui/dialog";
import { captureSchedulingEditVersion } from "@/lib/crm/scheduling-assignment";
import CoordinationFields from "./coordination-fields";
import SchedulingFields from "./scheduling-fields";
import BillingFields from "./billing-fields";
import DecisionFields from "./decision-fields";
import Button from "@/components/_ui/button";
import { Input } from "@/components/_ui/input";
import { projectDetailsPayload } from "@/lib/crm/project-edit";
import { PROJECT_PHASES, type ProjectPhase } from "@/lib/crm/projects";
import { SEGMENTS, STAGES } from "@/data/companies";
import type { Entity } from "@/lib/crm/validation";
import { useCompaniesStore } from "@/stores/companies-store";

type RecordData = Record<string, unknown>;
type Editor = {
  entity: Entity;
  record?: RecordData;
  companyId?: string;
  projectId?: string;
};
const EditorContext = createContext<(editor: Editor) => void>(() => {});
export const useCrmEditor = () => useContext(EditorContext);
const labels: Record<Entity, string> = {
  projectPartners: "project partner",
  projectSubmissions: "submission",
  phaseSchedules: "phase schedule",
  projectDeliverables: "deliverable",
  feeMilestones: "fee milestone",
  paymentReceipts: "payment receipt",
  projectFiles: "file link",
  projectDecisions: "approval or design change",
  companies: "client",
  contacts: "contact",
  deals: "project",
  tasks: "task",
  activities: "activity",
};
export const selectClass =
  "h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary";

export function CrmEditorProvider({ children }: { children: ReactNode }) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const canWrite = useCompaniesStore((s) => s.canWrite);
  return (
    <EditorContext.Provider
      value={(editor) => {
        if (canWrite) setEditor(editor);
      }}
    >
      {children}
      {editor && canWrite && (
        <RecordForm
          key={`${editor.entity}-${editor.record?.id ?? "new"}`}
          editor={editor}
          close={() => setEditor(null)}
        />
      )}
    </EditorContext.Provider>
  );
}

function RecordForm({
  editor: { entity, record = {}, companyId, projectId },
  close,
}: {
  editor: Editor;
  close: () => void;
}) {
  const companies = useCompaniesStore((s) => s.companies);
  const projects = useCompaniesStore((s) => s.deals);
  const [selectedClient, setSelectedClient] = useState(
    String(record.companyId ?? companyId ?? companies[0]?.id ?? ""),
  );
  const [selectedProject, setSelectedProject] = useState(
    String(record.projectId ?? projectId ?? ""),
  );
  const [selectedPartner, setSelectedPartner] = useState(
    String(record.partnerId ?? ""),
  );
  const saving = useCompaniesStore((s) => s.saving);
  const mutate = useCompaniesStore((s) => s.mutate);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [editVersion] = useState(() =>
    captureSchedulingEditVersion(entity, record),
  );
  const edit = Boolean(record.id);
  const title = `${edit ? "Edit" : "New"} ${labels[entity]}`;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const values = Object.fromEntries(formData);
    const data: RecordData = {
      ...values,
      ...(edit ? { id: record.id } : {}),
      ...editVersion,
    };
    if (entity === "companies") data.tags = formData.getAll("tags");
    if (entity === "tasks" || entity === "projectDeliverables")
      data.completed = values.completed === "on";
    if (entity === "projectDecisions")
      data.portalVisible = values.portalVisible === "on";
    if (entity === "activities")
      data.occurredAt = record.occurredAt ?? new Date().toISOString();
    const payload =
      entity === "deals" && edit
        ? projectDetailsPayload(data, record.stage as ProjectPhase)
        : data;
    if (await mutate(entity, edit ? "PATCH" : "POST", payload)) close();
    else setError(useCompaniesStore.getState().error);
  }
  function field(
    name: string,
    label: string,
    type = "text",
    required = false,
    fallback: unknown = "",
  ) {
    return (
      <label className="flex flex-col gap-2 text-sm" key={name}>
        {label}
        <Input
          name={name}
          type={type}
          defaultValue={String(record[name] ?? fallback)}
          required={required}
          maxLength={
            name === "siteAddress" ? 1000 : type === "text" ? 200 : undefined
          }
          min={type === "number" ? 0 : undefined}
          max={name === "probability" ? 100 : undefined}
          step={name === "value" ? "0.01" : undefined}
        />
      </label>
    );
  }
  function select(
    name: string,
    label: string,
    options: { value: string; label: string }[],
    fallback = "",
  ) {
    return (
      <label className="flex flex-col gap-2 text-sm" key={name}>
        {label}
        <select
          name={name}
          className={selectClass}
          required
          defaultValue={String(record[name] ?? fallback ?? options[0]?.value)}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
    );
  }
  const owner = () =>
    field("owner", "Lead architect", "text", true, "Unassigned");
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) close();
      }}
    >
      <DialogContent className="max-w-[520px]">
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
              Save this {labels[entity]} to your workspace.
            </DialogDescription>
          </DialogHeader>
          <div className="grid max-h-[65dvh] gap-4 overflow-y-auto p-5">
            {entity !== "companies" && (
              <label className="flex flex-col gap-2 text-sm">
                Client
                <select
                  name="companyId"
                  className={selectClass}
                  required
                  value={selectedClient}
                  onChange={(e) => {
                    setSelectedClient(e.target.value);
                    setSelectedProject("");
                    setSelectedPartner("");
                  }}
                  disabled={
                    Boolean(projectId) ||
                    ([
                      "deals",
                      "projectDecisions",
                      "feeMilestones",
                      "paymentReceipts",
                      "phaseSchedules",
                      "projectDeliverables",
                      "projectPartners",
                      "projectSubmissions",
                    ].includes(entity) &&
                      edit)
                  }
                >
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {(Boolean(projectId) ||
                  ([
                    "deals",
                    "projectDecisions",
                    "feeMilestones",
                    "paymentReceipts",
                    "phaseSchedules",
                    "projectDeliverables",
                    "projectPartners",
                    "projectSubmissions",
                  ].includes(entity) &&
                    edit)) && (
                  <input
                    type="hidden"
                    name="companyId"
                    value={selectedClient}
                  />
                )}
              </label>
            )}
            {[
              "tasks",
              "contacts",
              "activities",
              "projectFiles",
              "projectDecisions",
              "feeMilestones",
              "paymentReceipts",
              "phaseSchedules",
              "projectDeliverables",
              "projectPartners",
              "projectSubmissions",
            ].includes(entity) && (
              <label className="flex flex-col gap-2 text-sm">
                Project
                <select
                  name="projectId"
                  className={selectClass}
                  value={selectedProject}
                  required={[
                    "projectFiles",
                    "projectDecisions",
                    "feeMilestones",
                    "paymentReceipts",
                    "phaseSchedules",
                    "projectDeliverables",
                    "projectPartners",
                    "projectSubmissions",
                  ].includes(entity)}
                  disabled={
                    [
                      "projectDecisions",
                      "feeMilestones",
                      "paymentReceipts",
                      "phaseSchedules",
                      "projectDeliverables",
                      "projectPartners",
                      "projectSubmissions",
                    ].includes(entity) &&
                    (edit || Boolean(projectId))
                  }
                  onChange={(e) => {
                    setSelectedProject(e.target.value);
                    setSelectedPartner("");
                  }}
                >
                  <option value="">
                    {[
                      "projectFiles",
                      "projectDecisions",
                      "feeMilestones",
                      "paymentReceipts",
                      "phaseSchedules",
                      "projectDeliverables",
                      "projectPartners",
                      "projectSubmissions",
                    ].includes(entity)
                      ? "Choose a project"
                      : "Client only"}
                  </option>
                  {projects
                    .filter((p) => p.companyId === selectedClient)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                </select>
                {[
                  "projectDecisions",
                  "feeMilestones",
                  "paymentReceipts",
                  "phaseSchedules",
                  "projectDeliverables",
                  "projectPartners",
                  "projectSubmissions",
                ].includes(entity) &&
                  (edit || Boolean(projectId)) && (
                    <input
                      type="hidden"
                      name="projectId"
                      value={selectedProject}
                    />
                  )}
              </label>
            )}
            {(entity === "phaseSchedules" ||
              entity === "projectDeliverables") && (
              <SchedulingFields
                key={`${entity}-${selectedProject}`}
                entity={entity}
                record={record}
                projectId={selectedProject}
                inputClass={selectClass}
              />
            )}
            {(entity === "feeMilestones" || entity === "paymentReceipts") && (
              <BillingFields
                key={`${entity}-${selectedProject}`}
                entity={entity}
                record={record}
                projectId={selectedProject}
                companyId={selectedClient}
                inputClass={selectClass}
              />
            )}
            {entity === "projectDecisions" && (
              <DecisionFields
                record={record}
                inputClass={selectClass}
                phase={projects.find((p) => p.id === selectedProject)?.stage}
              />
            )}
            {(entity === "projectPartners" ||
              entity === "projectSubmissions") && (
              <CoordinationFields
                entity={entity}
                partnerId={selectedPartner}
                onPartnerChange={setSelectedPartner}
                record={record}
                projectId={selectedProject}
                inputClass={selectClass}
              />
            )}
            {entity === "projectFiles" && (
              <>
                {field("title", "Document name", "text", true)}
                {field("url", "File or folder URL", "url", true)}
                <p className="text-subtle text-xs">
                  Link a drawing, document, or shared folder. Access is managed
                  by your file provider.
                </p>
              </>
            )}
            {entity === "companies" && (
              <>
                {field("name", "Client name", "text", true)}
                {owner()}
                <fieldset className="flex flex-col gap-3">
                  <legend className="mb-3 text-sm">
                    Client type and relationship status
                  </legend>
                  <div className="grid grid-cols-2 gap-3">
                    {[...SEGMENTS, ...STAGES].map((tag) => (
                      <label
                        key={tag}
                        className="flex items-center gap-2 text-sm"
                      >
                        <input
                          type="checkbox"
                          name="tags"
                          value={tag}
                          defaultChecked={(
                            (record.tags as string[] | undefined) ?? [
                              SEGMENTS[0],
                              STAGES[0],
                            ]
                          ).includes(tag)}
                        />
                        {tag}
                      </label>
                    ))}
                  </div>
                </fieldset>
                {field("website", "Website", "url")}
                <label className="flex flex-col gap-2 text-sm">
                  Description
                  <textarea
                    name="description"
                    defaultValue={String(record.description ?? "")}
                    maxLength={10000}
                    className={`${selectClass} h-24 py-2`}
                  />
                </label>
              </>
            )}
            {entity === "contacts" && (
              <>
                {field("name", "Full name", "text", true)}
                {field("email", "Email", "email")}
                {field("phone", "Phone", "tel")}
                {field("role", "Role in project")}
              </>
            )}
            {entity === "deals" && (
              <>
                {field("title", "Project name", "text", true)}
                {field("value", "Architectural fee (INR)", "number", true, 0)}
                {field(
                  "probability",
                  "Project progress (%)",
                  "number",
                  true,
                  0,
                )}
                {select(
                  "stage",
                  "Project phase",
                  PROJECT_PHASES.map((v) => ({ value: v, label: v })),
                  "Briefing",
                )}
                {owner()}
                {field("closeDate", "Target handover date", "date")}
                {field("siteAddress", "Site address")}
                <label className="flex flex-col gap-2 text-sm">
                  Project brief
                  <textarea
                    name="brief"
                    defaultValue={String(record.brief ?? "")}
                    maxLength={10000}
                    className={`${selectClass} h-28 py-2`}
                    placeholder="Scope, client requirements, and design constraints"
                  />
                </label>
              </>
            )}
            {entity === "tasks" && (
              <>
                {field("title", "Task", "text", true)}
                {owner()}
                {field(
                  "dueDate",
                  "Due date",
                  "date",
                  true,
                  new Date().toISOString().slice(0, 10),
                )}
                <label className="flex items-center gap-2 text-sm">
                  <input
                    name="completed"
                    type="checkbox"
                    defaultChecked={Boolean(record.completed)}
                  />
                  Completed
                </label>
              </>
            )}
            {entity === "activities" && (
              <>
                {select(
                  "type",
                  "Type",
                  ["Note", "Call", "Email", "Meeting"].map((v) => ({
                    value: v,
                    label: v,
                  })),
                  "Note",
                )}
                <label className="flex flex-col gap-2 text-sm">
                  Details
                  <textarea
                    name="body"
                    required
                    maxLength={10000}
                    defaultValue={String(record.body ?? "")}
                    className={`${selectClass} h-28 py-2`}
                  />
                </label>
              </>
            )}
            {error && (
              <p role="alert" className="text-sm text-red-400">
                {error}
              </p>
            )}
            {deleting && (
              <div className="rounded-lg border border-red-400/40 p-3 text-sm">
                <p>
                  Delete this {labels[entity]}?{" "}
                  {entity === "projectPartners" &&
                    "All submissions assigned to this partner will also be deleted."}
                  {entity === "phaseSchedules" &&
                    "Its dates and phase lead will be removed. Deliverables will remain."}
                  {entity === "deals" &&
                    "File links, approvals, design changes, fee milestones, receipts, phase schedules, deliverables, coordination partners, and submissions will be removed. Tasks, contacts, and correspondence will remain with the client."}
                  {entity === "companies" &&
                    "Its contacts, projects, tasks, correspondence, file links, approvals, design changes, fee milestones, receipts, phase schedules, deliverables, coordination partners, and submissions will also be deleted."}
                </p>
                <div className="mt-3 flex gap-2">
                  <Button
                    disabled={saving}
                    onClick={async () => {
                      if (await mutate(entity, "DELETE", { id: record.id }))
                        close();
                      else setError(useCompaniesStore.getState().error);
                    }}
                  >
                    Confirm deletion
                  </Button>
                  <Button onClick={() => setDeleting(false)}>
                    Keep record
                  </Button>
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            {edit && entity !== "paymentReceipts" && (
              <Button
                className="mr-auto text-red-400"
                disabled={saving}
                onClick={() => setDeleting(true)}
              >
                Delete
              </Button>
            )}
            <Button disabled={saving} onClick={close}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
