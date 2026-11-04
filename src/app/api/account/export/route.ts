import { NextResponse } from "next/server";
import { contextOf, getSessionUser } from "@/lib/auth/session";
import { asService, asUser, many, one } from "@/lib/db";
import { hitRateLimit } from "@/lib/security/rate-limit";

/*
 * "Download my data" (KVKK art. 11 / GDPR art. 15 & 20). Everything is read as the user under
 * RLS, except account metadata from the private auth schema. Secrets are never selected:
 * no password hash, 2FA secret, recovery codes, session tokens or one-time tokens.
 */

const json = (body: unknown, status: number) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function GET() {
  const user = await getSessionUser();
  if (!user || user.mfaPending) return json({ ok: false, error: "unauthorized" }, 401);
  if (!(await hitRateLimit("exportPerUser", user.id))) return json({ ok: false, error: "rate_limited" }, 429);

  const account = await asService(async (tx) => ({
    user: await one(
      tx,
      `select u.email, u.email_verified_at, u.created_at, u.last_sign_in_at, (u.password_hash is not null) as has_password,
              exists (select 1 from auth.mfa_factors f where f.user_id = u.id and f.status = 'verified') as two_factor_enabled
         from auth.users u where u.id = $1`,
      [user.id],
    ),
    signInMethods: await many(tx, "select provider, email, created_at from auth.identities where user_id = $1", [user.id]),
    sessions: await many(
      tx,
      "select created_at, last_seen_at, expires_at, ip, user_agent, aal from auth.sessions where user_id = $1 order by last_seen_at desc",
      [user.id],
    ),
  }));

  const data = await asUser(contextOf(user), async (tx) => {
    const own = (sql: string) => many(tx, sql, [user.id]);
    return {
      profile: await one(tx, "select username, display_name, bio, avatar_url, locale, plan_id, created_at, updated_at from public.profiles where id = $1", [user.id]),
      brands: await own("select * from public.brands where user_id = $1 order by created_at"),
      projects: await own("select * from public.projects where user_id = $1 order by created_at"),
      campaigns: await own("select * from public.campaigns where user_id = $1 order by created_at"),
      library: await own(
        "select id, asset_type, title, content, metadata, project_id, brand_id, campaign_id, is_favorite, provider, model, created_at, updated_at from public.generated_assets where user_id = $1 order by created_at",
      ),
      promptTemplates: await own("select * from public.prompt_templates where user_id = $1 order by created_at"),
      community: {
        posts: await own("select id, kind, title, caption, tags, content, like_count, comment_count, hidden_at, created_at from public.community_posts where user_id = $1 order by created_at"),
        comments: await own("select id, target_type, target_id, body, created_at from public.comments where user_id = $1 order by created_at"),
        promptLikes: await own("select template_id, created_at from public.prompt_likes where user_id = $1"),
        postLikes: await own("select post_id, created_at from public.post_likes where user_id = $1"),
        following: await own("select c.username, f.created_at from public.follows f join public.profile_cards c on c.id = f.followee_id where f.follower_id = $1"),
        followers: await own("select c.username, f.created_at from public.follows f join public.profile_cards c on c.id = f.follower_id where f.followee_id = $1"),
      },
      notifications: await own("select type, target_type, target_id, read_at, created_at from public.notifications where user_id = $1 order by created_at"),
      generationHistory: await own(
        "select feature, status, usage_units, provider, model, error_code, input_metadata, created_at, completed_at from public.generation_jobs where user_id = $1 order by created_at",
      ),
      creditLedger: await own("select event_type, units, period, metadata, created_at from public.usage_ledger where user_id = $1 order by created_at"),
    };
  });

  const body = JSON.stringify({ exportedAt: new Date().toISOString(), format: "vyra-ai-export/1", account, ...data }, null, 2);
  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="vyra-ai-data-${date}.json"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
