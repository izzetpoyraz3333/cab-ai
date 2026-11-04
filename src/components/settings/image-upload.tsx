"use client";

import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";

const ACCEPT = "image/png,image/jpeg,image/webp,image/gif,image/avif";
const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Upload / replace / remove one image (profile photo or brand logo). The server validates and
 * re-encodes everything; the size check here only saves a pointless upload.
 */
export function ImageUpload({
  endpoint,
  currentUrl,
  label,
  hint,
  shape = "circle",
  fallback,
}: {
  endpoint: string;
  currentUrl: string | null;
  label: string;
  hint: string;
  shape?: "circle" | "square";
  fallback: string;
}) {
  const { t } = useI18n();
  const u = t.uploads;
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const [url, setUrl] = useState(currentUrl);
  const [busy, setBusy] = useState<"upload" | "remove" | null>(null);

  async function send(method: "POST" | "DELETE", file?: File) {
    setBusy(method === "POST" ? "upload" : "remove");
    try {
      const body = file ? new FormData() : undefined;
      if (file && body) body.set("file", file);
      const res = await fetch(endpoint, { method, body, credentials: "same-origin" });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; url?: string; error?: keyof typeof u.errors };
      if (!res.ok || !json.ok) {
        toast.error(u.errors[json.error ?? "internal"] ?? u.errors.internal);
        return;
      }
      setUrl(json.url ?? null);
      toast.success(method === "POST" ? u.saved : u.removed);
      router.refresh();
    } catch {
      toast.error(u.errors.internal);
    } finally {
      setBusy(null);
      if (input.current) input.current.value = "";
    }
  }

  function pick(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_BYTES) {
      toast.error(u.errors.too_large);
      event.target.value = "";
      return;
    }
    void send("POST", file);
  }

  return (
    <div className="flex items-center gap-4">
      <div className={cn("grid size-20 shrink-0 place-items-center overflow-hidden border border-border bg-bg-subtle", shape === "circle" ? "rounded-full" : "rounded-xl")}>
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- same-origin upload, already resized on the server
          <img src={url} alt={label} className={cn("size-full", shape === "circle" ? "object-cover" : "object-contain p-1")} />
        ) : (
          <span aria-hidden className="text-xl font-semibold text-accent-text">
            {fallback}
          </span>
        )}
      </div>
      <div className="min-w-0">
        <p className="text-sm font-medium" id={`${id}-label`}>
          {label}
        </p>
        <p className="mt-0.5 text-xs text-subtle" id={`${id}-hint`}>
          {hint}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <input ref={input} id={id} type="file" accept={ACCEPT} className="sr-only" onChange={pick} aria-describedby={`${id}-hint`} />
          <Button size="sm" variant="secondary" loading={busy === "upload"} disabled={busy !== null} onClick={() => input.current?.click()}>
            <ImagePlus /> {url ? u.replace : u.upload}
          </Button>
          {url && (
            <Button size="sm" variant="ghost" className="text-subtle hover:text-danger" loading={busy === "remove"} disabled={busy !== null} onClick={() => send("DELETE")}>
              <Trash2 /> {u.remove}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
