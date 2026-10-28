"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Dialog as DialogPrimitive } from "radix-ui";
import { CornerDownLeft, FolderPlus, Palette, Search, Sparkles, type LucideIcon } from "lucide-react";
import { Kbd } from "@/components/ui/surfaces";
import type { NavGroup } from "@/config/navigation";
import { cn } from "@/lib/utils";

type Command = { id: string; label: string; group: string; href: string; icon: LucideIcon; keywords?: string };

const quickActions: Command[] = [
  { id: "new-campaign", label: "Create a campaign", group: "Actions", href: "/dashboard/create", icon: Sparkles, keywords: "generate ad copy" },
  { id: "new-project", label: "New project", group: "Actions", href: "/dashboard/projects?new=1", icon: FolderPlus },
  { id: "new-brand", label: "Set up a brand", group: "Actions", href: "/dashboard/brand/new", icon: Palette },
];

export function CommandPalette({
  open,
  onOpenChange,
  navigation,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  navigation: NavGroup[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);

  const commands = useMemo<Command[]>(
    () => [
      ...(navigation.some((g) => g.items.some((i) => i.href.startsWith("/dashboard"))) ? quickActions : []),
      ...navigation.flatMap((g) =>
        g.items.map((i) => ({ id: i.href, label: i.label, group: "Go to", href: i.href, icon: i.icon })),
      ),
    ],
    [navigation],
  );

  const q = query.trim().toLowerCase();
  const results = q
    ? commands.filter((c) => `${c.label} ${c.keywords ?? ""}`.toLowerCase().includes(q))
    : commands;
  const searchLibrary: Command | null = q
    ? { id: "search", label: `Search library for “${query.trim()}”`, group: "Search", href: `/dashboard/library?q=${encodeURIComponent(query.trim())}`, icon: Search }
    : null;
  const all = searchLibrary && navigation.some((g) => g.items.some((i) => i.href === "/dashboard/library")) ? [...results, searchLibrary] : results;
  const active = Math.min(index, Math.max(0, all.length - 1));

  function run(command: Command) {
    onOpenChange(false);
    setQuery("");
    router.push(command.href);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIndex((active + 1) % Math.max(1, all.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setIndex((active - 1 + all.length) % Math.max(1, all.length));
    } else if (e.key === "Enter" && all[active]) {
      e.preventDefault();
      run(all[active]);
    }
  }

  let lastGroup = "";
  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) setQuery("");
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] data-[state=open]:animate-fade-in" />
        <DialogPrimitive.Content
          className="fixed top-[12vh] left-1/2 z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-xl border border-border-strong bg-surface shadow-2xl shadow-black/60 data-[state=open]:animate-fade-in"
          onKeyDown={onKeyDown}
        >
          <DialogPrimitive.Title className="sr-only">Command palette</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            Type to filter pages and actions. Use the arrow keys and Enter to choose.
          </DialogPrimitive.Description>
          <div className="flex items-center gap-3 border-b border-border px-4">
            <Search className="size-4 text-subtle" aria-hidden />
            <input
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setIndex(0);
              }}
              placeholder="Jump to a page, create something, or search your library…"
              className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-subtle"
              role="combobox"
              aria-expanded
              aria-controls="command-results"
              aria-activedescendant={all[active] ? `cmd-${all[active].id}` : undefined}
            />
          </div>
          <ul id="command-results" role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
            {all.length === 0 && <li className="px-3 py-8 text-center text-sm text-subtle">No matches.</li>}
            {all.map((c, i) => {
              const header = c.group !== lastGroup ? c.group : null;
              lastGroup = c.group;
              return (
                <li key={c.id} role="presentation">
                  {header && <p className="px-3 pt-2 pb-1 text-[11px] font-medium tracking-wide text-subtle uppercase">{header}</p>}
                  <button
                    id={`cmd-${c.id}`}
                    role="option"
                    aria-selected={i === active}
                    type="button"
                    onMouseMove={() => setIndex(i)}
                    onClick={() => run(c)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm",
                      i === active ? "bg-surface-hover text-text" : "text-muted",
                    )}
                  >
                    <c.icon className="size-4 text-subtle" aria-hidden />
                    <span className="flex-1">{c.label}</span>
                    {i === active && <CornerDownLeft className="size-3.5 text-subtle" aria-hidden />}
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="flex items-center gap-3 border-t border-border px-4 py-2.5 text-[11px] text-subtle">
            <span className="flex items-center gap-1"><Kbd>↑</Kbd><Kbd>↓</Kbd> navigate</span>
            <span className="flex items-center gap-1"><Kbd>Enter</Kbd> open</span>
            <span className="flex items-center gap-1"><Kbd>Esc</Kbd> close</span>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
