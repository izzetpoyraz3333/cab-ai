import {
  BarChart3,
  Bot,
  Building2,
  CreditCard,
  FolderKanban,
  Gauge,
  History,
  LayoutDashboard,
  Library,
  Megaphone,
  Palette,
  ScrollText,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
  Wand2,
  type LucideIcon,
} from "lucide-react";
import type { Dictionary } from "@/i18n";

/** Labels are dictionary keys under `nav`, so navigation is translated in one place. */
type NavKey = Exclude<keyof Dictionary["nav"], "groups" | "marketing">;
type GroupKey = keyof Dictionary["nav"]["groups"];

export type NavItem = { key: NavKey; href: string; icon: LucideIcon; exact?: boolean };
export type NavGroup = { key: GroupKey; items: NavItem[] };

export const appNavigation: NavGroup[] = [
  {
    key: "workspace",
    items: [
      { key: "overview", href: "/dashboard", icon: LayoutDashboard, exact: true },
      { key: "assistant", href: "/dashboard/assistant", icon: Bot },
    ],
  },
  {
    key: "create",
    items: [
      { key: "campaignStudio", href: "/dashboard/create", icon: Sparkles },
      { key: "visualLab", href: "/dashboard/visual-lab", icon: Wand2 },
      { key: "promptLibrary", href: "/dashboard/prompts", icon: ScrollText },
    ],
  },
  {
    key: "organize",
    items: [
      { key: "campaigns", href: "/dashboard/campaigns", icon: Megaphone },
      { key: "projects", href: "/dashboard/projects", icon: FolderKanban },
      { key: "brands", href: "/dashboard/brand", icon: Palette },
      { key: "library", href: "/dashboard/library", icon: Library },
      { key: "favorites", href: "/dashboard/favorites", icon: Star },
      { key: "history", href: "/dashboard/history", icon: History },
    ],
  },
  {
    key: "account",
    items: [
      { key: "usage", href: "/dashboard/usage", icon: Gauge },
      { key: "billing", href: "/dashboard/billing", icon: CreditCard },
      { key: "settings", href: "/dashboard/settings", icon: Settings },
    ],
  },
];

export const adminNavigation: NavGroup[] = [
  {
    key: "administration",
    items: [
      { key: "overview", href: "/admin", icon: Shield, exact: true },
      { key: "users", href: "/admin/users", icon: Users },
      { key: "security", href: "/admin/security", icon: ShieldCheck },
      { key: "usage", href: "/admin/usage", icon: BarChart3 },
      { key: "projects", href: "/admin/projects", icon: FolderKanban },
      { key: "aiProviders", href: "/admin/ai-providers", icon: Bot },
      { key: "plansCosts", href: "/admin/plans", icon: CreditCard },
      { key: "systemAudit", href: "/admin/system", icon: Building2 },
    ],
  },
];

export const marketingNavigation = [
  { key: "product", href: "/#product" },
  { key: "features", href: "/features" },
  { key: "pricing", href: "/pricing" },
  { key: "about", href: "/about" },
] as const;

export function isActive(pathname: string, item: Pick<NavItem, "href" | "exact">) {
  return item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
}
