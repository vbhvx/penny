export type PlanKey = "free" | "plus" | "pro";
export type LimitKey = "accounts" | "budgets" | "imports" | "apiKeys";

export interface Plan {
  key: PlanKey;
  name: string;
  priceCents: number;
  blurb: string;
  /** null means unlimited. `imports` is per calendar month. */
  limits: Record<LimitKey, number | null>;
  features: string[];
}

export const PLANS: Record<PlanKey, Plan> = {
  free: {
    key: "free",
    name: "Free",
    priceCents: 0,
    blurb: "Track your own money with CSV statements.",
    limits: { accounts: 3, budgets: 3, imports: 5, apiKeys: 1 },
    features: ["3 accounts", "3 budgets", "5 statement imports a month", "1 API key", "Analytics and forecast"],
  },
  plus: {
    key: "plus",
    name: "Plus",
    priceCents: 600,
    blurb: "For a household with several accounts.",
    limits: { accounts: 10, budgets: 15, imports: 30, apiKeys: 5 },
    features: ["10 accounts", "15 budgets", "30 imports a month", "5 API keys", "Recurring bill detection"],
  },
  pro: {
    key: "pro",
    name: "Pro",
    priceCents: 1500,
    blurb: "No limits, plus automation through the API.",
    limits: { accounts: null, budgets: null, imports: null, apiKeys: 25 },
    features: ["Unlimited accounts", "Unlimited budgets", "Unlimited imports", "25 API keys", "Priority support"],
  },
};

export const PLAN_ORDER: PlanKey[] = ["free", "plus", "pro"];

export function isPlanKey(v: unknown): v is PlanKey {
  return typeof v === "string" && v in PLANS;
}

export const planOf = (key: string): Plan => (isPlanKey(key) ? PLANS[key] : PLANS.free);

export const LIMIT_LABEL: Record<LimitKey, string> = {
  accounts: "accounts",
  budgets: "budgets",
  imports: "statement imports this month",
  apiKeys: "API keys",
};

/** Pure check used by the services and the unit tests. */
export function withinLimit(plan: PlanKey, key: LimitKey, current: number): boolean {
  const max = PLANS[plan].limits[key];
  return max === null || current < max;
}

export const formatPrice = (cents: number) => (cents === 0 ? "$0" : `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`);
