import Link from "next/link";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-7", className)}>
      <defs>
        <linearGradient id="cab-mark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#a78bfa" />
          <stop offset="1" stopColor="#7c3aed" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#cab-mark)" />
      {/* A "C" drawn as one open stroke, with a spark at its tip — an idea taking shape. */}
      <path d="M21.6 11.4A7.6 7.6 0 1 0 21.6 20.6" fill="none" stroke="white" strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="23.2" cy="9.6" r="2" fill="#7dd3fc" />
    </svg>
  );
}

export function Logo({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2.5 rounded-md", className)}>
      <LogoMark />
      <span className="text-[15px] font-semibold tracking-tight">
        Cab <span className="text-accent-text">Ai</span>
      </span>
    </Link>
  );
}
