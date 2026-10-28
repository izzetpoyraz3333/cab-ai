import type { Metadata } from "next";
import Link from "next/link";
import { PageIntro, Prose } from "@/components/marketing/page-intro";

export const metadata: Metadata = {
  title: "About",
  description: "Why VYRA AI exists and the principles behind it.",
};

export default function AboutPage() {
  return (
    <>
      <PageIntro
        eyebrow="About"
        title="Creative tools should remember the work."
        description="VYRA AI started from a simple frustration: every AI tool forgets your brand the moment you close the tab."
      />
      <Prose>
        <p>
          Designers, marketers and small business owners now juggle a chatbot for copy, another tool for image prompts,
          a document for brand guidelines and a folder full of screenshots. Context gets lost at every hand-off.
        </p>
        <p>
          VYRA brings those steps into one workspace. You describe your brand once; Campaign Studio, Visual Lab and the
          Assistant use that context; and everything you generate lands in a library you can search, organise and
          reuse.
        </p>
        <h2>Principles</h2>
        <ul>
          <li>
            <strong>Real outcomes.</strong> Every button does something. If a capability is not connected yet — like
            direct image rendering — the app says so instead of pretending.
          </li>
          <li>
            <strong>Your data is yours.</strong> Content is isolated per account at the database level.
          </li>
          <li>
            <strong>Fair usage.</strong> Credits are only charged for successful generations.
          </li>
          <li>
            <strong>Structured, editable output.</strong> Results are organised fields you can edit, not a block of
            chat text.
          </li>
        </ul>
        <h2>Status</h2>
        <p>
          VYRA AI is an independent project in active development. Questions or feedback?{" "}
          <Link href="/contact">Get in touch</Link>.
        </p>
      </Prose>
    </>
  );
}
