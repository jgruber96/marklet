import { useEffect, useMemo, useRef, type KeyboardEvent, type MouseEvent } from "react";
import { followLink } from "../lib/links";
import { renderFragment } from "../lib/preview/render";

/** What a prompt shows. With `busy`, it has no buttons and cannot be dismissed (work is under way). */
export interface PromptSpec {
  title: string;
  /** Plain text under the title. */
  text?: string;
  /** Markdown shown in a scrolling box, e.g. release notes. */
  notes?: string;
  /** Plain text under the notes. */
  footnote?: string;
  /** The main button; "OK" when left out. */
  ok?: string;
  /** A second button that answers no. Without it the prompt is a plain message. */
  cancel?: string;
  busy?: boolean;
}

interface PromptDialogProps {
  spec: PromptSpec;
  /** True for the main button; false for the second button, Esc or a click outside. */
  onAnswer(ok: boolean): void;
}

/** A question or a message in the app's own look, in place of a system message box. */
export function PromptDialog({ spec, onAnswer }: PromptDialogProps) {
  const dialog = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLButtonElement>(null);
  const notesHtml = useMemo(() => (spec.notes ? renderFragment(spec.notes, null) : ""), [spec.notes]);

  useEffect(() => {
    (main.current ?? dialog.current)?.focus();
  }, [spec.busy]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      if (!spec.busy) onAnswer(false);
      return;
    }
    if (e.key !== "Tab") return;
    // Keep Tab inside the dialog.
    const stops = [...(dialog.current?.querySelectorAll<HTMLElement>("button, a[href]") ?? [])];
    const first = stops[0];
    const last = stops[stops.length - 1];
    if (!first) e.preventDefault();
    else if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  // A link in the notes opens in the browser, never inside the app's own window.
  const onNotesClick = (e: MouseEvent) => {
    const link = (e.target as HTMLElement).closest("a");
    if (!link) return;
    e.preventDefault();
    const href = link.getAttribute("href");
    if (href) followLink(href, null, () => {});
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !spec.busy && onAnswer(false)}>
      <div
        ref={dialog}
        className="modal prompt"
        role={spec.cancel ? "alertdialog" : "dialog"}
        aria-modal="true"
        aria-labelledby="prompt-title"
        aria-busy={spec.busy || undefined}
        tabIndex={-1}
        onKeyDown={onKeyDown}
      >
        <div className="modal-head">
          <h1 id="prompt-title">{spec.title}</h1>
        </div>

        <div className="modal-body prompt-body">
          {spec.text && <p className="prompt-text">{spec.text}</p>}
          {notesHtml && <div className="markdown-body whats-new-notes prompt-notes" onClick={onNotesClick} dangerouslySetInnerHTML={{ __html: notesHtml }} />}
          {spec.footnote && <p className="prompt-text prompt-footnote">{spec.footnote}</p>}
          {spec.busy && <div className="prompt-progress" role="progressbar" aria-label={spec.title} />}
        </div>

        {!spec.busy && (
          <div className="modal-foot">
            {spec.cancel && (
              <button className="btn" onClick={() => onAnswer(false)}>
                {spec.cancel}
              </button>
            )}
            <button ref={main} className="btn btn-primary" onClick={() => onAnswer(true)}>
              {spec.ok ?? "OK"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
