"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/i18n/client";
import { Button } from "./button";

type CopyButtonProps = {
  value: string;
  label?: string;
  size?: "sm" | "icon-sm";
  variant?: "ghost" | "secondary";
};

export function CopyButton({ value, label: labelProp, size = "icon-sm", variant = "ghost" }: CopyButtonProps) {
  const { t } = useI18n();
  const label = labelProp ?? t.common.copy;
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error(t.common.clipboardBlocked);
    }
  }

  const Icon = copied ? Check : Copy;
  return (
    <Button type="button" size={size} variant={variant} onClick={copy} aria-label={size === "icon-sm" ? label : undefined}>
      <Icon className={copied ? "text-success" : undefined} />
      {size !== "icon-sm" && (copied ? t.common.copied : label)}
      <span className="sr-only" aria-live="polite">
        {copied ? t.common.copiedToClipboard : ""}
      </span>
    </Button>
  );
}
