"use client";

import { useState } from "react";
import {
  ACTION_CATEGORIES,
  getInboxActions,
  type ActionCategory,
} from "@/lib/crm/action-inbox";
import { localDateKey } from "@/lib/crm/format";
import { useCompaniesStore } from "@/stores/companies-store";

const categories = Object.keys(ACTION_CATEGORIES) as ActionCategory[];
const emptyDescriptions = {
  all: "Reminders appear here as work becomes overdue, needs a decision, or is scheduled.",
  drawings:
    "Dated tasks and deliverables with drawing titles appear here when they’re overdue.",
  decisions:
    "Decisions appear here while they’re pending in a project’s decision register.",
  submissions: "Submissions appear here until they’re accepted.",
  visits:
    "Dated tasks and deliverables with visit titles appear here through the day of the visit.",
  invoices:
    "Issued invoices appear here while they have an outstanding balance.",
};
const shortDate = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export default function ActionInbox() {
  const state = useCompaniesStore();
  const [category, setCategory] = useState<ActionCategory | "all">("all");
  const today = localDateKey();
  const actions = getInboxActions(state, today);
  const visible =
    category === "all"
      ? actions
      : actions.filter((item) => item.category === category);
  const overdue = actions.filter((item) => item.overdue).length;
  const counts = {
    drawings: 0,
    decisions: 0,
    submissions: 0,
    visits: 0,
    invoices: 0,
  };
  for (const item of actions) counts[item.category]++;
  const projects = new Map(state.deals.map((p) => [p.id, p.title]));
  const clients = new Map(state.companies.map((c) => [c.id, c.name]));

  return (
    <section
      aria-label="Reminders"
      className="min-h-0 flex-1 overflow-auto p-4 sm:p-6 lg:p-8"
    >
      <div className="mx-auto max-w-6xl">
        <header className="mb-5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
          <p className="text-soft text-sm">
            Review what needs attention across your studio’s projects and
            clients.
          </p>
          <p
            className={`text-sm font-medium tabular-nums ${overdue ? "text-danger" : "text-soft"}`}
          >
            {overdue} overdue
          </p>
        </header>
        <div className="bg-secondary @container rounded-lg">
          <div className="border-line-strong border-b px-4 py-2 @min-[55rem]:hidden">
            <select
              aria-label="Filter reminders"
              value={category}
              onChange={(event) =>
                setCategory(event.target.value as ActionCategory | "all")
              }
              className="bg-secondary text-foreground focus-visible:outline-soft min-h-11 w-full cursor-pointer rounded text-sm focus-visible:outline-2"
            >
              <option value="all">All reminders ({actions.length})</option>
              {categories.map((key) => (
                <option key={key} value={key}>
                  {ACTION_CATEGORIES[key]} ({counts[key]})
                </option>
              ))}
            </select>
          </div>
          <div
            role="group"
            aria-label="Filter reminders"
            className="border-line-strong hidden flex-wrap gap-x-5 border-b px-4 @min-[55rem]:flex"
          >
            {(["all", ...categories] as const).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={category === key}
                onClick={() => setCategory(key)}
                className="text-soft hover:text-foreground focus-visible:outline-soft aria-pressed:text-foreground min-h-11 shrink-0 cursor-pointer border-b-2 border-transparent text-sm whitespace-nowrap focus-visible:outline-2 focus-visible:-outline-offset-2 aria-pressed:border-current"
              >
                {key === "all" ? "All" : ACTION_CATEGORIES[key]}{" "}
                <span className="ml-1 tabular-nums">
                  {key === "all" ? actions.length : counts[key]}
                </span>
              </button>
            ))}
          </div>
          <p role="status" className="sr-only">
            {visible.length} {visible.length === 1 ? "reminder" : "reminders"}{" "}
            shown
          </p>
          {visible.length ? (
            <ul className="divide-line-strong divide-y">
              {visible.map((item) => {
                const client = clients.get(item.companyId);
                const project = item.projectId
                  ? projects.get(item.projectId)
                  : undefined;
                return (
                  <li key={`${item.section}-${item.id}`}>
                    <button
                      type="button"
                      onClick={() => state.openInboxItem(item)}
                      className="hover:bg-muted focus-visible:outline-soft grid min-h-18 w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,12rem)_auto] sm:gap-x-5"
                    >
                      <span className="min-w-0 break-words">
                        <span className="block text-sm font-medium">
                          {item.title}
                        </span>
                        <span className="text-soft mt-1 block text-[13px]">
                          {[project, client, item.detail]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                      <span className="col-start-1 row-start-2 min-w-0 sm:col-start-2 sm:row-start-1 sm:text-right">
                        <span
                          className={`block text-[13px] font-medium ${item.overdue ? "text-danger" : "text-foreground"}`}
                        >
                          {item.status}
                        </span>
                        <span className="text-soft mt-1 block text-xs tabular-nums">
                          {item.dateLabel}{" "}
                          <time dateTime={item.date}>
                            {item.date === today
                              ? "today"
                              : shortDate.format(new Date(item.date))}
                          </time>
                        </span>
                      </span>
                      <span
                        aria-hidden
                        className="text-soft col-start-2 row-span-2 row-start-1 sm:col-start-3 sm:row-span-1"
                      >
                        ›
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="px-4 py-8 sm:px-5">
              <h2 className="text-sm font-medium">
                {category === "all"
                  ? "You’re all caught up"
                  : `No ${ACTION_CATEGORIES[category].toLowerCase()}`}
              </h2>
              <p className="text-soft mt-2 text-sm">
                {emptyDescriptions[category]}
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
