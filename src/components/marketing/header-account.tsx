import Link from "next/link";
import { LayoutDashboard } from "lucide-react";
import { Avatar } from "@/components/community/cards";
import { Button } from "@/components/ui/button";
import { getT } from "@/i18n/server";
import { displayNameFor, getSessionUser } from "@/lib/auth/session";
import { asService, one } from "@/lib/db";

/*
 * The marketing header's account area. Signed-in visitors (e.g. browsing the community)
 * get their avatar and a way back to the app instead of "Sign in / Start creating".
 * Rendered inside <Suspense>; the fallback is a neutral placeholder so a signed-in user
 * never sees the sign-in buttons flash.
 */

async function account() {
  const user = await getSessionUser();
  if (!user) return null;
  const card = await asService((tx) =>
    one<{ avatar_url: string | null; username: string }>(tx, "select avatar_url, username from public.profile_cards where id = $1", [user.id]),
  );
  return { name: displayNameFor(user), avatar: card?.avatar_url ?? null, username: card?.username ?? null, pending: user.mfaPending };
}

export async function HeaderAccount({ mobile = false }: { mobile?: boolean }) {
  const [me, { t }] = await Promise.all([account(), getT()]);
  if (!me) {
    return (
      <div className={mobile ? "grid grid-cols-2 gap-2" : "flex items-center gap-2"}>
        <Button asChild variant={mobile ? "secondary" : "ghost"} size={mobile ? "md" : "sm"}>
          <Link href="/login">{t.common.signIn}</Link>
        </Button>
        <Button asChild size={mobile ? "md" : "sm"}>
          <Link href="/register">{t.common.startCreating}</Link>
        </Button>
      </div>
    );
  }
  // A session still waiting for its second factor goes to /mfa (the dashboard would send it there anyway).
  const home = me.pending ? "/mfa" : "/dashboard";
  return (
    <div className={mobile ? "flex items-center gap-3" : "flex items-center gap-2"}>
      {me.username && !me.pending && (
        <Link href={`/u/${me.username}`} className="rounded-full focus-visible:outline-2 focus-visible:outline-ring" aria-label={t.marketing.header.myProfile}>
          <Avatar name={me.name} src={me.avatar} />
        </Link>
      )}
      <Button asChild size={mobile ? "md" : "sm"} className={mobile ? "flex-1" : undefined}>
        <Link href={home}>
          <LayoutDashboard /> {t.marketing.header.openApp}
        </Link>
      </Button>
    </div>
  );
}

export function HeaderAccountFallback({ mobile = false }: { mobile?: boolean }) {
  return <div aria-hidden className={mobile ? "h-10" : "h-8 w-40"} />;
}
