import { Copy, FolderKanban, LayoutDashboard, Library, Palette, Sparkles, Star, Wand2 } from "lucide-react";
import { getT } from "@/i18n/server";

const navIcons = [LayoutDashboard, Sparkles, Wand2, Palette, FolderKanban, Library];

/**
 * A static, illustrative rendering of the Campaign Studio UI for the landing page.
 * It is labelled as such on the page; it does not call the AI.
 */
export async function ProductPreview() {
  const { t } = await getT();
  const p = t.marketing.preview;
  return (
    <div className="relative" aria-hidden>
      <div className="absolute -inset-x-10 -top-10 -bottom-4 -z-10 rounded-[40px] bg-[radial-gradient(ellipse_at_top,rgb(139_92_246/0.28),transparent_65%)] blur-2xl" />
      <div className="overflow-hidden rounded-2xl border border-border-strong bg-bg-subtle shadow-2xl shadow-black/60">
        <div className="flex items-center gap-1.5 border-b border-border px-4 py-3">
          <span className="size-2.5 rounded-full bg-white/10" />
          <span className="size-2.5 rounded-full bg-white/10" />
          <span className="size-2.5 rounded-full bg-white/10" />
          <span className="ml-3 rounded-md bg-surface px-3 py-1 font-mono text-[11px] text-subtle">app.vyra / campaign-studio</span>
        </div>
        <div className="grid grid-cols-[180px_1fr] max-md:grid-cols-1">
          <div className="space-y-1 border-r border-border bg-sidebar p-3 max-md:hidden">
            {p.nav.map((label, i) => {
              const Icon = navIcons[i];
              return (
                <div key={label} className={`flex items-center gap-2 rounded-md px-2.5 py-2 text-[12px] ${i === 1 ? "bg-accent-soft text-accent-text" : "text-muted"}`}>
                  <Icon className="size-3.5" />
                  {label}
                </div>
              );
            })}
          </div>
          <div className="grid gap-4 p-5 lg:grid-cols-[0.9fr_1.1fr]">
            <div className="space-y-3">
              <p className="text-[11px] font-medium tracking-wide text-accent-text uppercase">{p.newCampaign}</p>
              {[
                [p.objective, p.objectiveValue],
                [p.audience, p.audienceValue],
                [p.platform, "Instagram"],
                [p.tone, p.toneValue],
              ].map(([k, v]) => (
                <div key={k}>
                  <p className="mb-1 text-[11px] text-subtle">{k}</p>
                  <div className="rounded-md border border-border bg-surface px-2.5 py-2 text-[12px]">{v}</div>
                </div>
              ))}
              <div className="mt-2 rounded-md bg-accent py-2 text-center text-[12px] font-medium text-white">{p.generate}</div>
            </div>
            <div className="space-y-3 rounded-xl border border-border bg-surface p-4">
              <div className="flex items-center justify-between">
                <p className="text-[12px] font-semibold">{p.concept}</p>
                <Star className="size-3.5 text-warning" />
              </div>
              <p className="text-[11px] leading-relaxed text-muted">{p.conceptBody}</p>
              <div className="space-y-1.5">
                <p className="text-[10px] tracking-wide text-subtle uppercase">{p.headlines}</p>
                {p.headlineItems.map((h) => (
                  <div key={h} className="flex items-center justify-between rounded-md bg-surface-raised px-2.5 py-1.5 text-[11px]">
                    {h}
                    <Copy className="size-3 text-subtle" />
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {["#UrbanRide", "#EBike", "#CommuteBetter"].map((tag) => (
                  <span key={tag} className="rounded bg-secondary-soft px-1.5 py-0.5 text-[10px] text-secondary">
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
