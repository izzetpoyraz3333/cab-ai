"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Dialog as DialogPrimitive } from "radix-ui";
import { CornerDownLeft, FolderPlus, Palette, Search, Sparkles, type LucideIcon } from "lucide-react";
import { Kbd } from "@/components/ui/surfaces";
import type { NavGroup } from "@/config/navigation";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";

type Command = { id: string; label: string; group: string; href: string; icon: LucideIcon; keywords?: string };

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
  const { t, fmt } = useI18n();
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const isApp = navigation.some((g) => g.items.some((i) => i.href.startsWith("/dashboard")));

  const commands = useMemo<Command[]>(() => {
    const quick: Command[] = [
      { id: "new-campaign", label: t.palette.newCampaign, group: t.palette.actions, href: "/dashboard/create", icon: Sparkles, keywords: "generate ad copy kampanya" },
      { id: "new-project", label: t.palette.newProject, group: t.palette.actions, href: "/dashboard/projects?new=1", icon: FolderPlus, keywords: "proje" },
      { id: "new-brand", label: t.palette.newBrand, group: t.palette.actions, href: "/dashboard/brand/new", icon: Palette, keywords: "marka" },
    ];
    return [
      ...(isApp ? quick : []),
      ...navigation.flatMap((g) => g.items.map((i) => ({ id: i.href, label: t.nav[i.key], group: t.palette.goTo, href: i.href, icon: i.icon }))),
    ];
  }, [navigation, t, isApp]);

  const q = query.trim().toLocaleLowerCase();
  const results = q ? commands.filter((c) => `${c.label} ${c.keywords ?? ""}`.toLocaleLowerCase().includes(q)) : commands;
  const searchLibrary: Command | null =
    q && isApp
      ? {
          id: "search",
          label: fmt(t.palette.searchLibrary, { q: query.trim() }),
          group: t.palette.searchGroup,
          href: `/dashboard/library?q=${encodeURIComponent(query.trim())}`,
          icon: Search,
        }
      : null;
  const all = searchLibrary ? [...results, searchLibrary] : results;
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
          <DialogPrimitive.Title className="sr-only">{t.palette.title}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">{t.palette.description}</DialogPrimitive.Description>
          <div className="flex items-center gap-3 border-b border-border px-4">
            <Search className="size-4 text-subtle" aria-hidden />
            <input
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setIndex(0);
              }}
              placeholder={t.palette.placeholder}
              className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-subtle"
              role="combobox"
              aria-expanded
              aria-controls="command-results"
              aria-activedescendant={all[active] ? `cmd-${all[active].id}` : undefined}
            />
          </div>
          <ul id="command-results" role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
            {all.length === 0 && <li className="px-3 py-8 text-center text-sm text-subtle">{t.palette.noMatches}</li>}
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
                    className={cn("flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm", i === active ? "bg-surface-hover text-text" : "text-muted")}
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
            <span className="flex items-center gap-1">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd> {t.palette.navigate}
            </span>
            <span className="flex items-center gap-1">
              <Kbd>Enter</Kbd> {t.palette.open}
            </span>
            <span className="flex items-center gap-1">
              <Kbd>Esc</Kbd> {t.palette.close}
            </span>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
