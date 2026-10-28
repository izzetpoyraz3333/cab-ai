import type { Metadata } from "next";
import { PageIntro, Prose } from "@/components/marketing/page-intro";
import { siteConfig } from "@/config/site";

export const metadata: Metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <>
      <PageIntro eyebrow="Legal" title="Privacy policy" description="Last updated 28 October 2026. Draft — review with a legal professional before launch." />
      <Prose>
        <h2>What we collect</h2>
        <ul>
          <li>Account data: your email address and, optionally, a display name.</li>
          <li>Content you create: brand profiles, projects, campaign briefs and generated results.</li>
          <li>Usage records: which AI feature was used, when, the credits consumed and whether it succeeded.</li>
        </ul>
        <h2>How we use it</h2>
        <p>
          To provide the service, enforce plan limits and keep the platform secure. We do not sell personal data. We do
          not store payment card details.
        </p>
        <h2>AI processing</h2>
        <p>
          When you generate content, the relevant brief and brand context are sent to our AI provider (currently Google
          Gemini) to produce the result. Generation logs store metadata such as the feature, model and outcome — not
          your full prompt.
        </p>
        <h2>Storage and security</h2>
        <p>
          Data is stored in a managed PostgreSQL database (Supabase). Row-level security ensures only your account can
          read your content. Authentication is handled by Supabase Auth; we never see or store your password.
        </p>
        <h2>Your rights</h2>
        <p>
          You can edit or delete your content at any time from the app. To delete your account entirely, contact{" "}
          <a href={`mailto:${siteConfig.contactEmail}`}>{siteConfig.contactEmail}</a>.
        </p>
      </Prose>
    </>
  );
}
