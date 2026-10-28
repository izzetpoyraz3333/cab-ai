"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "./button";

type CopyButtonProps = {
  value: string;
  label?: string;
  size?: "sm" | "icon-sm";
  variant?: "ghost" | "secondary";
};

export function CopyButton({ value, label = "Copy", size = "icon-sm", variant = "ghost" }: CopyButtonProps) {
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
      toast.error("Clipboard access was blocked by the browser.");
    }
  }

  const Icon = copied ? Check : Copy;
  return (
    <Button type="button" size={size} variant={variant} onClick={copy} aria-label={size === "icon-sm" ? label : undefined}>
      <Icon className={copied ? "text-success" : undefined} />
      {size !== "icon-sm" && (copied ? "Copied" : label)}
      <span className="sr-only" aria-live="polite">
        {copied ? "Copied to clipboard" : ""}
      </span>
    </Button>
  );
}
