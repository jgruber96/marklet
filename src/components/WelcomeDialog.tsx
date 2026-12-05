import { useEffect, useRef, type KeyboardEvent } from "react";
import { Columns2, Command, FolderOpen, Sparkles } from "lucide-react";

interface WelcomeDialogProps {
  /** Key names differ on a Mac. */
  mac: boolean;
  /** Opens the welcome note: a hands-on tour in a tab. */
  onTour(): void;
  /** Closes the greeting and leaves the blank note. */
  onClose(): void;
}

/** The greeting on the very first launch: what Marklet is, and the way into the tour. */
export function WelcomeDialog({ mac, onTour, onClose }: WelcomeDialogProps) {
  const dialog = useRef<HTMLDivElement>(null);
  const tour = useRef<HTMLButtonElement>(null);
  const mod = mac ? "Cmd" : "Ctrl";

  useEffect(() => {
    tour.current?.focus();
    // At startup the editor takes the focus as its first note opens, just after this appears: take it back.
    const timer = window.setTimeout(() => {
      if (!dialog.current?.contains(document.activeElement)) tour.current?.focus();
    }, 150);
    return () => window.clearTimeout(timer);
  }, []);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      return onClose();
    }
    if (e.key !== "Tab") return;
    // Keep Tab inside the dialog.
    const stops = [...(dialog.current?.querySelectorAll<HTMLElement>("button") ?? [])];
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

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={dialog} className="modal welcome" role="dialog" aria-modal="true" aria-labelledby="welcome-title" aria-describedby="welcome-lead" onKeyDown={onKeyDown}>
        <div className="modal-body welcome-body">
          <h1 id="welcome-title">
            Welcome to <span className="welcome-name">Marklet</span>
          </h1>
          <p id="welcome-lead" className="welcome-lead">
            A quiet place to write Markdown. Your notes are plain text files on your own computer, so they open in any other app and are yours to keep.
          </p>

          <ul className="welcome-points">
            <li>
              <Columns2 size={18} aria-hidden="true" />
              <div>
                <strong>Three ways to write</strong>
                <span>Markdown beside the finished page, right on the page in Rich view, or nothing but your words in Focus mode.</span>
              </div>
            </li>
            <li>
              <FolderOpen size={18} aria-hidden="true" />
              <div>
                <strong>Your files, your folder</strong>
                <span>Open a folder of notes and browse, search and rename them in the sidebar. No account, nothing uploaded.</span>
              </div>
            </li>
            <li>
              <Sparkles size={18} aria-hidden="true" />
              <div>
                <strong>More than text</strong>
                <span>Tables, math, diagrams and highlighted code, drawn as you type.</span>
              </div>
            </li>
            <li>
              <Command size={18} aria-hidden="true" />
              <div>
                <strong>Everything from the keyboard</strong>
                <span>
                  <kbd>{mod}</kbd> <kbd>Shift</kbd> <kbd>P</kbd> finds any command; <kbd>{mod}</kbd> <kbd>T</kbd> jumps to any note.
                </span>
              </div>
            </li>
          </ul>
        </div>

        <div className="modal-foot">
          <button className="btn" onClick={onClose}>
            Start Writing
          </button>
          <button ref={tour} className="btn btn-primary" onClick={onTour}>
            Take the Tour
          </button>
        </div>
      </div>
    </div>
  );
}
