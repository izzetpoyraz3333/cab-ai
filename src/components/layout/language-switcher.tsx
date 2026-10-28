"use client";

import { useTransition } from "react";
import { Check, Languages } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useI18n } from "@/i18n/client";
import { localeNames, locales, type Locale } from "@/i18n/config";
import { setLocale } from "@/lib/actions/locale";
import { cn } from "@/lib/utils";

/**
 * EN / TR switcher. After saving the preference we do a full reload: the URL stays the
 * same, and every prerendered page and client-side cache must switch language together.
 */
export function LanguageSwitcher({ compact = false, className }: { compact?: boolean; className?: string }) {
  const { locale, t, fmt } = useI18n();
  const [pending, startTransition] = useTransition();

  function choose(next: Locale) {
    if (next === locale) return;
    startTransition(async () => {
      await setLocale(next);
      window.location.reload();
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size={compact ? "icon-sm" : "sm"}
          loading={pending}
          className={cn("text-muted", className)}
          aria-label={`${t.languageSwitcher.label} — ${fmt(t.languageSwitcher.current, { name: localeNames[locale] })}`}
        >
          {!pending && <Languages />}
          {!compact && <span className="uppercase">{locale}</span>}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        {locales.map((l) => (
          <DropdownMenuItem key={l} onSelect={() => choose(l)} lang={l}>
            <span className="w-6 font-mono text-xs text-subtle uppercase">{l}</span>
            <span className="flex-1">{localeNames[l]}</span>
            {l === locale && <Check className="!text-accent-text" aria-hidden />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
