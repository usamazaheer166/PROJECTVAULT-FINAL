import { describe, it, expect } from "vitest";
import { cn, formatDate, initials, titleCase, EMAIL_PATTERN } from "@/lib/utils";

describe("cn", () => {
  it("joins truthy classes and drops falsy ones", () => {
    expect(cn("a", false, null, undefined, "", "b")).toBe("a b");
  });
});

describe("formatDate (UTC, en-GB)", () => {
  it("formats an ISO date-only string", () => expect(formatDate("2026-12-07")).toBe("7 Dec 2026"));
  it("formats an ISO timestamp", () => expect(formatDate("2026-12-07T23:59:00Z")).toBe("7 Dec 2026"));
  it("supports short form", () => expect(formatDate("2026-12-07", true)).toBe("7 Dec"));
  it("returns an em dash for empty values", () => {
    expect(formatDate("")).toBe("—");
    expect(formatDate(null)).toBe("—");
    expect(formatDate(undefined)).toBe("—");
  });
  it("is timezone independent near midnight UTC", () => expect(formatDate("2026-12-31T23:30:00Z")).toBe("31 Dec 2026"));
  it("BUG-012 (fixed in Phase 3): an invalid date string no longer throws; it renders a dash", () => {
    expect(() => formatDate("not-a-date")).not.toThrow();
    expect(formatDate("not-a-date")).toBe("—");
  });
});

describe("initials", () => {
  it("uses first letters of the first two words", () => expect(initials("Usman Tariq")).toBe("UT"));
  it("strips honorifics", () => expect(initials("Dr. Imran Qureshi")).toBe("IQ"));
  it("handles a single name", () => expect(initials("Madonna")).toBe("M"));
  it("handles empty input", () => expect(initials()).toBe(""));
});

describe("titleCase", () => {
  it("converts snake_case", () => expect(titleCase("changes_requested")).toBe("Changes requested"));
  it("handles empty", () => expect(titleCase()).toBe(""));
});

describe("EMAIL_PATTERN", () => {
  it.each(["a@b.co", "usman.tariq@uni.edu.pk", "x+tag@sub.domain.org"])("accepts %s", (v) => expect(EMAIL_PATTERN.test(v)).toBe(true));
  it.each(["", "plain", "a@b", "a@b.c", "a b@c.com", "@x.com", "a@@b.com"])("rejects %j", (v) => expect(EMAIL_PATTERN.test(v)).toBe(false));
  it("BUG-010 (fixed in Phase 3): consecutive dots / empty labels are rejected", () => {
    for (const bad of ["a@b..com", "a@.com", "a..b@c.co", ".a@b.co", "a@-b.co"]) expect(EMAIL_PATTERN.test(bad), bad).toBe(false);
  });
});
