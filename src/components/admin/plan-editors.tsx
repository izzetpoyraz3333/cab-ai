"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form-controls";
import { useI18n } from "@/i18n/client";
import { updateFeature, updatePlanLimits } from "@/lib/actions/admin";

type Plan = { id: string; name: string; monthly_credits: number; max_brands: number; max_projects: number; members: number };

export function PlanRow({ plan }: { plan: Plan }) {
  const { t, fmt } = useI18n();
  const [values, setValues] = useState({ monthly_credits: plan.monthly_credits, max_brands: plan.max_brands, max_projects: plan.max_projects });
  const [pending, startTransition] = useTransition();
  const dirty =
    values.monthly_credits !== plan.monthly_credits || values.max_brands !== plan.max_brands || values.max_projects !== plan.max_projects;

  const field = (key: keyof typeof values, label: string) => (
    <td className="px-3 py-2">
      <Input
        type="number"
        min={0}
        aria-label={`${plan.name} ${label}`}
        value={values[key]}
        onChange={(e) => setValues((v) => ({ ...v, [key]: Number(e.target.value) }))}
        className="h-9 w-28 tabular-nums"
      />
    </td>
  );

  return (
    <tr>
      <th scope="row" className="px-3 py-2 text-left font-medium">
        {plan.name}
        <p className="text-xs font-normal text-subtle">{fmt(t.admin.members, { n: plan.members })}</p>
      </th>
      {field("monthly_credits", t.admin.monthlyCredits)}
      {field("max_brands", t.admin.brands)}
      {field("max_projects", t.admin.projects)}
      <td className="px-3 py-2 text-right">
        <Button
          size="sm"
          disabled={!dirty}
          loading={pending}
          onClick={() =>
            startTransition(async () => {
              const r = await updatePlanLimits(plan.id, values);
              if (r.ok) toast.success(fmt(t.admin.planSaved, { plan: plan.name }));
              else toast.error(r.error);
            })
          }
        >
          {t.common.save}
        </Button>
      </td>
    </tr>
  );
}

type Feature = { id: string; name: string; credit_cost: number; enabled: boolean };

export function FeatureRow({ feature }: { feature: Feature }) {
  const { t, fmt } = useI18n();
  const [cost, setCost] = useState(feature.credit_cost);
  const [enabled, setEnabled] = useState(feature.enabled);
  const [pending, startTransition] = useTransition();
  const dirty = cost !== feature.credit_cost || enabled !== feature.enabled;
  return (
    <tr>
      <th scope="row" className="px-3 py-2 text-left font-medium">
        {feature.name}
        <p className="font-mono text-xs font-normal text-subtle">{feature.id}</p>
      </th>
      <td className="px-3 py-2">
        <Input
          type="number"
          min={0}
          max={100}
          aria-label={`${feature.name} credit cost`}
          value={cost}
          onChange={(e) => setCost(Number(e.target.value))}
          className="h-9 w-24 tabular-nums"
        />
      </td>
      <td className="px-3 py-2">
        <label className="inline-flex items-center gap-2 text-sm">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="size-4 accent-[var(--accent)]" />
          {t.admin.enabled}
        </label>
      </td>
      <td className="px-3 py-2 text-right">
        <Button
          size="sm"
          disabled={!dirty}
          loading={pending}
          onClick={() =>
            startTransition(async () => {
              const r = await updateFeature(feature.id, { credit_cost: cost, enabled });
              if (r.ok) toast.success(fmt(t.admin.featureSaved, { feature: feature.name }));
              else toast.error(r.error);
            })
          }
        >
          {t.common.save}
        </Button>
      </td>
    </tr>
  );
}
