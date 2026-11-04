import { connection } from "next/server";
import { handleRoute, jsonOk } from "@/lib/http";
import { countUnreadNotifications } from "@/lib/data/community";

/** Unread notification count for the live badge (0 when signed out). Polled by the app shell. */
export const GET = handleRoute(async () => {
  await connection();
  return jsonOk({ count: await countUnreadNotifications() });
});
