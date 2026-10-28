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
import { deleteAsset, moveAssetToProject } from "@/lib/actions/workspace";
import { downloadText, slugify } from "@/lib/export";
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
};

export function AssetToolbar({
  assetId,
  title,
  isFavorite,
  projectId,
  projects,
  exportText,
  exportJson,
  afterDelete = "/dashboard/library",
}: AssetToolbarProps) {
  const router = useRouter();
  const [currentProject, setCurrentProject] = useState(projectId);
  const [pending, startTransition] = useTransition();

  function move(target: string | null) {
    startTransition(async () => {
      const result = await moveAssetToProject(assetId, target);
      if (!result.ok) return void toast.error(result.error);
      setCurrentProject(target);
      toast.success(target ? `Saved to “${projects.find((p) => p.id === target)?.title ?? "project"}”` : "Removed from project");
    });
  }

  const projectLabel = projects.find((p) => p.id === currentProject)?.title;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <FavoriteButton assetId={assetId} isFavorite={isFavorite} withLabel />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="secondary" size="sm" loading={pending}>
            <FolderInput /> {projectLabel ? `In: ${projectLabel}` : "Save to project"}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-72 overflow-y-auto">
          <DropdownMenuLabel>Move to project</DropdownMenuLabel>
          {projects.length === 0 && (
            <DropdownMenuItem onSelect={() => router.push("/dashboard/projects?new=1")}>Create a project first…</DropdownMenuItem>
          )}
          {projects.map((p) => (
            <DropdownMenuItem key={p.id} onSelect={() => move(p.id)} disabled={p.id === currentProject}>
              {p.title}
            </DropdownMenuItem>
          ))}
          {currentProject && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => move(null)}>Remove from project</DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="secondary" size="sm">
            <Download /> Export
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onSelect={() => downloadText(`${slugify(title)}.txt`, exportText())}>Plain text (.txt)</DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => downloadText(`${slugify(title)}.json`, JSON.stringify(exportJson(), null, 2), "application/json")}
          >
            Structured data (.json)
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        trigger={
          <Button variant="ghost" size="sm" className="text-danger hover:bg-danger-soft hover:text-danger">
            <Trash2 /> Delete
          </Button>
        }
        title="Delete this item?"
        description="It will be permanently removed from your library. This can't be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          const result = await deleteAsset(assetId);
          if (!result.ok) {
            toast.error(result.error);
            return false;
          }
          toast.success("Deleted");
          router.push(afterDelete);
        }}
      />
    </div>
  );
}
