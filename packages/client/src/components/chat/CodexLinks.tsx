// Underlines codex entries in the story text and opens them on click. The marks are CSS highlights, drawn over the
// text without touching it, so every chat mode works and message rendering stays as it is.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CodexEntry } from "@marinara-engine/shared";
import { useChatCodex } from "../../hooks/use-codex";
import { createCodexMatcher, type CodexMatcher } from "../../lib/codex-matches";
import { Popover } from "../ui/Popover";

const HIGHLIGHT = "codex";
const TEXT_ROOTS = "[data-message-id] .mari-message-content, .game-narration-prose";
const SKIP = "code, pre, a, button, input, textarea, select, style, script, [contenteditable='true']";
const RESCAN_MS = 250;

interface Link {
  entry: CodexEntry;
  range: Range;
}

function findLinks(root: Element, match: CodexMatcher): Link[] {
  const nodes: { node: Text; start: number }[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let text = "";
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (node.parentElement?.closest(SKIP)) {
      // Keeps the words on both sides apart.
      text += "\n";
      continue;
    }
    nodes.push({ node, start: text.length });
    text += node.data;
  }
  const locate = (offset: number, end: boolean) =>
    nodes.findLast(({ start }) => (end ? start < offset : start <= offset));
  return match(text).flatMap(({ entry, start, end }) => {
    const from = locate(start, false);
    const to = locate(end, true);
    if (!from || !to || start - from.start >= from.node.length) return [];
    const range = document.createRange();
    range.setStart(from.node, start - from.start);
    range.setEnd(to.node, Math.min(end - to.start, to.node.length));
    return [{ entry, range }];
  });
}

export function CodexLinks({ chatId }: { chatId: string | null }) {
  const entries = useChatCodex(chatId);
  const matcher = useMemo(() => (entries?.length ? createCodexMatcher(entries) : null), [entries]);
  const anchorRef = useRef<HTMLSpanElement | null>(null);
  const [opened, setOpened] = useState<{ entry: CodexEntry; rect: DOMRect } | null>(null);
  const close = useCallback(() => setOpened(null), []);

  useEffect(() => close, [chatId, close]);

  useEffect(() => {
    if (!matcher || typeof Highlight === "undefined" || !CSS.highlights) return;
    let links = new Map<Element, { text: string; found: Link[] }>();
    let timer: number | undefined;

    const scan = () => {
      timer = undefined;
      const next: typeof links = new Map();
      const ranges: Range[] = [];
      for (const root of document.querySelectorAll(TEXT_ROOTS)) {
        if (root.parentElement?.closest(TEXT_ROOTS)) continue;
        const text = root.textContent ?? "";
        const known = links.get(root);
        const usable =
          known?.text === text &&
          known.found.every(({ range }) => root.contains(range.startContainer) && !range.collapsed);
        const found = usable ? known.found : findLinks(root, matcher);
        next.set(root, { text, found });
        for (const { range } of found) ranges.push(range);
      }
      links = next;
      CSS.highlights.set(HIGHLIGHT, new Highlight(...ranges));
    };
    const schedule = () => {
      timer ??= window.setTimeout(scan, RESCAN_MS);
    };
    const linkAt = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      const root = target?.closest(TEXT_ROOTS);
      if (!root || target?.closest(SKIP)) return null;
      for (const [element, { found }] of links) {
        if (!element.contains(root)) continue;
        for (const { entry, range } of found) {
          for (const rect of range.getClientRects()) {
            const inside =
              event.clientX >= rect.left &&
              event.clientX <= rect.right &&
              event.clientY >= rect.top &&
              event.clientY <= rect.bottom;
            if (inside) return { entry, rect, root };
          }
        }
      }
      return null;
    };
    let hovered: Element | null = null;
    const hover = (event: MouseEvent) => {
      const root = linkAt(event)?.root ?? null;
      if (root === hovered) return;
      hovered?.removeAttribute("data-codex-hover");
      root?.setAttribute("data-codex-hover", "");
      hovered = root;
    };
    // Before the page's own handlers: in a Game, a click on the text would turn the page.
    const click = (event: MouseEvent) => {
      if (event.button !== 0 || window.getSelection()?.isCollapsed === false) return;
      const link = linkAt(event);
      if (!link) return;
      event.preventDefault();
      event.stopPropagation();
      setOpened({ entry: link.entry, rect: link.rect });
    };

    scan();
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    window.addEventListener("click", click, true);
    window.addEventListener("mousemove", hover, { passive: true });
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
      window.removeEventListener("click", click, true);
      window.removeEventListener("mousemove", hover);
      hovered?.removeAttribute("data-codex-hover");
      CSS.highlights.delete(HIGHLIGHT);
    };
  }, [matcher]);

  return (
    <>
      <span
        ref={anchorRef}
        aria-hidden
        className="pointer-events-none fixed"
        style={
          opened
            ? { left: opened.rect.left, top: opened.rect.top, width: opened.rect.width, height: opened.rect.height }
            : { left: 0, top: 0 }
        }
      />
      <Popover
        key={opened ? `${opened.entry.id}:${opened.rect.left}:${opened.rect.top}` : "closed"}
        open={!!opened}
        onClose={close}
        anchorRef={anchorRef}
        role="dialog"
        aria-label={opened?.entry.name}
        className="w-80 max-w-[calc(100vw-1.5rem)]"
        scrollClassName="max-h-80 overflow-y-auto p-4"
        panelAttributes={{ "data-testid": "codex-card" }}
      >
        {opened && (
          <>
            {opened.entry.image && (
              <img src={opened.entry.image} alt="" className="mb-3 max-h-40 w-full rounded-lg object-cover" />
            )}
            <h3 className="text-sm font-semibold text-[var(--foreground)]">{opened.entry.name}</h3>
            <p className="mt-1.5 whitespace-pre-wrap break-words text-[0.8125rem] leading-relaxed text-[var(--muted-foreground)]">
              {opened.entry.text}
            </p>
          </>
        )}
      </Popover>
    </>
  );
}
