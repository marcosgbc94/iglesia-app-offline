import type { PlannerEvent, PlannerPersonRef } from "@/types/models";

/**
 * Parses an "HH:MM" time string into minutes since midnight (0..1439).
 * Returns null if missing or invalid.
 */
export function parseTimeToMinutes(hm?: string | null): number | null {
  if (!hm) return null;
  const trimmed = hm.trim();
  const match = trimmed.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    !Number.isFinite(hours) ||
    !Number.isFinite(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }
  return hours * 60 + minutes;
}

/**
 * Formats an optional start/end time range (e.g. "10:00 – 12:00" or "10:00").
 */
export function formatTimeRange(
  start?: string | null,
  end?: string | null,
  separator = " – "
): string | null {
  const s = start?.trim() || "";
  const e = end?.trim() || "";
  if (!s) return null;
  return e ? `${s}${separator}${e}` : s;
}

/**
 * Finds other active (`vigencia === true`) events that share the same church space
 * and date with an overlapping time window.
 * If an event has a startTime without an endTime, a default 60-minute duration is assumed.
 * If either event lacks a startTime, any other event in the same space on the same date is flagged.
 */
export function findSpaceConflicts(
  target: PlannerEvent,
  allEvents: PlannerEvent[]
): PlannerEvent[] {
  if (!target.spaceUuid || !target.eventDate || !target.vigencia) {
    return [];
  }
  const aStart = parseTimeToMinutes(target.startTime);
  const aEnd =
    parseTimeToMinutes(target.endTime) ?? (aStart !== null ? aStart + 60 : null);

  return allEvents.filter((other) => {
    if (
      other.uuid === target.uuid ||
      !other.vigencia ||
      other.spaceUuid !== target.spaceUuid ||
      other.eventDate !== target.eventDate
    ) {
      return false;
    }
    const bStart = parseTimeToMinutes(other.startTime);
    const bEnd =
      parseTimeToMinutes(other.endTime) ?? (bStart !== null ? bStart + 60 : null);
    if (aStart === null || bStart === null || aEnd === null || bEnd === null) {
      return true;
    }
    return aStart < bEnd && bStart < aEnd;
  });
}

/**
 * Returns formatted names of people assigned to more than one role block
 * inside the same planner event.
 */
export function findDuplicatePeopleInEvent(
  event: PlannerEvent,
  formatName: (p: PlannerPersonRef) => string
): string[] {
  const counts = new Map<string, { name: string; count: number }>();
  for (const block of event.blocks) {
    for (const person of block.people) {
      const existing = counts.get(person.uuid);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(person.uuid, {
          name: formatName(person),
          count: 1,
        });
      }
    }
  }
  return Array.from(counts.values())
    .filter((entry) => entry.count > 1)
    .map((entry) => entry.name);
}
