import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, Check, FolderKanban, Palette, ScrollText, Sparkles, Wand2 } from "lucide-react";
import { assetTypeMeta, featureLabels } from "@/components/dashboard/labels";
import { Button } from "@/components/ui/button";
import { Badge, Card, Skeleton } from "@/components/ui/surfaces";
import { labelFor, projectTypes } from "@/config/options";
import { displayNameFor, requireUser } from "@/lib/auth/session";
import { getMyUsage } from "@/lib/data/usage";
import { getOverview } from "@/lib/data/workspace";
import { cn, formatNumber, relativeTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Overview" };

const quickActions = [
  { label: "Create campaign", description: "Brief → full campaign", href: "/dashboard/create", icon: Sparkles },
  { label: "Open Visual Lab", description: "Art-direct an image prompt", href: "/dashboard/visual-lab", icon: Wand2 },
  { label: "Set up a brand", description: "Voice, audience, colours", href: "/dashboard/brand/new", icon: Palette },
  { label: "Browse prompts", description: "Reusable templates", href: "/dashboard/prompts", icon: ScrollText },
];

export default function DashboardPage() {
  return (
    <>
      <Suspense fallback={<Skeleton className="mb-8 h-16 w-80" />}>
        <Greeting />
      </Suspense>
      <section aria-labelledby="quick-actions" className="mb-10">
        <h2 id="quick-actions" className="sr-only">
          Quick actions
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
              <p className="mt-3 text-sm font-medium">{a.label}</p>
              <p className="text-xs text-subtle">{a.description}</p>
              <ArrowRight className="absolute top-4 right-4 size-4 text-subtle opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
            </Link>
          ))}
        </div>
      </section>
      <Suspense fallback={<OverviewSkeleton />}>
        <OverviewBody />
      </Suspense>
    </>
  );
}

async function Greeting() {
  const user = await requireUser();
  const hour = new Date().getUTCHours();
  const part = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
  return (
    <header className="mb-8">
      <p className="text-sm text-muted">Good {part},</p>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{displayNameFor(user)}</h1>
    </header>
  );
}

