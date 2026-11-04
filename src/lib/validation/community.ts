import { z } from "zod";

export const commentSchema = z.object({
  targetType: z.enum(["post", "prompt"]),
  targetId: z.uuid(),
  body: z.string().trim().min(1, "v.commentRequired").max(1000, "v.max:1000"),
});

export const reportSchema = z.object({
  targetType: z.enum(["prompt", "post", "comment", "user"]),
  targetId: z.uuid(),
  reason: z.enum(["spam", "abuse", "sexual", "copyright", "other"]),
  details: z
    .string()
    .trim()
    .max(500, "v.max:500")
    .optional()
    .transform((v) => (v ? v : undefined)),
});

export const publishSchema = z.object({
  assetId: z.uuid(),
  /** Enter the post into an open challenge (checked by the database). */
  challengeId: z
    .union([z.uuid(), z.literal("")])
    .optional()
    .transform((v) => (v ? v : undefined)),
  caption: z
    .string()
    .trim()
    .max(500, "v.max:500")
    .optional()
    .transform((v) => (v ? v : undefined)),
  tags: z
    .string()
    .optional()
    .transform((v) =>
      [...new Set((v ?? "").split(/[,#\s]+/).map((t) => t.trim().toLowerCase()).filter((t) => /^[\p{L}\p{N}_-]{1,30}$/u.test(t)))].slice(0, 8),
    ),
});

export type CommentInput = z.input<typeof commentSchema>;
export type ReportInput = z.input<typeof reportSchema>;
export type PublishInput = z.input<typeof publishSchema>;
