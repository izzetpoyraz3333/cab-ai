/*
 * Profile badges, computed from public activity (nothing stored, nothing to game separately).
 * Thresholds are inclusive; each badge has an id that maps to a translated label.
 */

export type BadgeId = "firstShare" | "curator" | "liked10" | "liked100" | "liked1000" | "remixed" | "popular" | "influencer" | "challengeWinner";

export type ProfileStats = { prompts: number; posts: number; likes: number; remixes: number; followers: number; wins: number };

const RULES: { id: BadgeId; earned: (s: ProfileStats) => boolean }[] = [
  { id: "firstShare", earned: (s) => s.prompts + s.posts >= 1 },
  { id: "curator", earned: (s) => s.prompts >= 5 },
  { id: "liked10", earned: (s) => s.likes >= 10 && s.likes < 100 },
  { id: "liked100", earned: (s) => s.likes >= 100 && s.likes < 1000 },
  { id: "liked1000", earned: (s) => s.likes >= 1000 },
  { id: "remixed", earned: (s) => s.remixes >= 5 },
  { id: "popular", earned: (s) => s.followers >= 10 && s.followers < 100 },
  { id: "influencer", earned: (s) => s.followers >= 100 },
  { id: "challengeWinner", earned: (s) => s.wins >= 1 },
];

export function badgesFor(stats: ProfileStats): BadgeId[] {
  return RULES.filter((r) => r.earned(stats)).map((r) => r.id);
}
