import type { MouseEvent } from "react";
import { z } from "zod";

export type ProjectSection =
  | "coordination"
  | "schedule"
  | "fees"
  | "overview"
  | "approvals"
  | "changes"
  | "tasks"
  | "correspondence"
  | "contacts"
  | "files"
  | "quotations";

export function focusCrmRecord(id: string) {
  const row = document.getElementById(`crm-record-${id}`);
  if (!row) return;
  row.focus({ preventScroll: true });
  row.scrollIntoView({ block: "nearest", behavior: "instant" });
}

export function projectIdFromQuery(value: unknown): string | null {
  const result = z.uuid().safeParse(value);
  return result.success ? result.data.toLowerCase() : null;
}

export function projectHref(id: string) {
  return `/?project=${encodeURIComponent(id)}`;
}

export function activateProjectLink(
  event: MouseEvent<HTMLAnchorElement>,
  id: string,
  openProject: (id: string) => void,
) {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    (event.currentTarget.target && event.currentTarget.target !== "_self") ||
    event.currentTarget.hasAttribute("download")
  )
    return;
  event.preventDefault();
  openProject(id);
}
