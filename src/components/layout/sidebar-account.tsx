import { Skeleton } from "@/components/ui/surfaces";
import { getT } from "@/i18n/server";
import { displayNameFor, getSessionUser } from "@/lib/auth/session";
import { getMyUsage } from "@/lib/data/usage";
import { AccountMenu } from "./account-menu";

/** Server component: streams the signed-in user's menu and credit meter into the shell. */
export async function SidebarAccount({ inAdmin = false }: { inAdmin?: boolean }) {
  const [user, { t }] = await Promise.all([getSessionUser(), getT()]);
  if (!user) return null;
  const usage = await getMyUsage().catch(() => null);
  return (
    <>
      {user.isSuspended && (
        <p role="status" className="mb-3 rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">
          {t.account.suspended}
        </p>
      )}
      <AccountMenu
        name={displayNameFor(user)}
        email={user.email}
        isAdmin={user.isAdmin}
        inAdmin={inAdmin}
        usage={usage ? { used: usage.used, limit: usage.limit, planId: usage.planId } : null}
      />
    </>
  );
}

export function SidebarAccountSkeleton() {
  return (
    <div className="space-y-3" aria-hidden>
      <Skeleton className="h-[58px] rounded-lg" />
      <div className="flex items-center gap-2.5 p-1.5">
        <Skeleton className="size-8 rounded-full" />
        <div className="flex-1 space-y-1.5">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-2.5 w-32" />
        </div>
      </div>
    </div>
  );
}
