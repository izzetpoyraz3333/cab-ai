import {
  Bot,
  FolderKanban,
  Palette,
  ScrollText,
  Sparkles,
  Wand2,
  type LucideIcon,
} from "lucide-react";

/** Marketing copy lives here so it can be translated without touching components. */

export type Capability = {
  id: string;
  icon: LucideIcon;
  name: string;
  headline: string;
  body: string;
  points: string[];
};

export const capabilities: Capability[] = [
  {
    id: "campaign-studio",
    icon: Sparkles,
    name: "AI Campaign Studio",
    headline: "From a one-line brief to a complete campaign.",
    body: "Describe the goal, the audience and the platform. VYRA returns a campaign concept with headlines, primary text variations, calls to action and platform-specific adaptations, as structured content you can edit, not a wall of chat text.",
    points: ["Seven campaign objectives", "Platform-aware copy", "Edit, regenerate and save"],
  },
  {
    id: "visual-lab",
    icon: Wand2,
    name: "AI Visual Lab",
    headline: "Art-direct images before you render them.",
    body: "Turn a rough idea into a production-ready image prompt with style, composition, lighting, mood and aspect ratio dialled in. Use the prompt in the image tool you already rely on.",
    points: ["Composition and lighting controls", "Negative prompt guidance", "Prompt history"],
  },
  {
    id: "brand-intelligence",
    icon: Palette,
    name: "Brand Intelligence",
    headline: "Teach VYRA your brand once.",
    body: "Store tone of voice, audience, colours, preferred and forbidden phrases. Every generation can use that profile, so results sound like you from the first draft.",
    points: ["Multiple brand profiles", "Forbidden-phrase guardrails", "Reusable across tools"],
  },
  {
    id: "prompt-library",
    icon: ScrollText,
    name: "Prompt Library",
    headline: "Reusable prompts with safe variables.",
    body: "Start from curated templates or save your own. Fill in variables, preview the final prompt and send it to the right tool.",
    points: ["Curated starter templates", "Private templates", "Live variable preview"],
  },
  {
    id: "workspace",
    icon: FolderKanban,
    name: "Creative Workspace",
    headline: "Every output, organised.",
    body: "Generations are saved automatically to your library. Group them into projects, favourite the best ideas and find anything again with search and filters.",
    points: ["Projects and archive", "Favorites and history", "Copy or export as text/JSON"],
  },
  {
    id: "assistant",
    icon: Bot,
    name: "VYRA Assistant",
    headline: "Not sure where to start? Ask.",
    body: "The assistant recommends the right tool, drafts campaign briefs and summarises your saved work. It can only read your own content and never takes action without you.",
    points: ["Tool recommendations", "Brief drafting", "Read-only by design"],
  },
];

export const steps = [
  {
    title: "Define your brand and goal",
    body: "Create a brand profile and describe what this piece of content needs to achieve.",
  },
  {
    title: "Generate with AI",
    body: "Campaign Studio and Visual Lab produce structured, on-brand drafts in seconds.",
  },
  {
    title: "Save, refine and reuse",
    body: "Edit results, file them into projects and build a library you can return to.",
  },
];

export const useCases = [
  {
    who: "Freelance designers",
    what: "Draft campaign copy and art direction for client pitches without leaving your design workflow.",
  },
  {
    who: "Social media managers",
    what: "Produce platform-specific variations for a week of posts from one brief.",
  },
  {
    who: "Small businesses",
    what: "Launch a product or promote an event with professional copy, even without a marketing team.",
  },
  {
    who: "Agencies",
    what: "Keep separate brand profiles per client so every output respects their voice.",
  },
];

export const comparison = {
  columns: ["VYRA AI", "Generic chatbot", "Separate point tools"],
  rows: [
    { label: "Remembers your brand voice", values: [true, false, "partial"] },
    { label: "Structured, editable campaign output", values: [true, false, true] },
    { label: "Results saved and organised by project", values: [true, false, false] },
    { label: "Image prompt art-direction controls", values: [true, false, true] },
    { label: "One place for copy and visuals", values: [true, "partial", false] },
  ] as { label: string; values: (boolean | "partial")[] }[],
};

export const faqs = [
  {
    q: "Which AI model does VYRA use?",
    a: "Text generation runs on Google Gemini through a provider layer, so additional providers can be added later. The model in use is shown in your generation history.",
  },
  {
    q: "Does the Visual Lab generate images?",
    a: "Today the Visual Lab builds optimised image prompts that you can use in any image generator. Direct image rendering will be added once an image provider is connected, and we will say so clearly in the app.",
  },
  {
    q: "What is a credit?",
    a: "Each AI generation costs a small number of credits, shown before you generate. Credits are only consumed when a generation succeeds, and your balance resets every calendar month.",
  },
  {
    q: "Is my content private?",
    a: "Yes. Brand profiles, projects and generated content are only visible to your account, enforced by database row-level security, not just by the interface.",
  },
  {
    q: "Can I pay for Pro today?",
    a: "Not yet. Paid plans are being prepared; the pricing page shows what they will include. The Free plan is fully usable in the meantime.",
  },
];
