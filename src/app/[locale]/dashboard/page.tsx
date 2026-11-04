import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, Check, FolderKanban, Palette, ScrollText, Sparkles, Wand2 } from "lucide-react";
import { assetTypeIcons } from "@/components/dashboard/asset-grid";
import { GreetingText } from "@/components/dashboard/greeting-text";
import { Button } from "@/components/ui/button";
import { Badge, Card, Skeleton } from "@/components/ui/surfaces";
import { fmt } from "@/i18n";
import { formatNumber, relativeTime } from "@/i18n/format";
import { getT } from "@/i18n/server";
import { displayNameFor, requireUser } from "@/lib/auth/session";
import { getMyUsage } from "@/lib/data/usage";
import { getOverview, getSetupProgress } from "@/lib/data/workspace";
import { SetupChecklist } from "@/components/dashboard/setup-checklist";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.dashboard.metaTitle };
}

const quickActions = [
  { href: "/dashboard/create", icon: Sparkles },
  { href: "/dashboard/visual-lab", icon: Wand2 },
  { href: "/dashboard/brand/new", icon: Palette },
  { href: "/dashboard/prompts", icon: ScrollText },
];

export default async function DashboardPage() {
  const { t } = await getT();
  const d = t.dashboard;
  return (
    <>
      <Suspense fallback={<Skeleton className="mb-8 h-16 w-80" />}>
        <Greeting />
      </Suspense>
      <section aria-labelledby="quick-actions" className="mb-10">
        <h2 id="quick-actions" className="sr-only">
          {d.quickActions}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {quickActions.map((a, i) => (
            <Link
              key={a.href}
              href={a.href}
              className={cn(
                "group relative overflow-hidden rounded-xl border border-border bg-surface p-4 transition-colors hover:border-border-strong hover:bg-surface-raised",
                i === 0 && "border-accent/40 bg-gradient-to-br from-accent/15 to-surface",
              )}
            >
              <a.icon className={cn("size-5", i === 0 ? "text-accent-text" : "text-muted")} aria-hidden />
              <p className="mt-3 text-sm font-medium">{d.quick[i].label}</p>
              <p className="text-xs text-subtle">{d.quick[i].description}</p>
              <ArrowRight className="absolute top-4 right-4 size-4 text-subtle opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
            </Link>
          ))}
        </div>
      </section>
      <Suspense fallback={<OverviewSkeleton label={d.loadingOverview} />}>
        <OverviewBody />
      </Suspense>
    </>
  );
}

async function Greeting() {
  const user = await requireUser();
  return (
    <header className="mb-8">
      <p className="text-sm text-muted">
        <GreetingText />
      </p>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{displayNameFor(user)}</h1>
    </header>
  );
}

