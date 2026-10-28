import Link from "next/link";
import { LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

type StatusPageProps = {
  code: string;
  title: string;
  description: string;
  primary?: { label: string; href: string };
  children?: React.ReactNode;
};

/** Full-page state for 404 / 403 / errors. */
export function StatusPage({ code, title, description, primary = { label: "Back to home", href: "/" }, children }: StatusPageProps) {
  return (
    <main id="main" className="relative grid min-h-dvh place-items-center overflow-hidden px-4">
      <div className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black,transparent_65%)]" />
      <div className="relative max-w-md text-center">
        <LogoMark className="mx-auto size-10" />
        <p className="mt-8 font-mono text-sm text-accent-text">{code}</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-3 text-[15px] text-muted">{description}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {children}
          <Button asChild>
            <Link href={primary.href}>{primary.label}</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
