import { useEffect, useMemo, useRef, type KeyboardEvent, type MouseEvent } from "react";
import { X } from "lucide-react";
import { followLink } from "../lib/links";
import { renderFragment } from "../lib/preview/render";
import type { Release } from "../lib/whatsNew";

interface WhatsNewDialogProps {
  /** Newest first. */
  releases: Release[];
  onClose(): void;
}

/** "What's New": the release notes of the versions installed since the last one seen, as a dialog over the window. */
export function WhatsNewDialog({ releases, onClose }: WhatsNewDialogProps) {
  const dialog = useRef<HTMLDivElement>(null);
  const done = useRef<HTMLButtonElement>(null);
  const rendered = useMemo(() => releases.map((release) => ({ ...release, html: renderFragment(release.notes, null) })), [releases]);

  useEffect(() => done.current?.focus(), []);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      return onClose();
    }
    if (e.key !== "Tab") return;
    // Keep Tab inside the dialog.
    const stops = [...(dialog.current?.querySelectorAll<HTMLElement>("button, a[href]") ?? [])];
    const first = stops[0];
    const last = stops[stops.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last?.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first?.focus();
    }
  };

  // A link in the notes opens in the browser, never inside the app's own window.
  const onClick = (e: MouseEvent) => {
    const link = (e.target as HTMLElement).closest("a");
    if (!link) return;
    e.preventDefault();
    const href = link.getAttribute("href");
    if (href) followLink(href, null, () => {});
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={dialog} className="modal whats-new" role="dialog" aria-modal="true" aria-labelledby="whats-new-title" onKeyDown={onKeyDown}>
        <div className="modal-head">
          <h1 id="whats-new-title">What’s New in Marklet</h1>
          <button className="icon-btn" aria-label="Close" title="Close (Esc)" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" onClick={onClick}>
          {rendered.map(({ version, date, html }) => (
            <section key={version} className="whats-new-release">
              <h2>
                <span className="whats-new-version">Version {version}</span>
                {date && <small>{date}</small>}
              </h2>
              <div className="markdown-body whats-new-notes" dangerouslySetInnerHTML={{ __html: html }} />
            </section>
          ))}
        </div>

        <div className="modal-foot">
          <button ref={done} className="btn btn-primary" onClick={onClose}>
            Got It
          </button>
        </div>
      </div>
    </div>
  );
}
