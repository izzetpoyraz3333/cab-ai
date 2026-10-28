"use client";

import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useI18n } from "@/i18n/client";
import { deleteBrand } from "@/lib/actions/workspace";

export function BrandDeleteButton({ brandId, name }: { brandId: string; name: string }) {
  const router = useRouter();
  const { t, fmt } = useI18n();
  return (
    <ConfirmDialog
      trigger={
        <Button variant="ghost" size="sm" className="text-danger hover:bg-danger-soft hover:text-danger">
          <Trash2 /> {t.common.delete}
        </Button>
      }
      title={fmt(t.brands.deleteTitle, { name })}
      description={t.brands.deleteBody}
      confirmLabel={t.brands.deleteConfirm}
      destructive
      onConfirm={async () => {
        const result = await deleteBrand(brandId);
        if (!result.ok) {
          toast.error(result.error);
          return false;
        }
        toast.success(t.brands.deleted);
        router.push("/dashboard/brand");
      }}
    />
  );
}
