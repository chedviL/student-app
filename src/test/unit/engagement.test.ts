import { describe, it, expect } from "vitest";
import { gematria, hebrewDateLabel, weddingStatus, daysUntil, sortByWedding, weddingShortLabel } from "../../utils/engagement";
import { mapToRow, mapRow } from "../../api/studentsApi";
import { diffStudent } from "../../utils/studentHelpers";
import type { Student } from "../../types/student";

describe("gematria", () => {
  it("formats numbers in Hebrew letters", () => {
    expect(gematria(1)).toBe("א׳");
    expect(gematria(11)).toBe("י״א");
    expect(gematria(15)).toBe("ט״ו");
    expect(gematria(16)).toBe("ט״ז");
    expect(gematria(30)).toBe("ל׳");
    expect(gematria(5787)).toBe("תשפ״ז");
    expect(gematria(5800)).toBe("ת״ת");
  });
});

describe("hebrewDateLabel", () => {
  it("gives the Hebrew date", () => {
    expect(hebrewDateLabel("2027-02-18")).toBe("י״א באדר א׳ תשפ״ז");
    expect(hebrewDateLabel("2026-12-20")).toMatch(/^י׳ בטבת תשפ״ז$/);
  });
  it("is empty for missing / bad values", () => {
    expect(hebrewDateLabel("")).toBe("");
    expect(hebrewDateLabel(null)).toBe("");
    expect(hebrewDateLabel("18/02/2027")).toBe("");
  });
});

describe("weddingStatus", () => {
  const today = "2026-12-20";
  it("covers every state", () => {
    expect(weddingStatus({ isEngaged: false, weddingDate: "2027-01-01" }, today)).toBe("none");
    expect(weddingStatus({ isEngaged: undefined, weddingDate: null }, today)).toBe("none");
    expect(weddingStatus({ isEngaged: true, weddingDate: null }, today)).toBe("noDate");
    expect(weddingStatus({ isEngaged: true, weddingDate: "2027-01-01" }, today)).toBe("upcoming");
    expect(weddingStatus({ isEngaged: true, weddingDate: today }, today)).toBe("today");
    expect(weddingStatus({ isEngaged: true, weddingDate: "2026-12-01" }, today)).toBe("past");
  });
  it("labels", () => {
    expect(weddingShortLabel({ isEngaged: true, weddingDate: "2027-02-18" }, today)).toBe("חתונה 18.02.2027");
    expect(weddingShortLabel({ isEngaged: true, weddingDate: null }, today)).toBe("מאורס");
    expect(weddingShortLabel({ isEngaged: true, weddingDate: "2026-12-01" }, today)).toBe("התחתן 01.12.2026");
    expect(weddingShortLabel({ isEngaged: false, weddingDate: null }, today)).toBe("");
  });
  it("counts days across months", () => {
    expect(daysUntil("2027-02-18", today)).toBe(60);
    expect(daysUntil("2026-12-19", today)).toBe(-1);
  });
});

describe("sortByWedding", () => {
  it("soonest first, then no date, then past (most recent first)", () => {
    const list = [
      { id: "past-old", isEngaged: true, weddingDate: "2026-10-01" },
      { id: "nodate", isEngaged: true, weddingDate: null },
      { id: "later", isEngaged: true, weddingDate: "2027-05-01" },
      { id: "past-new", isEngaged: true, weddingDate: "2026-12-10" },
      { id: "soon", isEngaged: true, weddingDate: "2027-01-05" },
    ];
    expect(sortByWedding(list, "2026-12-20").map((s) => s.id)).toEqual(["soon", "later", "nodate", "past-new", "past-old"]);
  });
});

describe("saving the fields", () => {
  it("not sent when untouched (safe before the DB update is installed)", () => {
    const row = mapToRow({ firstName: "x" });
    expect("is_engaged" in row).toBe(false);
    expect("wedding_date" in row).toBe(false);
  });
  it("sent when set, cleared as null", () => {
    expect(mapToRow({ isEngaged: true, weddingDate: "2027-02-18" })).toMatchObject({ is_engaged: true, wedding_date: "2027-02-18" });
    expect(mapToRow({ isEngaged: false, weddingDate: null })).toMatchObject({ is_engaged: false, wedding_date: null });
    expect(mapToRow({ weddingDate: "" })).toMatchObject({ wedding_date: null });
  });
  it("rows without the columns map to undefined, so a full-card save does not send them", () => {
    const s = mapRow({ id: "1", last_name: "a" });
    expect(s.isEngaged).toBeUndefined();
    expect(s.weddingDate).toBeUndefined();
    const row = mapToRow(s);
    expect("is_engaged" in row).toBe(false);
    expect("wedding_date" in row).toBe(false);
  });
  it("rows with the columns map to real values", () => {
    expect(mapRow({ id: "1", is_engaged: true, wedding_date: "2027-02-18" })).toMatchObject({ isEngaged: true, weddingDate: "2027-02-18" });
    expect(mapRow({ id: "1", is_engaged: false, wedding_date: null })).toMatchObject({ isEngaged: false, weddingDate: null });
  });
  it("realtime mapping keeps the planned leaving date (was dropped before)", () => {
    expect(mapRow({ id: "1", planned_graduation_date: "2027-01-15" }).plannedGraduationDate).toBe("2027-01-15");
  });
  it("card diff sends only what changed", () => {
    const orig = mapRow({ id: "1", last_name: "a", is_engaged: false, wedding_date: null }) as Student;
    expect(diffStudent(orig, { ...orig })).toEqual({});
    expect(diffStudent(orig, { ...orig, isEngaged: true, weddingDate: "2027-02-18" })).toEqual({ isEngaged: true, weddingDate: "2027-02-18" });
    const engaged = { ...orig, isEngaged: true, weddingDate: "2027-02-18" };
    expect(diffStudent(engaged, { ...engaged, isEngaged: false, weddingDate: null })).toEqual({ isEngaged: false, weddingDate: null });
  });
});

import { leavesAtWedding } from "../../utils/engagement";
describe("leavesAtWedding", () => {
  it("only engaged with a valid wedding date", () => {
    expect(leavesAtWedding({ isEngaged: true, weddingDate: "2027-02-18" })).toBe(true);
    expect(leavesAtWedding({ isEngaged: true, weddingDate: null })).toBe(false);
    expect(leavesAtWedding({ isEngaged: false, weddingDate: "2027-02-18" })).toBe(false);
    expect(leavesAtWedding({ isEngaged: undefined, weddingDate: undefined })).toBe(false);
  });
});

import { hebrewMonthLabel } from "../../utils/engagement";
describe("hebrewMonthLabel", () => {
  it("month and year for grouping", () => {
    expect(hebrewMonthLabel("2027-02-18")).toBe("אדר א׳ תשפ״ז");
    expect(hebrewMonthLabel("2027-01-29")).toBe("שבט תשפ״ז");
    expect(hebrewMonthLabel("")).toBe("");
  });
});
