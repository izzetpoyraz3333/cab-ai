import Link from "next/link";
import { Bot, Box, FileText, FolderKanban, Megaphone, ShieldCheck, Wand2, type LucideIcon } from "lucide-react";
import { relativeTime } from "@/i18n/format";
import { getT } from "@/i18n/server";
import type { AssetType } from "@/lib/db/types";
import { FavoriteButton } from "./favorite-button";

export const assetTypeIcons: Record<AssetType, LucideIcon> = {
  campaign: Megaphone,
  visual_prompt: Wand2,
  assistant_note: Bot,
  text: FileText,
  scene_3d: Box,
  brand_check: ShieldCheck,
};

export type AssetSummary = {
  id: string;
  asset_type: AssetType;
  title: string;
  preview: string;
  is_favorite: boolean;
  created_at: string;
  projects: { title: string } | null;
};

export async function AssetGrid({ assets }: { assets: AssetSummary[] }) {
  const { t, locale } = await getT();
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {assets.map((a) => {
        const Icon = assetTypeIcons[a.asset_type];
        return (
          <li key={a.id} className="group relative flex flex-col rounded-xl border border-border bg-surface p-4 transition-colors hover:border-border-strong">
            <div className="flex items-start justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs text-subtle">
                <Icon className="size-3.5" aria-hidden /> {t.assetTypes[a.asset_type]}
              </span>
              <div className="relative z-10 -mt-1 -mr-1">
                <FavoriteButton assetId={a.id} isFavorite={a.is_favorite} />
              </div>
            </div>
            <h3 className="mt-2 line-clamp-2 text-sm font-medium">
              <Link href={`/dashboard/library/${a.id}`} className="after:absolute after:inset-0 after:rounded-xl">
                {a.title}
              </Link>
            </h3>
            <p className="mt-1.5 line-clamp-3 flex-1 text-xs leading-relaxed text-muted">{a.preview}</p>
            <div className="mt-3 flex items-center justify-between gap-2 text-xs text-subtle">
              <span>{relativeTime(a.created_at, locale)}</span>
              {a.projects && (
                <span className="inline-flex max-w-[60%] items-center gap-1 truncate">
                  <FolderKanban className="size-3" aria-hidden /> {a.projects.title}
                </span>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
