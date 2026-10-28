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
  Sparkles,
  Star,
  Users,
  Wand2,
  type LucideIcon,
} from "lucide-react";

export type NavItem = { label: string; href: string; icon: LucideIcon; exact?: boolean };
export type NavGroup = { label: string; items: NavItem[] };

export const appNavigation: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      { label: "Overview", href: "/dashboard", icon: LayoutDashboard, exact: true },
      { label: "Assistant", href: "/dashboard/assistant", icon: Bot },
    ],
  },
  {
    label: "Create",
    items: [
      { label: "Campaign Studio", href: "/dashboard/create", icon: Sparkles },
      { label: "Visual Lab", href: "/dashboard/visual-lab", icon: Wand2 },
      { label: "Prompt Library", href: "/dashboard/prompts", icon: ScrollText },
    ],
  },
  {
    label: "Organize",
    items: [
      { label: "Campaigns", href: "/dashboard/campaigns", icon: Megaphone },
      { label: "Projects", href: "/dashboard/projects", icon: FolderKanban },
      { label: "Brands", href: "/dashboard/brand", icon: Palette },
      { label: "Library", href: "/dashboard/library", icon: Library },
      { label: "Favorites", href: "/dashboard/favorites", icon: Star },
      { label: "History", href: "/dashboard/history", icon: History },
    ],
  },
  {
    label: "Account",
    items: [
      { label: "Usage", href: "/dashboard/usage", icon: Gauge },
      { label: "Billing", href: "/dashboard/billing", icon: CreditCard },
      { label: "Settings", href: "/dashboard/settings", icon: Settings },
    ],
  },
];

export const adminNavigation: NavGroup[] = [
  {
    label: "Administration",
    items: [
      { label: "Overview", href: "/admin", icon: Shield, exact: true },
      { label: "Users", href: "/admin/users", icon: Users },
      { label: "Usage", href: "/admin/usage", icon: BarChart3 },
      { label: "Projects", href: "/admin/projects", icon: FolderKanban },
      { label: "AI providers", href: "/admin/ai-providers", icon: Bot },
      { label: "Plans & costs", href: "/admin/plans", icon: CreditCard },
      { label: "System & audit", href: "/admin/system", icon: Building2 },
    ],
  },
];

export const marketingNavigation = [
  { label: "Product", href: "/#product" },
  { label: "Features", href: "/features" },
  { label: "Pricing", href: "/pricing" },
  { label: "About", href: "/about" },
] as const;

export function isActive(pathname: string, item: Pick<NavItem, "href" | "exact">) {
  return item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
}
