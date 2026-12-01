/**
 * How a request flows through Cab Ai. Inline SVG with theme tokens, so it stays sharp and
 * readable on any screen; the text alternative is the list right after it on the page.
 */
export function ArchitectureDiagram({ labels }: { labels: Record<"browser" | "edge" | "app" | "db" | "ai" | "mail" | "files" | "rls" | "chain" | "actions", string> }) {
  const box = "fill-[var(--surface)] stroke-[var(--border-strong)]";
  const text = "fill-[var(--text)] text-[13px] font-medium";
  const sub = "fill-[var(--text-subtle)] text-[11px]";
  const line = "stroke-[var(--accent)]";
  return (
    <svg viewBox="0 0 760 360" className="h-auto w-full" role="img" aria-labelledby="arch-title">
      <title id="arch-title">{labels.app}</title>
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0L10 5L0 10z" className="fill-[var(--accent)]" />
        </marker>
      </defs>

      {/* browser */}
      <rect x="20" y="140" width="130" height="80" rx="14" className={box} />
      <text x="85" y="176" textAnchor="middle" className={text}>{labels.browser}</text>
      <text x="85" y="196" textAnchor="middle" className={sub}>React 19 · WebGL</text>

      {/* proxy */}
      <rect x="200" y="140" width="120" height="80" rx="14" className={box} />
      <text x="260" y="176" textAnchor="middle" className={text}>{labels.edge}</text>
      <text x="260" y="196" textAnchor="middle" className={sub}>CSP · i18n</text>

      {/* app */}
      <rect x="370" y="90" width="170" height="180" rx="16" className="fill-[var(--accent-soft)] stroke-[var(--accent)]" />
      <text x="455" y="124" textAnchor="middle" className={text}>{labels.app}</text>
      <text x="455" y="146" textAnchor="middle" className={sub}>Next.js 16 · RSC</text>
      <text x="455" y="178" textAnchor="middle" className={sub}>{labels.actions}</text>
      <text x="455" y="198" textAnchor="middle" className={sub}>Zod · rate limits</text>
      <text x="455" y="218" textAnchor="middle" className={sub}>sessions · TOTP</text>

      {/* services */}
      <rect x="600" y="20" width="140" height="64" rx="12" className={box} />
      <text x="670" y="48" textAnchor="middle" className={text}>{labels.db}</text>
      <text x="670" y="66" textAnchor="middle" className={sub}>{labels.rls}</text>

      <rect x="600" y="104" width="140" height="64" rx="12" className={box} />
      <text x="670" y="132" textAnchor="middle" className={text}>{labels.ai}</text>
      <text x="670" y="150" textAnchor="middle" className={sub}>{labels.chain}</text>

      <rect x="600" y="188" width="140" height="64" rx="12" className={box} />
      <text x="670" y="216" textAnchor="middle" className={text}>{labels.mail}</text>
      <text x="670" y="234" textAnchor="middle" className={sub}>TLS 1.2+</text>

      <rect x="600" y="272" width="140" height="64" rx="12" className={box} />
      <text x="670" y="300" textAnchor="middle" className={text}>{labels.files}</text>
      <text x="670" y="318" textAnchor="middle" className={sub}>sharp → WebP</text>

      {/* arrows */}
      <path d="M150 180H196" className={line} strokeWidth="2" markerEnd="url(#arrow)" fill="none" />
      <path d="M320 180H366" className={line} strokeWidth="2" markerEnd="url(#arrow)" fill="none" />
      {[52, 136, 220, 304].map((y) => (
        <path key={y} d={`M540 180C570 180 570 ${y} 596 ${y}`} className={line} strokeWidth="1.5" markerEnd="url(#arrow)" fill="none" opacity="0.8" />
      ))}
    </svg>
  );
}
