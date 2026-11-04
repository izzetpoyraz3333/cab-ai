"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useI18n } from "@/i18n/client";
import { GO_SHORTCUTS, isTypingTarget, resolveShortcut } from "@/lib/shortcuts";

function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="inline-grid min-w-6 place-items-center rounded-md border border-border-strong bg-bg-subtle px-1.5 py-0.5 font-mono text-[11px] text-text">{children}</kbd>;
}

/** Global shortcuts for the app shell plus the "?" help dialog. */
export function KeyboardShortcuts({ onSearch }: { onSearch: () => void }) {
  const { t } = useI18n();
  const k = t.shortcuts;
  const router = useRouter();
  const [help, setHelp] = useState(false);
  const pending = useRef<{ keys: string[]; timer?: ReturnType<typeof setTimeout> }>({ keys: [] });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || isTypingTarget(e.target)) return;
      if (e.key.length !== 1) return;
      const state = pending.current;
      clearTimeout(state.timer);
      const action = resolveShortcut([...state.keys, e.key]);
      if (action?.type === "pending") {
        state.keys = [...state.keys, e.key];
        state.timer = setTimeout(() => (state.keys = []), 1200);
        return;
      }
      state.keys = [];
      if (!action) return;
      e.preventDefault();
      if (action.type === "go") router.push(action.href);
      else if (action.type === "search") onSearch();
      else setHelp(true);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onSearch, router]);

  return (
    <Dialog open={help} onOpenChange={setHelp}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{k.title}</DialogTitle>
          <DialogDescription>{k.body}</DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm">
          <dt className="flex gap-1">
            <Kbd>Ctrl</Kbd>
            <Kbd>K</Kbd>
          </dt>
          <dd className="text-muted">{k.palette}</dd>
          <dt>
            <Kbd>/</Kbd>
          </dt>
          <dd className="text-muted">{k.search}</dd>
          <dt>
            <Kbd>?</Kbd>
          </dt>
          <dd className="text-muted">{k.help}</dd>
          {GO_SHORTCUTS.map((s) => (
            <div key={s.key} className="contents">
              <dt className="flex gap-1">
                <Kbd>G</Kbd>
                <Kbd>{s.key.toUpperCase()}</Kbd>
              </dt>
              <dd className="text-muted">{t.nav[s.label]}</dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}