async function OverviewBody() {
  const [overview, usage, { t, locale }, setup] = await Promise.all([getOverview(), getMyUsage(), getT(), getSetupProgress()]);
  const d = t.dashboard;
  const isNew = overview.assetCount === 0 && overview.brandCount === 0 && overview.projectCount === 0;
  if (isNew) return <Onboarding />;

  const pct = usage && usage.limit > 0 ? Math.round((usage.used / usage.limit) * 100) : 0;
  const planName = usage ? ((t.plans as Record<string, { name: string }>)[usage.planId]?.name ?? usage.planName) : "";
  return (
    <>
      <SetupChecklist progress={setup} />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <div className="flex items-center justify-between p-5 pb-3">
            <h2 className="text-[15px] font-semibold">{d.recentGenerations}</h2>
            <Link href="/dashboard/library" className="text-xs text-accent-text hover:underline">
              {d.viewLibrary}
            </Link>
          </div>
          {overview.recentAssets.length === 0 ? (
            <p className="px-5 pb-6 text-sm text-muted">
              {d.nothingYet}{" "}
              <Link href="/dashboard/create" className="text-accent-text underline decoration-accent-text/40 underline-offset-4 hover:decoration-accent-text">
                {d.createFirst}
              </Link>
              .
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {overview.recentAssets.map((a) => {
                const Icon = assetTypeIcons[a.asset_type];
                return (
                  <li key={a.id}>
                    <Link href={`/dashboard/library/${a.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-surface-hover">
                      <Icon className="size-4 shrink-0 text-subtle" aria-label={t.assetTypes[a.asset_type]} />
                      <span className="min-w-0 flex-1 truncate text-sm">{a.title}</span>
                      <span className="shrink-0 text-xs text-subtle">{relativeTime(a.created_at, locale)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <div className="space-y-6">
          {usage && (
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-semibold">{d.creditsThisMonth}</h2>
                <Badge tone="accent">{planName}</Badge>
              </div>
              <p className="mt-4 text-3xl font-semibold tabular-nums">
                {formatNumber(usage.remaining, locale)}
                <span className="text-base font-normal text-subtle">
                  {" "}
                  {fmt(d.creditsLeftOf, {
                    limit: formatNumber(usage.limit, locale),
                  })}
                </span>
              </p>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-raised">
                <div className={cn("h-full rounded-full", pct >= 90 ? "bg-danger" : "bg-accent")} style={{ width: `${Math.min(100, pct)}%` }} />
              </div>
              <Link href="/dashboard/usage" className="mt-3 inline-block text-xs text-accent-text hover:underline">
                {d.usageDetails}
              </Link>
            </Card>
          )}

          <Card className="p-5">
            <h2 className="text-[15px] font-semibold">{d.brandProfile}</h2>
            {overview.firstBrand ? (
              <div className="mt-3 flex items-center justify-between gap-3">
                <p className="flex items-center gap-2 text-sm">
                  <Check className="size-4 text-success" aria-hidden /> {overview.firstBrand.name}
                  {overview.brandCount > 1 && <span className="text-subtle">{fmt(d.moreBrands, { n: overview.brandCount - 1 })}</span>}
                </p>
                <Button asChild size="sm" variant="secondary">
                  <Link href="/dashboard/brand">{d.manage}</Link>
                </Button>
              </div>
            ) : (
              <div className="mt-2">
                <p className="text-sm text-muted">{d.addBrandVoice}</p>
                <Button asChild size="sm" className="mt-3">
                  <Link href="/dashboard/brand/new">{d.setUpBrand}</Link>
                </Button>
              </div>
            )}
          </Card>

          {overview.topFeatures.length > 0 && (
            <Card className="p-5">
              <h2 className="text-[15px] font-semibold">{d.mostUsed}</h2>
              <ul className="mt-3 space-y-2 text-sm">
                {overview.topFeatures.map(([feature, count]) => (
                  <li key={feature} className="flex justify-between">
                    <span>{(t.features as Record<string, string>)[feature] ?? feature}</span>
                    <span className="text-subtle tabular-nums">{fmt(d.runs, { n: count })}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between p-5 pb-3">
            <h2 className="text-[15px] font-semibold">{d.recentProjects}</h2>
            <Link href="/dashboard/projects" className="text-xs text-accent-text hover:underline">
              {d.allProjects}
            </Link>
          </div>
          {overview.recentProjects.length === 0 ? (
            <p className="px-5 pb-6 text-sm text-muted">
              {d.projectsHint}{" "}
              <Link href="/dashboard/projects?new=1" className="text-accent-text underline decoration-accent-text/40 underline-offset-4 hover:decoration-accent-text">
                {d.createOne}
              </Link>
              .
            </p>
          ) : (
            <div className="grid gap-3 p-5 pt-2 sm:grid-cols-2 lg:grid-cols-4">
              {overview.recentProjects.map((p) => (
                <Link
                  key={p.id}
                  href={`/dashboard/projects/${p.id}`}
                  className="rounded-lg border border-border p-4 transition-colors hover:border-border-strong hover:bg-surface-hover"
                >
                  <FolderKanban className="size-4 text-subtle" aria-hidden />
                  <p className="mt-2 truncate text-sm font-medium">{p.title}</p>
                  <p className="text-xs text-subtle">
                    {t.options.projectTypes[p.project_type]} · {relativeTime(p.updated_at, locale)}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>
    </>
  );
}

async function Onboarding() {
  const { t } = await getT();
  const d = t.dashboard;
  const hrefs = ["/dashboard/brand/new", "/dashboard/create", "/dashboard/projects?new=1"];
  return (
    <section aria-labelledby="onboarding" className="relative overflow-hidden rounded-2xl border border-border bg-surface p-6 sm:p-8">
      <div className="pointer-events-none absolute -top-32 -right-20 size-80 rounded-full bg-accent/15 blur-3xl" />
      <h2 id="onboarding" className="relative text-lg font-semibold">
        {d.onboardingTitle}
      </h2>
      <p className="relative mt-1 text-sm text-muted">{d.onboardingBody}</p>
      <ol className="relative mt-6 grid gap-4 md:grid-cols-3">
        {d.onboarding.map((s, i) => (
          <li key={s.title} className="flex flex-col rounded-xl border border-border bg-bg-subtle p-5">
            <span className="grid size-7 place-items-center rounded-full bg-accent-soft font-mono text-xs text-accent-text">{i + 1}</span>
            <h3 className="mt-3 text-sm font-semibold">{s.title}</h3>
            <p className="mt-1 flex-1 text-sm text-muted">{s.body}</p>
            <Button asChild size="sm" variant={i === 0 ? "primary" : "secondary"} className="mt-4 self-start">
              <Link href={hrefs[i]}>{s.cta}</Link>
            </Button>
          </li>
        ))}
      </ol>
    </section>
  );
}

function OverviewSkeleton({ label }: { label: string }) {
  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]" aria-busy="true" aria-label={label}>
      <Skeleton className="h-72 rounded-xl" />
      <div className="space-y-6">
        <Skeleton className="h-36 rounded-xl" />
        <Skeleton className="h-28 rounded-xl" />
      </div>
    </div>
  );
}
