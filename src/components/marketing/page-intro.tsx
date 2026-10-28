import { Reveal } from "./reveal";

export function PageIntro({ eyebrow, title, description }: { eyebrow: string; title: string; description?: string }) {
  return (
    <section className="relative overflow-hidden px-4 pt-20 pb-14 sm:px-6">
      <div className="pointer-events-none absolute top-[-260px] left-1/2 h-[420px] w-[760px] -translate-x-1/2 rounded-full bg-accent/15 blur-[110px]" />
      <Reveal className="relative mx-auto max-w-3xl text-center">
        <p className="text-xs font-medium tracking-[0.14em] text-accent-text uppercase">{eyebrow}</p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">{title}</h1>
        {description && <p className="mx-auto mt-5 max-w-xl text-[15px] leading-relaxed text-muted sm:text-base">{description}</p>}
      </Reveal>
    </section>
  );
}

/** Readable long-form typography for legal and about pages. */
export function Prose({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-2xl px-4 pb-24 text-[15px] leading-relaxed text-muted sm:px-6 [&_a]:text-accent-text [&_a]:underline-offset-4 hover:[&_a]:underline [&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-text [&_li]:mt-1.5 [&_p]:mt-4 [&_strong]:text-text [&_ul]:mt-4 [&_ul]:list-disc [&_ul]:pl-5">
      {children}
    </div>
  );
}
