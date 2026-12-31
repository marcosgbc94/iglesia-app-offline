import { describe, expect, it } from "vitest";
import {
  findDuplicatePeopleInEvent,
  findSpaceConflicts,
  formatTimeRange,
  parseTimeToMinutes,
} from "@/lib/plannerHelpers";
import type { PlannerEvent } from "@/types/models";

function makeEvent(overrides: Partial<PlannerEvent> = {}): PlannerEvent {
  return {
    uuid: "ev-1",
    title: "Culto Dominical",
    eventType: "culto",
    eventDate: "2026-12-20",
    startTime: "10:00",
    endTime: "12:00",
    spaceUuid: "space-main",
    spaceName: "Templo Principal",
    address: null,
    coordinatorPersonUuid: null,
    coordinator: null,
    setlistUuid: null,
    setlistName: null,
    notes: null,
    active: true,
    vigencia: true,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
    blocks: [],
    ...overrides,
  };
}

describe("parseTimeToMinutes", () => {
  it("parses valid HH:MM values and rejects invalid ones", () => {
    expect(parseTimeToMinutes("00:00")).toBe(0);
    expect(parseTimeToMinutes("09:30")).toBe(570);
    expect(parseTimeToMinutes("23:59")).toBe(1439);
    expect(parseTimeToMinutes(" 14:15 ")).toBe(855);
    expect(parseTimeToMinutes(null)).toBeNull();
    expect(parseTimeToMinutes("")).toBeNull();
    expect(parseTimeToMinutes("24:00")).toBeNull();
    expect(parseTimeToMinutes("12:60")).toBeNull();
    expect(parseTimeToMinutes("abc")).toBeNull();
  });
});

describe("formatTimeRange", () => {
  it("formats start and optional end times", () => {
    expect(formatTimeRange("10:00", "12:00")).toBe("10:00 – 12:00");
    expect(formatTimeRange("10:00", "12:00", "-")).toBe("10:00-12:00");
    expect(formatTimeRange("10:00", null)).toBe("10:00");
    expect(formatTimeRange(null, "12:00")).toBeNull();
    expect(formatTimeRange("", "")).toBeNull();
  });
});

describe("findSpaceConflicts", () => {
  it("detects overlapping events in the same space and date", () => {
    const main = makeEvent({ uuid: "ev-1", startTime: "10:00", endTime: "12:00" });
    const overlapping = makeEvent({
      uuid: "ev-2",
      title: "Ensayo Coro",
      startTime: "11:30",
      endTime: "13:00",
    });
    const backToBack = makeEvent({
      uuid: "ev-3",
      title: "Almuerzo",
      startTime: "12:00",
      endTime: "14:00",
    });
    const otherSpace = makeEvent({
      uuid: "ev-4",
      spaceUuid: "space-youth",
      startTime: "10:30",
      endTime: "11:30",
    });
    const otherDate = makeEvent({
      uuid: "ev-5",
      eventDate: "2026-12-21",
      startTime: "10:30",
      endTime: "11:30",
    });
    const trashed = makeEvent({
      uuid: "ev-6",
      vigencia: false,
      startTime: "10:30",
      endTime: "11:30",
    });

    const conflicts = findSpaceConflicts(main, [
      main,
      overlapping,
      backToBack,
      otherSpace,
      otherDate,
      trashed,
    ]);
    expect(conflicts.map((e) => e.uuid)).toEqual(["ev-2"]);
  });

  it("assumes a 60-minute window when endTime is missing and flags untimed same-day events", () => {
    const noEnd = makeEvent({ uuid: "ev-1", startTime: "10:00", endTime: null });
    const withinHour = makeEvent({ uuid: "ev-2", startTime: "10:45", endTime: "11:30" });
    const afterHour = makeEvent({ uuid: "ev-3", startTime: "11:00", endTime: "12:00" });
    const untimed = makeEvent({ uuid: "ev-4", startTime: null, endTime: null });

    const conflicts = findSpaceConflicts(noEnd, [noEnd, withinHour, afterHour, untimed]);
    expect(conflicts.map((e) => e.uuid)).toEqual(["ev-2", "ev-4"]);
  });

  it("returns empty list when target has no space or date or is inactive", () => {
    const other = makeEvent({ uuid: "ev-2" });
    expect(findSpaceConflicts(makeEvent({ spaceUuid: null }), [other])).toEqual([]);
    expect(findSpaceConflicts(makeEvent({ eventDate: null }), [other])).toEqual([]);
    expect(findSpaceConflicts(makeEvent({ vigencia: false }), [other])).toEqual([]);
  });
});

describe("findDuplicatePeopleInEvent", () => {
  it("returns people assigned to multiple role blocks", () => {
    const p1 = {
      uuid: "p-1",
      firstName: "Juan",
      lastName: "Pérez",
      motherLastName: null,
      reference: "hno" as const,
    };
    const p2 = {
      uuid: "p-2",
      firstName: "María",
      lastName: "Gómez",
      motherLastName: null,
      reference: "hna" as const,
    };
    const ev = makeEvent({
      blocks: [
        {
          uuid: "b-1",
          roleType: "coordinacion",
          sortOrder: 0,
          people: [p1, p2],
          externalPeople: [],
        },
        {
          uuid: "b-2",
          roleType: "alabanza",
          sortOrder: 1,
          people: [p1],
          externalPeople: [],
        },
      ],
    });

    const dupes = findDuplicatePeopleInEvent(ev, (p) => `${p.firstName} ${p.lastName}`);
    expect(dupes).toEqual(["Juan Pérez"]);
  });
});
