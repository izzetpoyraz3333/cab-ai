import { NextResponse } from "next/server";
import { z } from "zod";
import { contextOf, type SessionUser } from "@/lib/auth/session";
import { asService, asUser, one } from "@/lib/db";
import { authorizeUpload, readImage, uploadError, uploadOk } from "@/lib/storage/upload-route";
import { deleteUpload, saveUpload } from "@/lib/storage/uploads";

/** Upload, replace or remove a brand's logo. Ownership is checked under RLS. */

const brandId = z.uuid();

async function ownedBrand(request: Request, user: SessionUser) {
  const id = new URL(request.url).searchParams.get("brand");
  if (!brandId.safeParse(id).success) return null;
  return asUser(contextOf(user), (tx) => one<{ id: string }>(tx, "select id from public.brands where id = $1 and user_id = $2", [id, user.id]));
}

async function swapLogo(user: SessionUser, id: string, name: string | null) {
  return asService(async (tx) => {
    const old = await one<{ logo_file: string | null }>(tx, "select logo_file from public.brands where id = $1 and user_id = $2 for update", [id, user.id]);
    await tx.query("update public.brands set logo_file = $1 where id = $2 and user_id = $3", [name, id, user.id]);
    return old?.logo_file ?? null;
  });
}

export async function POST(request: Request) {
  const user = await authorizeUpload(request);
  if (user instanceof NextResponse) return user;
  const brand = await ownedBrand(request, user);
  if (!brand) return uploadError("not_found", 404);
  const image = await readImage(request, user, "logos");
  if (image instanceof NextResponse) return image;
  const name = await saveUpload("logos", image);
  await deleteUpload("logos", await swapLogo(user, brand.id, name));
  return uploadOk({ url: `/media/logos/${name}` });
}

export async function DELETE(request: Request) {
  const user = await authorizeUpload(request);
  if (user instanceof NextResponse) return user;
  const brand = await ownedBrand(request, user);
  if (!brand) return uploadError("not_found", 404);
  await deleteUpload("logos", await swapLogo(user, brand.id, null));
  return uploadOk({});
}
