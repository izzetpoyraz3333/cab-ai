import { describe, expect, it } from "vitest";
import { badgesFor } from "@/lib/community/badges";

const none = { prompts: 0, posts: 0, likes: 0, remixes: 0, followers: 0, wins: 0 };

describe("profile badges", () => {
  it("a brand-new profile has none", () => expect(badgesFor(none)).toEqual([]));
  it("winning a challenge earns the winner badge", () => expect(badgesFor({ ...none, wins: 1 })).toEqual(["challengeWinner"]));

  it("earns badges at their thresholds (inclusive)", () => {
    expect(badgesFor({ ...none, posts: 1 })).toEqual(["firstShare"]);
    expect(badgesFor({ ...none, prompts: 5 })).toEqual(["firstShare", "curator"]);
    expect(badgesFor({ ...none, prompts: 4 })).not.toContain("curator");
    expect(badgesFor({ ...none, remixes: 5 })).toContain("remixed");
    expect(badgesFor({ ...none, followers: 10 })).toContain("popular");
  });

  it("shows only the highest like and follower tier", () => {
    expect(badgesFor({ ...none, likes: 10 })).toEqual(["liked10"]);
    expect(badgesFor({ ...none, likes: 99 })).toEqual(["liked10"]);
    expect(badgesFor({ ...none, likes: 100 })).toEqual(["liked100"]);
    expect(badgesFor({ ...none, likes: 5000 })).toEqual(["liked1000"]);
    expect(badgesFor({ ...none, followers: 250 })).toEqual(["influencer"]);
  });
});
