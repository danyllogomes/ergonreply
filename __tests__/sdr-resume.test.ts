import { describe, expect, it } from "vitest";
import { decideResume } from "@/lib/sdr/resume";

describe("decideResume", () => {
  it("keeps answering an active conversation", () => {
    expect(decideResume("ACTIVE", 1)).toEqual({ reply: true, fresh: false });
  });

  it("starts a new visit when an active lead returns after the window", () => {
    expect(decideResume("ACTIVE", 30)).toEqual({ reply: true, fresh: true });
  });

  it("answers a lead who writes again after the SDR closed the conversation", () => {
    expect(decideResume("QUALIFIED", 2)).toEqual({ reply: true, fresh: false });
    expect(decideResume("NOT_INTERESTED", 72)).toEqual({ reply: true, fresh: true });
  });

  it("stays out while a person is handling the lead", () => {
    expect(decideResume("PAUSED", 3)).toEqual({ reply: false });
    expect(decideResume("NEEDS_HUMAN", 23.9)).toEqual({ reply: false });
  });

  it("takes a returning lead back once the window has closed", () => {
    expect(decideResume("PAUSED", 24)).toEqual({ reply: true, fresh: true });
    expect(decideResume("NEEDS_HUMAN", 100)).toEqual({ reply: true, fresh: true });
  });

  it("never starts on a lead nobody triggered it for", () => {
    expect(decideResume("WAITING", 500)).toEqual({ reply: false });
  });
});
