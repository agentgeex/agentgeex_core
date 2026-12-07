/**
 * MarkdownView — read-only Markdown rendering (follows the site theme).
 *
 * Same source as MarkdownEditor (@uiw/react-markdown-preview), reusing the same styles,
 * for "display only, no editing" cases (e.g. the body in the skill-library detail dialog).
 */
import * as React from "react";
import { useTranslation } from "react-i18next";
import MarkdownPreview from "@uiw/react-markdown-preview";
import { cn } from "@/lib/utils";

export function MarkdownView({
  source,
  compact = false,
  bare = false,
  className,
}: {
  source: string;
  /** Compact mode: narrow contexts like dialogs; title/font size tightened (see index.css [data-md-compact]) */
  compact?: boolean;
  /**
   * Bare mode: no outer frame / background / large padding — for embedding inside list rows
   * (e.g. the history in the send dialog, where each row is already narrow and another frame would be a "box in a box").
   * [2026-11-14 11:15 Feng] History replies need formatting, but rows are tight, hence this switch.
   */
  bare?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const [dark, setDark] = React.useState(() =>
    typeof document !== "undefined" ? document.documentElement.classList.contains("dark") : true
  );

  // Follows the site theme
  React.useEffect(() => {
    const el = document.documentElement;
    const observer = new MutationObserver(() => setDark(el.classList.contains("dark")));
    observer.observe(el, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  /* [2026-12-07 Feng bug: "the copy button in the history does nothing"]
   *
   *  Measured root cause, not guessed:
   *    @uiw/react-markdown-preview renders each code block with a `.copied` div and binds a delegated click
   *    handler that calls @uiw/copy-to-clipboard → `document.execCommand('copy')` on a temporary textarea.
   *    With a Radix Dialog open (it sets `body{overflow:hidden}` as its scroll lock), execCommand **returns
   *    true while the clipboard stays empty**:
   *        normal page   → execCommand true, clipboard = text
   *        dialog open   → execCommand true, clipboard = unchanged  ← silent lie
   *    `navigator.clipboard.writeText` works in both. So "returns true" was never proof; the content is.
   *
   *  Fix: intercept the click before the library sees it (capture phase on our own root), copy with the modern
   *  API, and keep execCommand only as a legacy fallback. `stopPropagation` additionally prevents the click
   *  from bubbling to a wrapping "open the envelope" row — copying code should never open a dialog.
   */
  const onCopyCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    const hit = (e.target as HTMLElement | null)?.closest?.(".copied") as HTMLElement | null;
    if (!hit) return;
    e.preventDefault();
    e.stopPropagation();
    const code = hit.dataset.code || "";
    if (!code) return;
    /* Same visual contract as the library: the copy glyph flips to a check for a moment. */
    const flash = () => {
      hit.classList.add("active");
      window.setTimeout(() => hit.classList.remove("active"), 1500);
    };
    const legacy = () => {
      const ta = document.createElement("textarea");
      ta.value = code;
      ta.setAttribute("readonly", "");
      /* Outside the viewport but NOT `display:none` — a hidden element cannot be selected/copied. */
      ta.style.cssText = "position:fixed;top:-9999px;left:-9999px;opacity:0";
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch { ok = false; }
      ta.remove();
      return ok;
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(code).then(flash).catch(() => { if (legacy()) flash(); });
    } else if (legacy()) {
      flash();
    }
  };

  return (
    <div
      className={cn(
        "agentgeex-md overflow-hidden",
        bare ? "bg-transparent" : "rounded-lg border bg-background/60",
        className,
      )}
      data-color-mode={dark ? "dark" : "light"}
      onClickCapture={onCopyCapture}
      {...(compact ? { "data-md-compact": "" } : {})}
    >
      <MarkdownPreview
        source={source || t("miscShell.markdownView.empty")}
        style={{ background: "transparent", padding: bare ? "0" : "12px 14px" }}
        wrapperElement={{ "data-color-mode": dark ? "dark" : "light" }}
      />
    </div>
  );
}
