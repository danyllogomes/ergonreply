import { describe, expect, it } from "vitest";
import { inBusinessHours, lastChance, nudgeDue, startOfLocalDay } from "@/lib/sdr/nudge";

// São Paulo is UTC-3 all year, so 15:00Z is noon there.
const local = (day: number, hour: number, minute = 0) =>
  new Date(Date.UTC(2026, 11, day, hour + 3, minute));

describe("business hours", () => {
  it("run from 8 to 21 in São Paulo", () => {
    expect(inBusinessHours(local(3, 8))).toBe(true);
    expect(inBusinessHours(local(3, 20, 59))).toBe(true);
    expect(inBusinessHours(local(3, 21))).toBe(false);
    expect(inBusinessHours(local(3, 7, 59))).toBe(false);
  });
});

describe("lastChance", () => {
  it("is the closing time itself during the day", () => {
    expect(lastChance(local(4, 15))).toEqual(local(4, 15));
  });
  it("is nine in the evening when the window closes at night", () => {
    expect(lastChance(local(4, 23))).toEqual(local(4, 21));
    expect(lastChance(local(4, 2))).toEqual(local(3, 21));
    expect(lastChance(local(4, 7))).toEqual(local(3, 21));
  });
});

describe("nudgeDue", () => {
  it("waits until the last four hours of the window", () => {
    const wrote = local(3, 15);
    expect(nudgeDue(wrote, local(4, 10))).toBe(false);
    expect(nudgeDue(wrote, local(4, 11))).toBe(true);
    expect(nudgeDue(wrote, local(4, 14, 30))).toBe(true);
  });
  it("stops just before the window closes", () => {
    expect(nudgeDue(local(3, 15), local(4, 14, 55))).toBe(false);
    expect(nudgeDue(local(3, 15), local(4, 16))).toBe(false);
  });
  it("goes out in the evening when the window closes overnight", () => {
    const wrote = local(3, 2); // closes at 2 in the morning
    expect(nudgeDue(wrote, local(3, 16))).toBe(false);
    expect(nudgeDue(wrote, local(3, 17))).toBe(true);
    expect(nudgeDue(wrote, local(3, 22))).toBe(false);
  });
  it("goes out when the day starts if the window closes in the morning", () => {
    const wrote = local(3, 10);
    expect(nudgeDue(wrote, local(4, 7))).toBe(false);
    expect(nudgeDue(wrote, local(4, 8))).toBe(true);
  });
  it("never follows up on someone who just wrote", () => {
    // Wrote at 19:00; the evening's last chance is 21:00 only if the window
    // closed at night, so nothing is due two hours later.
    expect(nudgeDue(local(3, 19), local(3, 20, 30))).toBe(false);
  });
});

describe("startOfLocalDay", () => {
  it("is midnight in São Paulo", () => {
    expect(startOfLocalDay(local(3, 17, 30))).toEqual(local(3, 0));
  });
});
