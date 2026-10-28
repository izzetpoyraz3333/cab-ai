import { Logo } from "@/components/brand/logo";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.05fr]">
      <main id="main" className="flex flex-col px-4 py-8 sm:px-10">
        <Logo />
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">{children}</div>
      </main>
      <aside className="relative hidden overflow-hidden border-l border-border bg-bg-subtle lg:block" aria-hidden>
        <div className="bg-grid absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
        <div className="absolute top-1/4 left-1/2 h-[420px] w-[420px] -translate-x-1/2 rounded-full bg-accent/25 blur-[120px]" />
        <div className="relative flex h-full flex-col justify-end p-14">
          <blockquote className="max-w-md">
            <p className="text-2xl leading-snug font-medium tracking-tight">
              Define your brand once. Every campaign, caption and image prompt starts from it.
            </p>
            <footer className="mt-6 text-sm text-muted">The VYRA workflow · Brief → Generate → Refine → Reuse</footer>
          </blockquote>
        </div>
      </aside>
    </div>
  );
}
