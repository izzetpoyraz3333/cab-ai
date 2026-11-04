import { NextResponse } from "next/server";
import { asService, one } from "@/lib/db";
import { authorizeUpload, readImage, uploadOk } from "@/lib/storage/upload-route";
import { deleteUpload, saveUpload } from "@/lib/storage/uploads";

/** Upload or replace the signed-in user's profile photo. */
export async function POST(request: Request) {
  const user = await authorizeUpload(request);
  if (user instanceof NextResponse) return user;
  const image = await readImage(request, user, "avatars");
  if (image instanceof NextResponse) return image;

  const name = await saveUpload("avatars", image);
  const previous = await asService(async (tx) => {
    const old = await one<{ avatar_file: string | null }>(tx, "select avatar_file from public.profiles where id = $1 for update", [user.id]);
    await tx.query("update public.profiles set avatar_file = $1 where id = $2", [name, user.id]);
    return old?.avatar_file ?? null;
  });
  await deleteUpload("avatars", previous);
  return uploadOk({ url: `/media/avatars/${name}` });
}

/** Remove the profile photo (falls back to the Google picture, if any, or initials). */
export async function DELETE(request: Request) {
  const user = await authorizeUpload(request);
  if (user instanceof NextResponse) return user;
  const previous = await asService(async (tx) => {
    const old = await one<{ avatar_file: string | null }>(tx, "select avatar_file from public.profiles where id = $1 for update", [user.id]);
    await tx.query("update public.profiles set avatar_file = null where id = $1", [user.id]);
    return old?.avatar_file ?? null;
  });
  await deleteUpload("avatars", previous);
  return uploadOk({});
}
