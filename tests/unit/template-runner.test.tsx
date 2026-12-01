// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TemplateRunner } from "@/components/prompts/template-runner";
import { I18nProvider } from "@/i18n/client";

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
    render(
      <I18nProvider locale="en">
        <TemplateRunner template={template} />
      </I18nProvider>,
    );

    await user.click(screen.getByRole("button", { name: /use/i }));
    const dialog = await screen.findByRole("dialog", { name: "Search ads" });
    expect(dialog).toHaveTextContent("2 variable(s) still empty");

    const send = screen.getByRole("link", { name: /send to assistant/i });
    expect(send).toHaveAttribute("aria-disabled", "true");

    await user.type(screen.getByLabelText("Product"), "Cab Ai");
    await user.type(screen.getByLabelText("Keyword"), "ai copy");

    expect(dialog).toHaveTextContent("Ads for Cab Ai targeting ai copy.");
    expect(send).toHaveAttribute("aria-disabled", "false");
    expect(send.getAttribute("href")).toBe(`/dashboard/assistant?q=${encodeURIComponent("Ads for Cab Ai targeting ai copy.")}`);
  });
});

describe("TemplateRunner in Turkish", () => {
  it("renders Turkish labels", async () => {
    const user = userEvent.setup();
    render(
      <I18nProvider locale="tr">
        <TemplateRunner template={template} />
      </I18nProvider>,
    );
    await user.click(screen.getByRole("button", { name: /kullan/i }));
    expect(await screen.findByText("2 değişken hâlâ boş")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /asistana gönder/i })).toBeInTheDocument();
  });
});
