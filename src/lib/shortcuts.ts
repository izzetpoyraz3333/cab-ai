/*
 * App keyboard shortcuts. "g" followed by a letter jumps to a page (as in GitHub/Gmail);
 * "/" opens search and "?" shows the help. Ignored while typing in a field.
 */

export const GO_SHORTCUTS = [
  { key: "d", href: "/dashboard", label: "overview" },
  { key: "c", href: "/dashboard/create", label: "campaignStudio" },
  { key: "v", href: "/dashboard/visual-lab", label: "visualLab" },
  { key: "3", href: "/dashboard/3d-lab", label: "threeDLab" },
  { key: "l", href: "/dashboard/library", label: "library" },
  { key: "p", href: "/dashboard/projects", label: "projects" },
  { key: "b", href: "/dashboard/brand", label: "brands" },
  { key: "k", href: "/dashboard/calendar", label: "calendar" },
  { key: "m", href: "/community", label: "community" },
  { key: "n", href: "/dashboard/notifications", label: "notifications" },
  { key: "s", href: "/dashboard/settings", label: "settings" },
] as const;

export type ShortcutAction = { type: "go"; href: string } | { type: "search" } | { type: "help" } | { type: "pending" } | null;

/** Resolve the keys pressed so far (e.g. ["g", "l"]) into an action. */
export function resolveShortcut(keys: string[]): ShortcutAction {
  const [first, second] = keys.map((k) => k.toLowerCase());
  if (keys.length === 1) {
    if (first === "/") return { type: "search" };
    if (first === "?") return { type: "help" };
    if (first === "g") return { type: "pending" };
    return null;
  }
  if (first === "g" && keys.length === 2) {
    const hit = GO_SHORTCUTS.find((s) => s.key === second);
    return hit ? { type: "go", href: hit.href } : null;
  }
  return null;
}

/** True when the key press happens while the user is typing somewhere. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || typeof (target as HTMLElement).closest !== "function") return false;
  return Boolean((target as HTMLElement).closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="combobox"]'));
}
