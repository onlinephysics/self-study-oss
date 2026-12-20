import { describe, expect, it } from "vitest";
import { formatQuotaResetBn, getNextQuotaResetISO, getNextQuotaResetMs, isCooldownActive } from "./quota";

describe("quota reset (Pacific midnight)", () => {
  it("returns next Pacific midnight in winter (PST, UTC-8)", () => {
    const now = Date.parse("2026-12-20T12:00:00Z"); // 04:00 PST on Dec 20
    expect(new Date(getNextQuotaResetMs(now)).toISOString()).toBe("2026-12-21T08:00:00.000Z");
  });

  it("returns next Pacific midnight in summer (PDT, UTC-7)", () => {
    const now = Date.parse("2026-07-01T12:00:00Z"); // 05:00 PDT on Jul 1
    expect(new Date(getNextQuotaResetMs(now)).toISOString()).toBe("2026-07-02T07:00:00.000Z");
  });

  it("when it is already late evening in Pacific, still returns the upcoming midnight", () => {
    const now = Date.parse("2026-12-20T07:30:00Z"); // 23:30 PST Dec 19
    expect(new Date(getNextQuotaResetMs(now)).toISOString()).toBe("2026-12-20T08:00:00.000Z");
  });

  it("produces a valid ISO string and Bangla UI label", () => {
    const iso = getNextQuotaResetISO(Date.parse("2026-12-20T12:00:00Z"));
    expect(iso).toBe("2026-12-21T08:00:00.000Z");
    const label = formatQuotaResetBn(iso);
    expect(label).toContain("বাংলাদেশ সময়");
    expect(label.length).toBeGreaterThan(8);
  });

  it("detects active vs expired cooldowns", () => {
    const now = Date.parse("2026-12-20T12:00:00Z");
    expect(isCooldownActive("2026-12-21T08:00:00.000Z", now)).toBe(true);
    expect(isCooldownActive("2026-12-20T11:59:59.000Z", now)).toBe(false);
    expect(isCooldownActive(null, now)).toBe(false);
    expect(isCooldownActive("not-a-date", now)).toBe(false);
  });
});
