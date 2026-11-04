import "server-only";
import type { Locale } from "@/i18n/config";
import { asService, many, one, type Tx } from "@/lib/db";
import { publicEnv } from "@/lib/env/public";
import { emailTemplates, sendMail } from "./mailer";

/*
 * Weekly digest: for members who opted in, what the people they follow shared this week, the
 * open challenges and their unread notifications. Sent by POST /api/cron/digest (call it from
 * any scheduler); each member gets at most one digest every six days. Empty weeks are skipped.
 */

export type DigestData = {
  name: string;
  posts: { id: string; title: string; author: string }[];
  challenges: { id: string; title: string; endsAt: string }[];
  unread: number;
};

/** What goes into one member's digest. Runs with the service role; reads only public content plus their own counts. */
export async function collectDigest(tx: Tx, userId: string, locale: Locale): Promise<DigestData | null> {
  const profile = await one<{ name: string }>(tx, "select coalesce(display_name, username) as name from public.profiles where id = $1 and not is_suspended", [userId]);
  if (!profile) return null;
  const posts = await many<{ id: string; title: string; author: string }>(
    tx,
    `select p.id, p.title, coalesce(c.display_name, c.username) as author
       from public.community_posts p
       join public.follows f on f.followee_id = p.user_id and f.follower_id = $1
       join public.profile_cards c on c.id = p.user_id
      where p.hidden_at is null and p.created_at > now() - interval '7 days'
      order by p.like_count desc, p.created_at desc
      limit 5`,
    [userId],
  );
  const challenges = await many<{ id: string; title: string; ends_at: string }>(
    tx,
    `select id, case when $1 = 'tr' then title_tr else title_en end as title, ends_at
       from public.challenges where now() >= starts_at and now() < ends_at order by ends_at limit 3`,
    [locale],
  );
  const unread = await one<{ n: number }>(tx, "select count(*)::int as n from public.notifications where user_id = $1 and read_at is null", [userId]);
  const data = { name: profile.name, posts, challenges: challenges.map((c) => ({ id: c.id, title: c.title, endsAt: c.ends_at })), unread: unread?.n ?? 0 };
  return data.posts.length + data.challenges.length + data.unread === 0 ? null : data;
}

/** Send due digests. Returns how many were sent and skipped (nothing to say). */
export async function sendWeeklyDigests(limit = 200): Promise<{ sent: number; skipped: number }> {
  const due = await asService((tx) =>
    many<{ id: string; email: string; locale: Locale }>(
      tx,
      `select p.id, u.email, p.locale
         from public.profiles p join auth.users u on u.id = p.id
        where p.digest_opt_in and not p.is_suspended and u.email_verified_at is not null
          and (p.digest_sent_at is null or p.digest_sent_at < now() - interval '6 days')
        order by p.digest_sent_at nulls first
        limit $1`,
      [Math.min(Math.max(limit, 1), 1000)],
    ),
  );
  let sent = 0;
  let skipped = 0;
  for (const member of due) {
    const data = await asService((tx) => collectDigest(tx, member.id, member.locale));
    if (data) {
      const site = publicEnv.siteUrl;
      await sendMail({ to: member.email, ...emailTemplates.digest(member.locale, data, site) });
      sent++;
    } else skipped++;
    // Stamp either way, so an empty week isn't re-checked on every run.
    await asService((tx) => tx.query("update public.profiles set digest_sent_at = now() where id = $1", [member.id]));
  }
  return { sent, skipped };
}
