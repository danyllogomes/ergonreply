/**
 * Tessera's rules for reading ads. Pure: they take the numbers and say what
 * to do, so they can be tested and explained.
 *
 * The "result" an ad is judged by is the qualified lead when Tessera sees
 * them (the SDR qualifies people who came from the ads), and the conversation
 * Meta counted otherwise. The benchmark is what a result may cost: the
 * target from the client's numbers when there is one, or the account's own
 * average over the same days.
 */

export type RuleKind = "NO_RESULTS" | "PAUSE" | "SCALE" | "REDUCE" | "FATIGUE" | "DUPLICATE";
export type RuleAction = "PAUSE" | "BUDGET_UP" | "BUDGET_DOWN" | "DUPLICATE" | null;

export interface AdStats {
  id: string;
  name: string;
  status: string;
  spend: number;
  results: number;
  frequency: number | null;
  /** Click-through rate of the first and the last days of the window. */
  ctrEarly: number | null;
  ctrLate: number | null;
  impressions: number;
}

export interface BudgetStats {
  /** The ad set, or the campaign when the budget is the campaign's. */
  id: string;
  level: "adset" | "campaign";
  name: string;
  status: string;
  dailyBudget: number;
  spend: number;
  results: number;
  frequency: number | null;
  /** Its budget was raised in the last three days. */
  raisedRecently: boolean;
  /** The ad set to copy when it keeps winning (an ad set budget only). */
  adsetId: string | null;
}

export interface RuleContext {
  /** What a result may cost; null when nothing is known yet. */
  benchmark: number | null;
  /** "qualified" or "conversations": what a result is. */
  resultLabel: "qualified" | "conversations";
  /** Percent a budget may grow in one step. */
  maxIncreasePct: number;
  days: number;
}

export interface Recommendation {
  objectId: string;
  level: "ad" | "adset" | "campaign";
  name: string;
  kind: RuleKind;
  action: RuleAction;
  params?: { budget?: number; newBudget?: number; pct?: number };
  evidence: Record<string, number | string | null>;
}

/** Spend below this, in the account's currency, says nothing about an ad. */
export const MIN_SPEND = 30;

const active = (status: string) => status === "ACTIVE";

function minSpend(context: RuleContext): number {
  return Math.max(MIN_SPEND, context.benchmark ?? 0);
}

export function adRules(ads: AdStats[], context: RuleContext): Recommendation[] {
  const found: Recommendation[] = [];
  for (const ad of ads) {
    if (!active(ad.status)) continue;
    const cost = ad.results > 0 ? ad.spend / ad.results : null;
    const evidence = {
      spend: round(ad.spend),
      results: ad.results,
      costPerResult: cost === null ? null : round(cost),
      benchmark: context.benchmark === null ? null : round(context.benchmark),
      resultLabel: context.resultLabel,
      days: context.days,
      frequency: ad.frequency === null ? null : round(ad.frequency),
    };
    // Spent what two results should cost, and brought none.
    const noResultsAt = context.benchmark ? 2 * context.benchmark : 100;
    if (ad.results === 0 && ad.spend >= Math.max(MIN_SPEND, noResultsAt)) {
      found.push({ objectId: ad.id, level: "ad", name: ad.name, kind: "NO_RESULTS", action: "PAUSE", evidence });
      continue;
    }
    if (cost !== null && context.benchmark && ad.spend >= minSpend(context) && cost >= 2 * context.benchmark) {
      found.push({ objectId: ad.id, level: "ad", name: ad.name, kind: "PAUSE", action: "PAUSE", evidence });
      continue;
    }
    // The same people see it again and again, and fewer click.
    if (
      ad.frequency !== null &&
      ad.frequency >= 3 &&
      ad.ctrEarly &&
      ad.ctrLate !== null &&
      ad.impressions >= 2000 &&
      ad.ctrLate <= 0.7 * ad.ctrEarly
    ) {
      found.push({
        objectId: ad.id,
        level: "ad",
        name: ad.name,
        kind: "FATIGUE",
        action: null,
        evidence: { ...evidence, ctrEarly: round(ad.ctrEarly * 100, 2), ctrLate: round(ad.ctrLate * 100, 2) },
      });
    }
  }
  return found;
}

export function budgetRules(budgets: BudgetStats[], context: RuleContext): Recommendation[] {
  const found: Recommendation[] = [];
  if (!context.benchmark) return found;
  const pct = Math.max(1, Math.min(context.maxIncreasePct, 50));
  for (const budget of budgets) {
    if (!active(budget.status) || budget.dailyBudget <= 0) continue;
    const cost = budget.results > 0 ? budget.spend / budget.results : null;
    const evidence = {
      spend: round(budget.spend),
      results: budget.results,
      costPerResult: cost === null ? null : round(cost),
      benchmark: round(context.benchmark),
      resultLabel: context.resultLabel,
      days: context.days,
      budget: round(budget.dailyBudget),
      frequency: budget.frequency === null ? null : round(budget.frequency),
    };
    // Cheap results, enough of them, and room to reach new people.
    if (cost !== null && budget.results >= 5 && cost <= 0.7 * context.benchmark && (budget.frequency ?? 0) < 2.5) {
      if (budget.raisedRecently && budget.adsetId) {
        found.push({ objectId: budget.adsetId, level: "adset", name: budget.name, kind: "DUPLICATE", action: "DUPLICATE", evidence });
      } else if (!budget.raisedRecently) {
        const newBudget = round(budget.dailyBudget * (1 + pct / 100));
        found.push({
          objectId: budget.id,
          level: budget.level,
          name: budget.name,
          kind: "SCALE",
          action: "BUDGET_UP",
          params: { budget: round(budget.dailyBudget), newBudget, pct },
          evidence: { ...evidence, newBudget },
        });
      }
      continue;
    }
    // Expensive, though not enough to stop.
    if (cost !== null && budget.spend >= minSpend(context) && cost >= 1.5 * context.benchmark && cost < 2 * context.benchmark) {
      const newBudget = round(budget.dailyBudget * 0.8);
      found.push({
        objectId: budget.id,
        level: budget.level,
        name: budget.name,
        kind: "REDUCE",
        action: "BUDGET_DOWN",
        params: { budget: round(budget.dailyBudget), newBudget, pct: 20 },
        evidence: { ...evidence, newBudget },
      });
    }
  }
  return found;
}

function round(value: number, places = 2): number {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}
