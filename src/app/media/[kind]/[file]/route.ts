import { contextOf, getSessionUser } from "@/lib/auth/session";
import { asUser, one } from "@/lib/db";
import { readUpload } from "@/lib/storage/uploads";

/*
 * Serves uploaded images. Profile photos are public (they appear on community pages).
 * Brand logos are private: only the brand's owner can load them, checked under RLS.
 * Responses can't be interpreted as anything but an image.
 */

const HEADERS = {
  "Content-Type": "image/webp",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; sandbox",
  "Cross-Origin-Resource-Policy": "same-origin",
};

const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

export async function GET(_request: Request, ctx: RouteContext<"/media/[kind]/[file]">) {
  const { kind, file } = await ctx.params;
  if (kind === "avatars") {
    const data = await readUpload("avatars", file);
    if (!data) return notFound();
    // Names are random and never reused, so the content behind a URL never changes.
    return new Response(new Uint8Array(data), { headers: { ...HEADERS, "Cache-Control": "public, max-age=31536000, immutable" } });
  }
  if (kind === "logos") {
    const user = await getSessionUser();
    if (!user || user.mfaPending) return notFound();
    const owned = await asUser(contextOf(user), (tx) => one(tx, "select 1 from public.brands where logo_file = $1 and user_id = $2", [file, user.id]));
    if (!owned) return notFound();
    const data = await readUpload("logos", file);
    if (!data) return notFound();
    return new Response(new Uint8Array(data), { headers: { ...HEADERS, "Cache-Control": "private, max-age=3600" } });
  }
  return notFound();
}
