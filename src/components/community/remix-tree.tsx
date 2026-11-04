import Link from "next/link";
import { GitFork, Heart } from "lucide-react";
import { fmt } from "@/i18n";
import { getT } from "@/i18n/server";
import type { RemixNode } from "@/lib/data/community";
import { cn } from "@/lib/utils";

/** Remix lineage of a shared prompt; the current prompt is highlighted. */
export async function RemixTree({ tree, currentId }: { tree: RemixNode; currentId: string }) {
  const { t } = await getT();
  const c = t.community;
  const count = (n: RemixNode): number => 1 + n.children.reduce((s, ch) => s + count(ch), 0);
  return (
    <section aria-labelledby="remix-tree" className="mt-6 rounded-xl border border-border bg-surface p-5">
      <h2 id="remix-tree" className="flex items-center gap-2 text-[15px] font-semibold">
        <GitFork className="size-4 text-accent-text" aria-hidden /> {c.remixTree}
      </h2>
      <p className="mt-1 text-xs text-subtle">{fmt(c.remixTreeHint, { n: count(tree) })}</p>
      <ul className="mt-4" role="tree" aria-labelledby="remix-tree">
        <Node node={tree} currentId={currentId} likesLabel={c.likeCount} currentLabel={c.thisPrompt} />
      </ul>
    </section>
  );
}

function Node({ node, currentId, likesLabel, currentLabel }: { node: RemixNode; currentId: string; likesLabel: string; currentLabel: string }) {
  const current = node.id === currentId;
  return (
    <li role="treeitem" aria-selected={current} aria-expanded={node.children.length > 0 ? true : undefined}>
      <div className={cn("flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm", current ? "bg-accent-soft text-accent-text" : "hover:bg-surface-hover")}>
        {current ? (
          <span className="font-medium">
            {node.title} <span className="text-xs">({currentLabel})</span>
          </span>
        ) : (
          <Link href={`/community/prompts/${node.id}`} className="font-medium hover:text-accent-text">
            {node.title}
          </Link>
        )}
        {node.author && <span className="text-xs text-subtle">@{node.author.username}</span>}
        <span className="ml-auto flex items-center gap-1 text-xs text-subtle" aria-label={fmt(likesLabel, { n: node.likeCount })}>
          <Heart className="size-3" aria-hidden /> {node.likeCount}
        </span>
      </div>
      {node.children.length > 0 && (
        <ul role="group" className="ml-3 border-l border-border pl-3">
          {node.children.map((ch) => (
            <Node key={ch.id} node={ch} currentId={currentId} likesLabel={likesLabel} currentLabel={currentLabel} />
          ))}
        </ul>
      )}
    </li>
  );
}