async function OverviewBody() {
  const [overview, usage] = await Promise.all([getOverview(), getMyUsage()]);
  const isNew = overview.assetCount === 0 && overview.brandCount === 0 && overview.projectCount === 0;

  if (isNew) return <Onboarding />;

  const pct = usage && usage.limit > 0 ? Math.round((usage.used / usage.limit) * 100) : 0;
  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <Card>
        <div className="flex items-center justify-between p-5 pb-3">
          <h2 className="text-[15px] font-semibold">Recent generations</h2>
          <Link href="/dashboard/library" className="text-xs text-accent-text hover:underline">
            View library
          </Link>
        </div>
        {overview.recentAssets.length === 0 ? (
          <p className="px-5 pb-6 text-sm text-muted">
            Nothing generated yet.{" "}
            <Link href="/dashboard/create" className="text-accent-text hover:underline">
              Create your first campaign
            </Link>
            .
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {overview.recentAssets.map((a) => {
              const meta = assetTypeMeta[a.asset_type];
              return (
                <li key={a.id}>
                  <Link href={`/dashboard/library/${a.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-surface-hover">
                    <meta.icon className="size-4 shrink-0 text-subtle" aria-hidden />
                    <span className="min-w-0 flex-1 truncate text-sm">{a.title}</span>
                    <span className="shrink-0 text-xs text-subtle">{relativeTime(a.created_at)}</span>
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
              <h2 className="text-[15px] font-semibold">Credits this month</h2>
              <Badge tone="accent">{usage.planName}</Badge>
            </div>
            <p className="mt-4 text-3xl font-semibold tabular-nums">
              {formatNumber(usage.remaining)}
              <span className="text-base font-normal text-subtle"> / {formatNumber(usage.limit)} left</span>
            </p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-raised">
              <div className={cn("h-full rounded-full", pct >= 90 ? "bg-danger" : "bg-accent")} style={{ width: `${Math.min(100, pct)}%` }} />
            </div>
            <Link href="/dashboard/usage" className="mt-3 inline-block text-xs text-accent-text hover:underline">
              Usage details
            </Link>
          </Card>
        )}

        <Card className="p-5">
          <h2 className="text-[15px] font-semibold">Brand profile</h2>
          {overview.firstBrand ? (
            <div className="mt-3 flex items-center justify-between gap-3">
              <p className="flex items-center gap-2 text-sm">
                <Check className="size-4 text-success" aria-hidden /> {overview.firstBrand.name}
                {overview.brandCount > 1 && <span className="text-subtle">+{overview.brandCount - 1} more</span>}
              </p>
              <Button asChild size="sm" variant="secondary">
                <Link href="/dashboard/brand">Manage</Link>
              </Button>
            </div>
          ) : (
            <div className="mt-2">
              <p className="text-sm text-muted">Add your brand voice so every generation sounds like you.</p>
              <Button asChild size="sm" className="mt-3">
                <Link href="/dashboard/brand/new">Set up a brand</Link>
              </Button>
            </div>
          )}
        </Card>

        {overview.topFeatures.length > 0 && (
          <Card className="p-5">
            <h2 className="text-[15px] font-semibold">Your most-used tools</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {overview.topFeatures.map(([feature, count]) => (
                <li key={feature} className="flex justify-between">
                  <span>{featureLabels[feature] ?? feature}</span>
                  <span className="text-subtle tabular-nums">{count} runs</span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>

      <Card className="lg:col-span-2">
        <div className="flex items-center justify-between p-5 pb-3">
          <h2 className="text-[15px] font-semibold">Recent projects</h2>
          <Link href="/dashboard/projects" className="text-xs text-accent-text hover:underline">
            All projects
          </Link>
        </div>
        {overview.recentProjects.length === 0 ? (
          <p className="px-5 pb-6 text-sm text-muted">
            Projects group related generations.{" "}
            <Link href="/dashboard/projects?new=1" className="text-accent-text hover:underline">
              Create one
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
                  {labelFor(projectTypes, p.project_type)} · {relativeTime(p.updated_at)}
                </p>
              </Link>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function Onboarding() {
  const steps = [
    { title: "Set up your brand", body: "Tone, audience, colours and phrases to avoid.", href: "/dashboard/brand/new", cta: "Create brand" },
    { title: "Generate your first campaign", body: "A full campaign from a short brief.", href: "/dashboard/create", cta: "Open Campaign Studio" },
    { title: "Organise into a project", body: "Group results for a client or launch.", href: "/dashboard/projects?new=1", cta: "New project" },
  ];
  return (
    <section aria-labelledby="onboarding" className="relative overflow-hidden rounded-2xl border border-border bg-surface p-6 sm:p-8">
      <div className="pointer-events-none absolute -top-32 -right-20 size-80 rounded-full bg-accent/15 blur-3xl" />
      <h2 id="onboarding" className="relative text-lg font-semibold">
        Let&apos;s set up your workspace
      </h2>
      <p className="relative mt-1 text-sm text-muted">Three steps, about five minutes. You can do them in any order.</p>
      <ol className="relative mt-6 grid gap-4 md:grid-cols-3">
        {steps.map((s, i) => (
          <li key={s.title} className="flex flex-col rounded-xl border border-border bg-bg-subtle p-5">
            <span className="grid size-7 place-items-center rounded-full bg-accent-soft font-mono text-xs text-accent-text">{i + 1}</span>
            <h3 className="mt-3 text-sm font-semibold">{s.title}</h3>
            <p className="mt-1 flex-1 text-sm text-muted">{s.body}</p>
            <Button asChild size="sm" variant={i === 0 ? "primary" : "secondary"} className="mt-4 self-start">
              <Link href={s.href}>{s.cta}</Link>
            </Button>
          </li>
        ))}
      </ol>
    </section>
  );
}

function OverviewSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]" aria-busy="true" aria-label="Loading overview">
      <Skeleton className="h-72 rounded-xl" />
      <div className="space-y-6">
        <Skeleton className="h-36 rounded-xl" />
        <Skeleton className="h-28 rounded-xl" />
      </div>
    </div>
  );
}
