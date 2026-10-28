/**
 * Plan configuration for the public site. Copy (names, summaries, feature bullets) lives in
 * the i18n dictionaries under `plans`. Enforcement uses the `plans` table in Postgres (seeded
 * with the same numbers); admins can change enforced quotas at /admin/plans — update this file
 * when you change the public offer.
 *
 * `price` is null until billing is connected, so the UI shows "Coming soon" instead of a number.
 */
export type PlanId = "free" | "pro" | "team";

export type PlanPresentation = {
  id: PlanId;
  price: string | null;
  monthlyCredits: number;
  limits: { brands: number; projects: number };
  highlighted?: boolean;
};

export const plans: PlanPresentation[] = [
  { id: "free", price: "$0", monthlyCredits: 50, limits: { brands: 1, projects: 5 } },
  { id: "pro", price: null, monthlyCredits: 1000, limits: { brands: 10, projects: 100 }, highlighted: true },
  { id: "team", price: null, monthlyCredits: 5000, limits: { brands: 50, projects: 500 } },
];

export const billingEnabled = false;
