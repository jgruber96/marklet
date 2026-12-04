import changelog from "../../CHANGELOG.md?raw";

/*
 * "What's New": after an update, the first launch shows the release notes of
 * every version installed since the one last seen. The notes are the app's
 * own CHANGELOG.md, bundled at build time, so they need no network.
 */

export interface Release {
  version: string;
  /** As written in the changelog heading, e.g. "2026-12-04"; empty when the heading has none. */
  date: string;
  /** The section's Markdown, without its heading. */
  notes: string;
}

/** The changelog's version sections, newest first (the order they are written in). Other headings are skipped. */
export function parseChangelog(text: string): Release[] {
  const releases: Release[] = [];
  let current: Release | null = null;
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    const heading = /^## +(.*)$/.exec(line);
    if (heading) {
      const version = /^v?(\d+\.\d+\.\d+)(?:\s+\((.*)\))?\s*$/.exec(heading[1]);
      current = version ? { version: version[1], date: version[2] ?? "", notes: "" } : null;
      if (current) releases.push(current);
    } else if (current) {
      current.notes += line + "\n";
    }
  }
  for (const release of releases) release.notes = release.notes.trim();
  return releases.filter((release) => release.notes);
}

/** Orders two versions like 0.7.4 and 0.10.0: negative when `a` is older. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff) return diff;
  }
  return 0;
}

/** The most releases shown at once, for someone who skipped many versions. */
const MAX_SHOWN = 5;

/**
 * What to show someone now running `current` who last ran `seen`: every
 * release after `seen` up to `current`, newest first. With `seen` null (an
 * installation from before this feature) or not older than `current`, just
 * the notes for `current`.
 */
export function releasesSince(releases: Release[], seen: string | null, current: string): Release[] {
  const upTo = releases.filter((r) => compareVersions(r.version, current) <= 0);
  const fresh = seen && compareVersions(seen, current) < 0 ? upTo.filter((r) => compareVersions(r.version, seen) > 0) : [];
  return (fresh.length ? fresh : upTo.filter((r) => r.version === current)).slice(0, MAX_SHOWN);
}

/** Every release in the bundled changelog, newest first. */
export const RELEASES: Release[] = parseChangelog(changelog);
