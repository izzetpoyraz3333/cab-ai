"use client";

import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useI18n } from "@/i18n/client";
import { deleteCampaign } from "@/lib/actions/workspace";

export function CampaignDeleteButton({ campaignId }: { campaignId: string }) {
  const router = useRouter();
  const { t } = useI18n();
  const c = t.campaigns;
  return (
    <ConfirmDialog
      trigger={
        <Button variant="ghost" className="text-danger hover:bg-danger-soft hover:text-danger">
          <Trash2 /> {t.common.delete}
        </Button>
      }
      title={c.deleteTitle}
      description={c.deleteBody}
      confirmLabel={c.deleteConfirm}
      destructive
      onConfirm={async () => {
        const result = await deleteCampaign(campaignId);
        if (!result.ok) {
          toast.error(result.error);
          return false;
        }
        toast.success(c.deleted);
        router.push("/dashboard/campaigns");
      }}
    />
  );
}
