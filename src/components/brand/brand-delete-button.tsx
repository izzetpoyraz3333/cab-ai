"use client";

import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { deleteBrand } from "@/lib/actions/workspace";

export function BrandDeleteButton({ brandId, name }: { brandId: string; name: string }) {
  const router = useRouter();
  return (
    <ConfirmDialog
      trigger={
        <Button variant="ghost" size="sm" className="text-danger hover:bg-danger-soft hover:text-danger">
          <Trash2 /> Delete
        </Button>
      }
      title={`Delete “${name}”?`}
      description="The brand profile is removed. Projects, campaigns and generated content that used it are kept."
      confirmLabel="Delete brand"
      destructive
      onConfirm={async () => {
        const result = await deleteBrand(brandId);
        if (!result.ok) {
          toast.error(result.error);
          return false;
        }
        toast.success("Brand deleted");
        router.push("/dashboard/brand");
      }}
    />
  );
}
