import { describe, expect, it } from "vitest";
import { inPeriod, periodFromQuery } from "@/lib/reports/period";

const now = new Date("2026-12-05T15:00:00Z");
const q = (s: string) => new URLSearchParams(s);

describe("periodFromQuery", () => {
  it("defaults to the last 30 days", () => {
    const p = periodFromQuery(q(""), now);
    expect(p.days).toHaveLength(30);
    expect(p.to).toBe("2026-12-05");
    expect(p.from).toBe("2026-11-06");
  });
  it("takes a custom range, swapped and clamped to today", () => {
    const p = periodFromQuery(q("from=2026-12-20&to=2026-11-01"), now);
    expect(p.from).toBe("2026-11-01");
    expect(p.to).toBe("2026-12-05");
    expect(p.days).toHaveLength(35);
  });
  it("keeps a single day and caps at a year", () => {
    expect(periodFromQuery(q("from=2026-12-01&to=2026-12-01"), now).days).toEqual(["2026-12-01"]);
    expect(periodFromQuery(q("from=2020-01-01&to=2026-12-05"), now).days).toHaveLength(366);
  });
  it("counts days in São Paulo time", () => {
    const p = periodFromQuery(q("from=2026-12-01&to=2026-12-01"), now);
    expect(inPeriod(p, new Date("2026-12-02T02:00:00Z"))).toBe(true); // 23:00 on Dec 1st in São Paulo
    expect(inPeriod(p, new Date("2026-12-02T04:00:00Z"))).toBe(false);
  });
});
