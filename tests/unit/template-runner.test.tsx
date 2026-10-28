// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TemplateRunner } from "@/components/prompts/template-runner";

const template = {
  id: "t1",
  title: "Search ads",
  description: "Ad variations",
  template: "Ads for {{product}} targeting {{keyword}}.",
  variables: ["product", "keyword"],
  category: "advertising",
};

describe("TemplateRunner", () => {
  it("previews the filled prompt and only enables sending once every variable is set", async () => {
    const user = userEvent.setup();
    render(<TemplateRunner template={template} />);

    await user.click(screen.getByRole("button", { name: /use/i }));
    const dialog = await screen.findByRole("dialog", { name: "Search ads" });
    expect(dialog).toHaveTextContent("2 variable(s) still empty");

    const send = screen.getByRole("link", { name: /send to assistant/i });
    expect(send).toHaveAttribute("aria-disabled", "true");

    await user.type(screen.getByLabelText("Product"), "VYRA");
    await user.type(screen.getByLabelText("Keyword"), "ai copy");

    expect(dialog).toHaveTextContent("Ads for VYRA targeting ai copy.");
    expect(send).toHaveAttribute("aria-disabled", "false");
    expect(send.getAttribute("href")).toBe(`/dashboard/assistant?q=${encodeURIComponent("Ads for VYRA targeting ai copy.")}`);
  });
});
