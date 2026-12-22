import { describe, it, expect } from "vitest";
import {
  phoneDigits, looksLikePhone, matchesPhone, matchesEmail, toIsoDate, inDateRange,
} from "../../utils/searchHelpers";

describe("phone search", () => {
  it("normalizes separators and +972", () => {
    expect(phoneDigits("050-123 4567")).toBe("0501234567");
    expect(phoneDigits("+972-50-1234567")).toBe("0501234567");
    expect(phoneDigits(null)).toBe("");
  });

  it("recognizes phone-like input", () => {
    expect(looksLikePhone("050-1234567")).toBe(true);
    expect(looksLikePhone("  052 12 ")).toBe(true);
    expect(looksLikePhone("05")).toBe(false);
    expect(looksLikePhone("כהן")).toBe(false);
    expect(looksLikePhone("a@b.com")).toBe(false);
  });

  it("matches regardless of formatting on either side", () => {
    const phones = ["050-123-4567", "", null, "02 5001234"];
    expect(matchesPhone("0501234567", phones)).toBe(true);
    expect(matchesPhone("050 123", phones)).toBe(true);
    expect(matchesPhone("+972 50 1234567", phones)).toBe(true);
    expect(matchesPhone("4567", phones)).toBe(true);
    expect(matchesPhone("5001234", phones)).toBe(true);
    expect(matchesPhone("0541234567", phones)).toBe(false);
    expect(matchesPhone("12", phones)).toBe(false);
  });

  it("matches a number stored with +972 when typed with a leading 0", () => {
    expect(matchesPhone("050-1234567", ["+972501234567"])).toBe(true);
    expect(matchesPhone("050-1234567", ["501234567"])).toBe(true);
  });
});

describe("email search", () => {
  it("is case-insensitive and partial", () => {
    expect(matchesEmail("COHEN@", "cohen@gmail.com")).toBe(true);
    expect(matchesEmail("gmail", "cohen@gmail.com")).toBe(true);
    expect(matchesEmail("levi", "cohen@gmail.com")).toBe(false);
    expect(matchesEmail("x", undefined)).toBe(false);
    expect(matchesEmail(" ", "cohen@gmail.com")).toBe(false);
  });
});

describe("leaving date filter", () => {
  it("parses the formats the alumni table may hold", () => {
    expect(toIsoDate("2026-09-22")).toBe("2026-09-22");
    expect(toIsoDate("2026-09-22T10:15:00+00:00")).toBe("2026-09-22");
    expect(toIsoDate("2026-09-22 10:15:00.123+00")).toBe("2026-09-22");
    expect(toIsoDate("22.09.2026")).toBe("2026-09-22");
    expect(toIsoDate("22/9/2026")).toBe("2026-09-22");
    // day first, like the database: 01/05/2010 is 1 May, not 5 January
    expect(toIsoDate("01/05/2010")).toBe("2010-05-01");
    expect(toIsoDate("5/1/2010")).toBe("2010-01-05");
    expect(toIsoDate("46287")).toBe("2026-09-22");
    expect(toIsoDate("")).toBe("");
    expect(toIsoDate(undefined)).toBe("");
    expect(toIsoDate("לא ידוע")).toBe("");
  });

  it("filters by an inclusive range, open on either side", () => {
    expect(inDateRange("2026-09-22", "", "")).toBe(true);
    expect(inDateRange("", "", "")).toBe(true);
    expect(inDateRange("2026-09-22", "2026-09-22", "2026-09-22")).toBe(true);
    expect(inDateRange("2026-09-22", "2026-09-01", "")).toBe(true);
    expect(inDateRange("2026-09-22", "", "2026-09-21")).toBe(false);
    expect(inDateRange("2026-08-31", "2026-09-01", "2026-09-30")).toBe(false);
    expect(inDateRange("", "2026-09-01", "")).toBe(false);
  });
});
