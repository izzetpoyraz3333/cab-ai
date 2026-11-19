"use client";

import { useEffect, useRef, useState } from "react";
import { Download, ImagePlus, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { useI18n } from "@/i18n/client";
import { coverRect, exportName, POST_FORMATS, POST_TEMPLATES, readableOn, wrapText, type PostFormat, type PostTemplate } from "@/lib/designer";
import { downloadBlob } from "@/lib/export";
import { cn } from "@/lib/utils";

/*
 * Post designer: the user's own photo + a template + the campaign's headline, drawn on a canvas
 * and exported as PNG in social sizes. The photo never leaves the browser (no upload).
 */

const DEFAULT_PALETTES = [
  ["#7c3aed", "#0ea5e9"],
  ["#c2410c", "#14532d"],
  ["#111827", "#f59e0b"],
  ["#db2777", "#4c1d95"],
];

export type DesignerSource = { title: string; headlines: string[]; ctas: string[]; brandName: string | null; colors: string[] };

export function PostDesigner({ source }: { source: DesignerSource | null }) {
  const { t, fmt } = useI18n();
  const d = t.designer;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [format, setFormat] = useState<PostFormat>("square");
  const [template, setTemplate] = useState<PostTemplate>("overlay");
  const [headline, setHeadline] = useState(source?.headlines[0] ?? d.sampleHeadline);
  const [cta, setCta] = useState(source?.ctas[0] ?? d.sampleCta);
  const [brand, setBrand] = useState(source?.brandName ?? "");
  const palettes = source?.colors.length ? [[source.colors[0], source.colors[1] ?? source.colors[0]], ...DEFAULT_PALETTES] : DEFAULT_PALETTES;
  const [palette, setPalette] = useState(0);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const [primary, secondary] = palettes[Math.min(palette, palettes.length - 1)];

  // Redraw whenever anything changes.
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const { width: W, height: H } = POST_FORMATS[format];
    el.width = W;
    el.height = H;
    const family = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
    const pad = Math.round(Math.min(W, H) * 0.07);

    const fillGradient = (x: number, y: number, w: number, h: number) => {
      const g = ctx.createLinearGradient(x, y, x + w, y + h);
      g.addColorStop(0, primary);
      g.addColorStop(1, secondary);
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);
    };
    const drawPhoto = (box: { x: number; y: number; width: number; height: number }) => {
      if (!image) return fillGradient(box.x, box.y, box.width, box.height);
      const r = coverRect(image, box, zoom, offset);
      ctx.save();
      ctx.beginPath();
      ctx.rect(box.x, box.y, box.width, box.height);
      ctx.clip();
      ctx.drawImage(image, r.x, r.y, r.width, r.height);
      ctx.restore();
    };
    const drawText = (text: string, x: number, y: number, maxW: number, size: number, color: string, weight = 700, maxLines = 5) => {
      ctx.font = `${weight} ${size}px ${family}`;
      ctx.fillStyle = color;
      ctx.textBaseline = "top";
      const lines = wrapText(text, maxW, (s) => ctx.measureText(s).width, maxLines);
      lines.forEach((line, i) => ctx.fillText(line, x, y + i * size * 1.15));
      return y + lines.length * size * 1.15;
    };
    const drawPill = (text: string, x: number, y: number, size: number, bg: string) => {
      ctx.font = `600 ${size}px ${family}`;
      const w = Math.min(ctx.measureText(text).width + size * 1.6, W - x - pad);
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(x, y, w, size * 2.1, size * 1.05);
      ctx.fill();
      ctx.fillStyle = readableOn(bg);
      ctx.textBaseline = "middle";
      ctx.fillText(text, x + size * 0.8, y + size * 1.05, w - size * 1.6);
    };
    const hSize = Math.round(Math.min(W, H) * (format === "landscape" ? 0.075 : 0.068));
    const sSize = Math.round(hSize * 0.42);

    ctx.clearRect(0, 0, W, H);
    if (template === "overlay") {
      drawPhoto({ x: 0, y: 0, width: W, height: H });
      const g = ctx.createLinearGradient(0, H * 0.35, 0, H);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, "rgba(0,0,0,0.78)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.font = `700 ${hSize}px ${family}`;
      const lines = wrapText(headline, W - pad * 2, (s) => ctx.measureText(s).width, 4);
      const blockH = lines.length * hSize * 1.15 + sSize * 3.2;
      const end = drawText(headline, pad, H - pad - blockH, W - pad * 2, hSize, "#ffffff", 700, 4);
      if (cta) drawPill(cta, pad, end + sSize, sSize, primary);
    } else if (template === "card") {
      drawPhoto({ x: 0, y: 0, width: W, height: H });
      const cw = W - pad * 2;
      ctx.font = `700 ${hSize}px ${family}`;
      const lines = wrapText(headline, cw - pad * 1.6, (s) => ctx.measureText(s).width, 4);
      const ch = lines.length * hSize * 1.15 + sSize * 4 + pad;
      const cy = H - pad - ch;
      ctx.fillStyle = "rgba(255,255,255,0.94)";
      ctx.beginPath();
      ctx.roundRect(pad, cy, cw, ch, pad * 0.5);
      ctx.fill();
      const end = drawText(headline, pad * 1.8, cy + pad * 0.8, cw - pad * 1.6, hSize, "#0b0b14", 700, 4);
      if (cta) drawPill(cta, pad * 1.8, end + sSize * 0.6, sSize, primary);
    } else if (template === "split") {
      const photoH = Math.round(H * (format === "landscape" ? 1 : 0.58));
      if (format === "landscape") {
        drawPhoto({ x: 0, y: 0, width: Math.round(W * 0.52), height: H });
        fillGradient(Math.round(W * 0.52), 0, W - Math.round(W * 0.52), H);
        const x = Math.round(W * 0.52) + pad;
        const end = drawText(headline, x, pad * 1.4, W - x - pad, Math.round(hSize * 0.85), readableOn(primary), 700, 5);
        if (cta) drawPill(cta, x, end + sSize, sSize, readableOn(primary) === "#ffffff" ? "#ffffff" : "#0b0b14");
      } else {
        drawPhoto({ x: 0, y: 0, width: W, height: photoH });
        fillGradient(0, photoH, W, H - photoH);
        const end = drawText(headline, pad, photoH + pad, W - pad * 2, hSize, readableOn(primary), 700, 4);
        if (cta) drawPill(cta, pad, end + sSize, sSize, readableOn(primary) === "#ffffff" ? "#ffffff" : "#0b0b14");
      }
    } else {
      fillGradient(0, 0, W, H);
      const inset = Math.round(pad * 0.8);
      drawPhoto({ x: inset, y: inset, width: W - inset * 2, height: H - inset * 2 });
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fillRect(inset, inset, W - inset * 2, H - inset * 2);
      ctx.font = `700 ${hSize}px ${family}`;
      const lines = wrapText(headline, W - pad * 4, (s) => ctx.measureText(s).width, 4);
      const y = (H - lines.length * hSize * 1.15) / 2;
      ctx.textAlign = "center";
      lines.forEach((line, i) => {
        ctx.fillStyle = "#ffffff";
        ctx.fillText(line, W / 2, y + i * hSize * 1.15);
      });
      ctx.textAlign = "left";
    }

    if (brand) {
      ctx.font = `600 ${sSize}px ${family}`;
      ctx.textBaseline = "top";
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = "rgba(0,0,0,0.45)";
      ctx.shadowBlur = 12;
      ctx.fillText(brand.toUpperCase(), pad, pad);
      ctx.shadowBlur = 0;
    }
  }, [format, template, headline, cta, brand, primary, secondary, image, zoom, offset]);

  function choosePhoto(file: File | undefined) {
    if (!file || !file.type.startsWith("image/")) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setImage(img);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
    };
    img.src = url;
  }

  function exportPng() {
    canvas.current?.toBlob((blob) => blob && downloadBlob(blob, exportName(headline, format)), "image/png");
  }

  // Drag the photo to reposition it (pointer events work for mouse, touch and pen).
  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!image) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drag.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setOffset({
      x: Math.max(-1, Math.min(1, drag.current.ox - ((e.clientX - drag.current.x) / rect.width) * 4)),
      y: Math.max(-1, Math.min(1, drag.current.oy - ((e.clientY - drag.current.y) / rect.height) * 4)),
    });
  };

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
      <div className="space-y-5">
        <div role="group" aria-label={d.format} className="grid grid-cols-3 gap-2">
          {(Object.keys(POST_FORMATS) as PostFormat[]).map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={format === f}
              onClick={() => setFormat(f)}
              className={cn("rounded-lg border px-2 py-2 text-xs", format === f ? "border-accent bg-accent-soft text-text" : "border-border text-muted hover:text-text")}
            >
              <span className="block font-medium">{d.formats[f]}</span>
              <span className="block font-mono text-[10px] text-subtle">
                {POST_FORMATS[f].width}×{POST_FORMATS[f].height}
              </span>
            </button>
          ))}
        </div>

        <div role="group" aria-label={d.template} className="grid grid-cols-2 gap-2">
          {POST_TEMPLATES.map((tpl) => (
            <button
              key={tpl}
              type="button"
              aria-pressed={template === tpl}
              onClick={() => setTemplate(tpl)}
              className={cn("rounded-lg border px-3 py-2 text-left text-xs", template === tpl ? "border-accent bg-accent-soft text-text" : "border-border text-muted hover:text-text")}
            >
              {d.templates[tpl]}
            </button>
          ))}
        </div>

        <div className="rounded-xl border border-dashed border-border-strong p-4">
          <label className="flex cursor-pointer items-center gap-3 text-sm">
            <ImagePlus className="size-5 text-accent-text" aria-hidden />
            <span className="flex-1">{image ? d.replacePhoto : d.addPhoto}</span>
            <input type="file" accept="image/*" className="sr-only" aria-label={d.addPhoto} onChange={(e) => choosePhoto(e.target.files?.[0])} />
          </label>
          <p className="mt-2 text-xs text-subtle">{d.photoPrivacy}</p>
          {image && (
            <div className="mt-3 space-y-2">
              <label className="flex items-center gap-3 text-xs text-muted">
                {d.zoom}
                <input type="range" min={1} max={3} step={0.05} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="flex-1 accent-[var(--accent)]" aria-label={d.zoom} />
              </label>
              <div className="flex gap-2">
                <Button size="sm" variant="ghost" onClick={() => (setZoom(1), setOffset({ x: 0, y: 0 }))}>
                  <RotateCcw /> {d.resetPhoto}
                </Button>
                <Button size="sm" variant="ghost" className="text-danger hover:bg-danger-soft hover:text-danger" onClick={() => setImage(null)}>
                  <Trash2 /> {d.removePhoto}
                </Button>
              </div>
            </div>
          )}
        </div>

        {source && source.headlines.length > 1 && (
          <Field label={d.pickHeadline} htmlFor="d-pick">
            <Select id="d-pick" value={source.headlines.indexOf(headline)} onChange={(e) => setHeadline(source.headlines[Number(e.target.value)] ?? headline)}>
              <option value={-1} disabled>
                {d.custom}
              </option>
              {source.headlines.map((h, i) => (
                <option key={i} value={i}>
                  {h}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label={d.headline} htmlFor="d-headline">
          <Textarea id="d-headline" rows={3} maxLength={160} value={headline} onChange={(e) => setHeadline(e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={d.cta} htmlFor="d-cta" optional>
            <Input id="d-cta" maxLength={40} value={cta} onChange={(e) => setCta(e.target.value)} />
          </Field>
          <Field label={d.brand} htmlFor="d-brand" optional>
            <Input id="d-brand" maxLength={40} value={brand} onChange={(e) => setBrand(e.target.value)} />
          </Field>
        </div>
        <div role="group" aria-label={d.colors} className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted">{d.colors}</span>
          {palettes.map(([a, b], i) => (
            <button
              key={`${a}-${b}-${i}`}
              type="button"
              aria-pressed={palette === i}
              aria-label={fmt(t.adPreview.paletteN, { n: i + 1 })}
              onClick={() => setPalette(i)}
              className={cn("size-7 rounded-full ring-offset-2 ring-offset-bg", palette === i ? "ring-2 ring-text" : "ring-1 ring-border-strong")}
              style={{ background: `linear-gradient(135deg, ${a}, ${b})` }}
            />
          ))}
        </div>
        <Button onClick={exportPng} size="lg" className="w-full">
          <Download /> {d.download}
        </Button>
      </div>

      <div className="flex min-w-0 items-start justify-center rounded-2xl bg-bg-subtle p-4 sm:p-8">
        <canvas
          ref={canvas}
          role="img"
          aria-label={fmt(d.previewLabel, { headline })}
          data-testid="designer-canvas"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={() => (drag.current = null)}
          className={cn(
            "h-auto max-h-[75vh] w-auto max-w-full rounded-lg shadow-2xl",
            image && "cursor-grab touch-none active:cursor-grabbing",
          )}
        />
      </div>
    </div>
  );
}
