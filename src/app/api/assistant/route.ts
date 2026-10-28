import { runAssistant } from "@/lib/ai/assistant";
import { GenerationError } from "@/lib/ai/errors";
import { getActionLocale } from "@/i18n/server";
import { contextOf, getSessionUser } from "@/lib/auth/session";
import { handleRoute, jsonOk, readJson, validationError } from "@/lib/http";
import { parseIdempotencyKey, runGeneration } from "@/lib/usage/generation";
import { assistantQuestionSchema } from "@/lib/validation/assistant";
import { truncate } from "@/lib/utils";

export const POST = handleRoute(async (request) => {
  const user = await getSessionUser();
  if (!user) throw new GenerationError("unauthorized");
  // The service-role accounting path bypasses RLS, so enforce the MFA requirement here too.
  if (user.mfaPending) throw new GenerationError("mfa_required");

  const parsed = assistantQuestionSchema.safeParse(await readJson(request, 8_000));
  if (!parsed.success) throw validationError(parsed.error);
  const { question } = parsed.data;
  const replyLanguage = (await getActionLocale()) === "tr" ? "Turkish" : "English";

  const outcome = await runGeneration({
    userId: user.id,
    feature: "assistant",
    idempotencyKey: parseIdempotencyKey(request.headers.get("idempotency-key")),
    inputMetadata: { question_length: question.length },
    generate: (provider) => runAssistant(provider, question, { ctx: contextOf(user), signal: request.signal, replyLanguage }),
    // Replies are saved as assistant notes, which doubles as the conversation history.
    toAsset: (answer) => ({
      assetType: "assistant_note",
      title: truncate(question, 100),
      content: { question, reply: answer.reply, tool: answer.tool, links: answer.links },
      searchText: `${question}\n${answer.reply}`,
      metadata: { tool: answer.tool },
    }),
  });

  const content = outcome.kind === "replayed" ? outcome.content : outcome.data;
  return jsonOk({ assetId: outcome.assetId, content, units: outcome.units, replayed: outcome.kind === "replayed" });
});
