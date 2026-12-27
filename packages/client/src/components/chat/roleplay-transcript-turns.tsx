import { Fragment, cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { RoleplayDialogueAudio } from "./RoleplayDialogueAudio";

type TextWrapper = ReactElement<{ children?: ReactNode }>;
type Run = { content: ReactNode; dialogue: boolean };

// The Markdown renderer wraps ordinary prose and speaker tags in spans/fragments. Keep other structures
// (tables, lists, headings, code, images, and inline widgets) together rather than pulling a quote out of them.
function isTextWrapper(node: ReactNode): node is TextWrapper {
  return isValidElement(node) && (node.type === "span" || node.type === Fragment);
}

function splitRuns(content: ReactNode): Run[] {
  if (Array.isArray(content)) return content.flatMap(splitRuns);
  if (isValidElement(content) && content.type === RoleplayDialogueAudio) {
    return [
      { dialogue: true, content: cloneElement(content as ReactElement<{ layout?: "turn" }>, { layout: "turn" }) },
    ];
  }
  if (isTextWrapper(content)) {
    const runs = groupNarration(splitRuns(content.props.children));
    if (runs.some((run) => run.dialogue)) {
      return runs.map((run) => (run.dialogue ? run : { ...run, content: cloneElement(content, {}, run.content) }));
    }
  }
  return [{ dialogue: false, content }];
}

function groupNarration(runs: readonly Run[]): Run[] {
  const grouped: Run[] = [];
  let narration: ReactNode[] = [];
  const flush = () => {
    if (!narration.length) return;
    grouped.push({ dialogue: false, content: narration });
    narration = [];
  };
  for (const run of runs) {
    if (run.dialogue) {
      flush();
      grouped.push(run);
    } else narration.push(run.content);
  }
  flush();
  return grouped;
}

/** Trim only the outer edge between speakers, without modifying spacing inside a Markdown span. */
function trimEdge(node: ReactNode, end: boolean): ReactNode {
  if (typeof node === "string") return (end ? node.trimEnd() : node.trimStart()) || null;
  if (Array.isArray(node)) {
    const list = [...node];
    while (list.length) {
      const index = end ? list.length - 1 : 0;
      const trimmed = trimEdge(list[index], end);
      if (trimmed == null) list.splice(index, 1);
      else {
        list[index] = trimmed;
        return list;
      }
    }
    return null;
  }
  if (isTextWrapper(node)) {
    const children = trimEdge(node.props.children, end);
    return children == null ? null : cloneElement(node, {}, children);
  }
  return node;
}

export function renderRoleplayTranscriptTurns(prose: ReactNode, narrator: string): ReactNode | null {
  const runs = groupNarration(splitRuns(prose));
  if (!runs.some((run) => run.dialogue)) return null;
  return (
    <div data-roleplay-transcript-turns="" className="space-y-2">
      {runs.map((run, index) => {
        if (run.dialogue) return <Fragment key={index}>{run.content}</Fragment>;
        const body = trimEdge(trimEdge(run.content, false), true);
        if (body == null) return null;
        return (
          <div
            key={index}
            data-roleplay-turn="narration"
            className="rounded-xl border border-[var(--marinara-chat-chrome-panel-border)] bg-[var(--marinara-chat-chrome-panel-bg)] px-3 py-2.5"
          >
            <div className="mb-1 text-[0.6875rem] font-semibold tracking-wide text-[var(--marinara-chat-chrome-panel-muted)]">
              {narrator}
            </div>
            <div>{body}</div>
          </div>
        );
      })}
    </div>
  );
}
