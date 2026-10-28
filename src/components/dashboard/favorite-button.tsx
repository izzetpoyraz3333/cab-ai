"use client";

import { useOptimistic, useTransition } from "react";
import { Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { toggleFavorite } from "@/lib/actions/workspace";
import { cn } from "@/lib/utils";

export function FavoriteButton({ assetId, isFavorite, withLabel = false }: { assetId: string; isFavorite: boolean; withLabel?: boolean }) {
  const { t } = useI18n();
  const [pending, startTransition] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(isFavorite);

  function toggle() {
    const next = !optimistic;
    startTransition(async () => {
      setOptimistic(next);
      const result = await toggleFavorite(assetId, next);
      // On failure the optimistic value reverts automatically when the transition ends.
      if (!result.ok) toast.error(result.error);
    });
  }

  const label = optimistic ? t.toolbar.removeFavorite : t.toolbar.addFavorite;
  return (
    <Button
      type="button"
      variant={withLabel ? "secondary" : "ghost"}
      size={withLabel ? "sm" : "icon-sm"}
      onClick={toggle}
      disabled={pending}
      aria-pressed={optimistic}
      aria-label={withLabel ? undefined : label}
      title={label}
    >
      <Star className={cn(optimistic && "fill-warning text-warning")} />
      {withLabel && (optimistic ? t.toolbar.favorited : t.toolbar.favorite)}
    </Button>
  );
}
