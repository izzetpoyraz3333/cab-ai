/**
 * Marketing presentation of plans. Enforcement uses the `plans` table in Postgres
 * (seeded with the same credit numbers in supabase/migrations). Admins can change the
 * enforced quotas at /admin/plans; update this file when you change the public offer.
 *
 * `price` is null until billing is connected — the UI then shows "Coming soon"
 * instead of inventing a number.
 */
export type PlanId = "free" | "pro" | "team";

export type PlanPresentation = {
  id: PlanId;
  name: string;
  price: string | null;
  cadence?: string;
  summary: string;
  monthlyCredits: number;
  features: string[];
  highlighted?: boolean;
};

export const plans: PlanPresentation[] = [
  {
    id: "free",
    name: "Free",
    price: "$0",
    cadence: "forever",
    summary: "Everything you need to try the studio on a real project.",
    monthlyCredits: 50,
    features: [
      "50 AI credits per month",
      "1 brand profile",
      "Up to 5 projects",
      "Campaign Studio & Visual Lab prompt builder",
      "Prompt library",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    price: null,
    summary: "For freelancers and creators shipping content every week.",
    monthlyCredits: 1000,
    highlighted: true,
    features: [
      "1,000 AI credits per month",
      "10 brand profiles",
      "Up to 100 projects",
      "Everything in Free",
      "Priority generation queue (planned)",
    ],
  },
  {
    id: "team",
    name: "Team",
    price: null,
    summary: "For agencies managing several brands at once.",
    monthlyCredits: 5000,
    features: [
      "5,000 AI credits per month",
      "50 brand profiles",
      "Up to 500 projects",
      "Everything in Pro",
      "Shared workspaces (planned)",
    ],
  },
];

export const billingEnabled = false;
