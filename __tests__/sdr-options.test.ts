import { describe, expect, it } from "vitest";
import { optionsOf } from "@/lib/sdr/agent";

describe("optionsOf", () => {
  it("keeps one list per question, cleaned to Instagram's limits", () => {
    const long = "Mercedes-Benz GLE 400d Coupé";
    const lists = optionsOf([[" Sim ", "Não", "Sim", ""], [long, ...Array.from({ length: 15 }, (_, i) => `O${i}`)]], 3);
    expect(lists[0]).toEqual(["Sim", "Não"]);
    expect(lists[1][0]).toBe(long.slice(0, 20));
    expect(lists[1]).toHaveLength(13);
    expect(lists[2]).toEqual([]);
  });

  it("reads anything else as no options", () => {
    expect(optionsOf(null, 2)).toEqual([[], []]);
    expect(optionsOf([["a"], "b", [1, "c"]], 3)).toEqual([["a"], [], ["c"]]);
  });
});
