"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Bot, Coins, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Textarea } from "@/components/ui/form-controls";
import { Card } from "@/components/ui/surfaces";
import { CancelledNotice, GenerationErrorPanel, GenerationProgress } from "@/components/dashboard/generation-status";
import { useGeneration } from "@/hooks/use-generation";
import { assistantReplySchema, type AssistantReply } from "@/lib/validation/assistant";

const parseReply = (content: unknown): AssistantReply | null => {
  const parsed = assistantReplySchema.safeParse(content);
  return parsed.success ? parsed.data : null;
};

const starters = [
  "Which tool should I use to plan a product launch on Instagram?",
  "Help me draft a campaign brief for a summer sale at my coffee shop.",
  "What have I created recently?",
  "Find my campaigns about e-bikes.",
];

export function AssistantPanel({ cost, configured, initialQuestion = "" }: { cost: number | null; configured: boolean; initialQuestion?: string }) {
  const router = useRouter();
  const [question, setQuestion] = useState(initialQuestion);
  const [asked, setAsked] = useState("");
  const { state, generate, retry, cancel } = useGeneration<{ question: string }, AssistantReply>("/api/assistant", parseReply);
  const pending = state.status === "pending";

  async function ask(q: string) {
    const trimmed = q.trim();
    if (trimmed.length < 3 || pending) return;
    setAsked(trimmed);
    // The question stays in the box so it survives a failed attempt.
    await generate({ question: trimmed });
    // Refresh the server-rendered history list below.
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <Card className="p-4 sm:p-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void ask(question);
          }}
        >
          <label htmlFor="assistant-question" className="sr-only">
            Ask the assistant
          </label>
          <Textarea
            id="assistant-question"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void ask(question);
              }
            }}
            placeholder="Ask which tool to use, get a campaign brief drafted, or find something you saved…"
            rows={3}
            maxLength={1000}
            disabled={pending}
            className="border-0 bg-transparent px-1 focus-visible:ring-0"
          />
          <div className="mt-2 flex items-center justify-between gap-3 border-t border-border pt-3">
            <p className="flex items-center gap-1.5 text-xs text-subtle">
              <Coins className="size-3.5" aria-hidden /> {cost ?? "–"} credit per answer · Enter to send, Shift+Enter for a new line
            </p>
            <Button type="submit" size="sm" loading={pending} disabled={!configured || question.trim().length < 3}>
              <Send /> Ask
            </Button>
          </div>
        </form>
      </Card>

      {state.status === "idle" && (
        <div className="grid gap-2 sm:grid-cols-2">
          {starters.map((s) => (
            <button
              key={s}
              type="button"
              disabled={!configured}
              onClick={() => setQuestion(s)}
              className="rounded-lg border border-border px-4 py-3 text-left text-sm text-muted transition-colors hover:border-border-strong hover:bg-surface hover:text-text disabled:opacity-50"
            >
              {s}
            </button>
          ))}
        </div>
      )}
      {!configured && <p className="text-sm text-warning">AI generation isn&apos;t configured on this server yet.</p>}
      {state.status === "pending" && <GenerationProgress startedAt={state.startedAt} onCancel={cancel} label="Thinking" />}
      {state.status === "cancelled" && <CancelledNotice />}
      {state.status === "error" && <GenerationErrorPanel error={state.error} onRetry={retry} />}
      {state.status === "success" && (
        <Card className="animate-fade-in p-5" aria-live="polite">
          <p className="text-xs text-subtle">You asked: {asked}</p>
          <div className="mt-3 flex gap-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent-text">
              <Bot className="size-4" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm leading-relaxed whitespace-pre-line">{state.result.content.reply}</p>
              {state.result.content.links.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {state.result.content.links.map((l) => (
                    <Button key={l.href} asChild size="sm" variant="secondary">
                      <Link href={l.href}>
                        {l.label} <ArrowRight />
                      </Link>
                    </Button>
                  ))}
                </div>
              )}
            </div>
            <CopyButton value={state.result.content.reply} label="Copy reply" />
          </div>
        </Card>
      )}
    </div>
  );
}
