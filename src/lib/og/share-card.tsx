import { ImageResponse } from "next/og";

export const OG_SIZE = { width: 1200, height: 630 };

/** 1200×630 share image: brand, a label, the title, a subtitle and the author. Text only — nothing user-supplied is fetched. */
export function shareCard({ label, title, subtitle, author, stat }: { label: string; title: string; subtitle?: string | null; author?: string | null; stat?: string }) {
  const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "linear-gradient(135deg, #0b0b12 0%, #1a1430 55%, #2a1b4a 100%)",
          color: "#f5f5fa",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 30 }}>
          <div style={{ width: 52, height: 52, borderRadius: 14, background: "#8b5cf6", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 32, color: "#fff" }}>
            V
          </div>
          <span>VYRA AI</span>
          <span style={{ marginLeft: "auto", fontSize: 24, color: "#c4b5fd", border: "2px solid #4c3a7a", borderRadius: 999, padding: "6px 20px" }}>{clip(label, 40)}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 68, lineHeight: 1.1, letterSpacing: -1.5 }}>{clip(title, 90)}</div>
          {subtitle ? <div style={{ fontSize: 30, color: "#a5a6bd", lineHeight: 1.35 }}>{clip(subtitle, 150)}</div> : null}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 26, color: "#a5a6bd" }}>
          <span>{author ? clip(author, 50) : ""}</span>
          <span>{stat ?? ""}</span>
        </div>
      </div>
    ),
    OG_SIZE,
  );
}
