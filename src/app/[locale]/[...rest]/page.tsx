import { notFound } from "next/navigation";

/** Every page URL is rewritten under /[locale]; anything unmatched lands here and renders the localized 404. */
export default function CatchAll() {
  notFound();
}
