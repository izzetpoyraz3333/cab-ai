"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Select } from "@/components/ui/form-controls";
import { setUserPlan, setUserSuspended } from "@/lib/actions/admin";

export function UserControls({
  userId,
  planId,
  suspended,
  plans,
  isSelf,
}: {
  userId: string;
  planId: string;
  suspended: boolean;
  plans: { id: string; name: string }[];
  isSelf: boolean;
}) {
  const [plan, setPlan] = useState(planId);
  const [pending, startTransition] = useTransition();

  function changePlan(next: string) {
    const previous = plan;
    setPlan(next);
    startTransition(async () => {
      const result = await setUserPlan(userId, next);
      if (!result.ok) {
        setPlan(previous);
        toast.error(result.error);
      } else toast.success("Plan updated");
    });
  }

  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="w-48">
        <label htmlFor="user-plan" className="mb-1.5 block text-[13px] font-medium">
          Plan
        </label>
        <Select id="user-plan" value={plan} onChange={(e) => changePlan(e.target.value)} disabled={pending}>
          {plans.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      </div>
      {!isSelf && (
        <ConfirmDialog
          trigger={<Button variant={suspended ? "secondary" : "danger"}>{suspended ? "Lift suspension" : "Suspend account"}</Button>}
          title={suspended ? "Lift this suspension?" : "Suspend this account?"}
          description={
            suspended
              ? "The user will be able to generate content again."
              : "The user keeps access to their content but can't run AI generations until the suspension is lifted."
          }
          confirmLabel={suspended ? "Lift suspension" : "Suspend"}
          destructive={!suspended}
          onConfirm={async () => {
            const result = await setUserSuspended(userId, !suspended);
            if (!result.ok) {
              toast.error(result.error);
              return false;
            }
            toast.success(suspended ? "Suspension lifted" : "Account suspended");
          }}
        />
      )}
    </div>
  );
}
