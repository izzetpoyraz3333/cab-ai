import { z } from "zod";

export const assistantQuestionSchema = z.object({
  question: z.string().trim().min(3, "v.question").max(1000, "v.questionMax"),
  save: z.boolean().default(false),
});

/** Links are only rendered if they point inside the app. */
const internalLink = z.object({
  key: z.enum(["campaign_studio", "visual_lab", "brand", "prompts", "library", "projects", "draft"]),
  href: z.string().regex(/^\/dashboard(\/[\w\-/]*)?(\?[^\s]*)?$/),
});

/** API response content for an assistant reply. */
export const assistantReplySchema = z.object({
  reply: z.string(),
  tool: z.string(),
  links: z.array(internalLink).max(4).default([]),
});

export type AssistantReply = z.infer<typeof assistantReplySchema>;

/** Stored content of an assistant_note asset. */
export const assistantNoteSchema = z.object({
  question: z.string(),
  reply: z.string(),
  tool: z.string().optional(),
});

export type AssistantNoteContent = z.infer<typeof assistantNoteSchema>;
