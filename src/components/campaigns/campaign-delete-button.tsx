"use client";

import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { deleteCampaign } from "@/lib/actions/workspace";

export function CampaignDeleteButton({ campaignId }: { campaignId: string }) {
  const router = useRouter();
  return (
    <ConfirmDialog
      trigger={
        <Button variant="ghost" className="text-danger hover:bg-danger-soft hover:text-danger">
          <Trash2 /> Delete
        </Button>
      }
      title="Delete this campaign?"
      description="The brief is deleted. Generated versions stay in your library, unlinked from the campaign."
      confirmLabel="Delete campaign"
      destructive
      onConfirm={async () => {
        const result = await deleteCampaign(campaignId);
        if (!result.ok) {
          toast.error(result.error);
          return false;
        }
        toast.success("Campaign deleted");
        router.push("/dashboard/campaigns");
      }}
    />
  );
}
