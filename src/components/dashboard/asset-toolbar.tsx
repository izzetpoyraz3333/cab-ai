"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, FolderInput, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useI18n } from "@/i18n/client";
import { deleteAsset, moveAssetToProject } from "@/lib/actions/workspace";
import { downloadText, slugify } from "@/lib/export";
import { ShareToCommunityButton } from "@/components/community/interactions";
import { FavoriteButton } from "./favorite-button";

export type ProjectOption = { id: string; title: string };

type AssetToolbarProps = {
  assetId: string;
  title: string;
  isFavorite: boolean;
  projectId: string | null;
  projects: ProjectOption[];
  exportText: () => string;
  exportJson: () => unknown;
  /** Where to go after deleting (default: library). */
  afterDelete?: string;
  /** Offer "Share to community" (campaigns, image prompts, 3D scenes). */
  shareable?: boolean;
};

export function AssetToolbar({ assetId, title, isFavorite, projectId, projects, exportText, exportJson, afterDelete = "/dashboard/library", shareable = false }: AssetToolbarProps) {
  const { t, fmt } = useI18n();
  const tb = t.toolbar;
  const router = useRouter();
  const [currentProject, setCurrentProject] = useState(projectId);
  const [pending, startTransition] = useTransition();

  function move(target: string | null) {
    startTransition(async () => {
      const result = await moveAssetToProject(assetId, target);
      if (!result.ok) return void toast.error(result.error);
      setCurrentProject(target);
      const name = projects.find((p) => p.id === target)?.title ?? "";
      toast.success(target ? fmt(tb.savedTo, { project: name }) : tb.removed);
    });
  }

  const projectLabel = projects.find((p) => p.id === currentProject)?.title;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <FavoriteButton assetId={assetId} isFavorite={isFavorite} withLabel />
      {shareable && <ShareToCommunityButton assetId={assetId} />}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="secondary" size="sm" loading={pending}>
            <FolderInput /> {projectLabel ? fmt(tb.inProject, { project: projectLabel }) : tb.saveToProject}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-72 overflow-y-auto">
          <DropdownMenuLabel>{tb.moveToProject}</DropdownMenuLabel>
          {projects.length === 0 && <DropdownMenuItem onSelect={() => router.push("/dashboard/projects?new=1")}>{tb.createProjectFirst}</DropdownMenuItem>}
          {projects.map((p) => (
            <DropdownMenuItem key={p.id} onSelect={() => move(p.id)} disabled={p.id === currentProject}>
              {p.title}
            </DropdownMenuItem>
          ))}
          {currentProject && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => move(null)}>{tb.removeFromProject}</DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="secondary" size="sm">
            <Download /> {tb.export}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onSelect={() => downloadText(`${slugify(title)}.txt`, exportText())}>{tb.exportTxt}</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => downloadText(`${slugify(title)}.json`, JSON.stringify(exportJson(), null, 2), "application/json")}>
            {tb.exportJson}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        trigger={
          <Button variant="ghost" size="sm" className="text-danger hover:bg-danger-soft hover:text-danger">
            <Trash2 /> {tb.delete}
          </Button>
        }
        title={tb.deleteTitle}
        description={tb.deleteBody}
        confirmLabel={tb.delete}
        destructive
        onConfirm={async () => {
          const result = await deleteAsset(assetId);
          if (!result.ok) {
            toast.error(result.error);
            return false;
          }
          toast.success(tb.deleted);
          router.push(afterDelete);
        }}
      />
    </div>
  );
}
