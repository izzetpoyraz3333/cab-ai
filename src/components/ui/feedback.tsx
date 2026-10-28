import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./button";

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: { label: string; href: string };
  className?: string;
  children?: React.ReactNode;
};

export function EmptyState({ icon: Icon, title, description, action, className, children }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "relative flex flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed border-border-strong px-6 py-14 text-center",
        className,
      )}
    >
      <div className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />
      <div className="relative mb-4 grid size-11 place-items-center rounded-xl border border-border-strong bg-surface-raised text-accent-text shadow-[0_0_32px_-8px_rgb(139_92_246/0.5)]">
        <Icon className="size-5" aria-hidden />
      </div>
      <h3 className="relative text-[15px] font-semibold">{title}</h3>
      <p className="relative mt-1.5 max-w-sm text-sm text-muted">{description}</p>
      {action && (
        <Button asChild className="relative mt-5" size="sm">
          <Link href={action.href}>{action.label}</Link>
        </Button>
      )}
      {children && <div className="relative mt-5">{children}</div>}
    </div>
  );
}

type PageHeaderProps = {
  title: string;
  description?: string;
  eyebrow?: string;
  actions?: React.ReactNode;
};

export function PageHeader({ title, description, eyebrow, actions }: PageHeaderProps) {
  return (
    <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && (
          <p className="mb-1.5 text-xs font-medium tracking-wide text-accent-text uppercase">{eyebrow}</p>
        )}
        <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function Spinner({ className, label = "Loading" }: { className?: string; label?: string }) {
  return (
    <span role="status" className={cn("inline-flex items-center gap-2 text-sm text-muted", className)}>
      <span className="size-4 animate-spin rounded-full border-2 border-accent/30 border-t-accent" aria-hidden />
      <span className="sr-only">{label}</span>
    </span>
  );
}
