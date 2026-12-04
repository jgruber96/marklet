import { describe, expect, it } from "vitest";
import { RELEASES, compareVersions, parseChangelog, releasesSince } from "../src/lib/whatsNew";

const CHANGELOG = `# Changelog

Introductory text.

## Unreleased

- Not out yet.

## 0.10.0 (2027-01-02)

- **Ten:** a big one.

## 0.9.1 (2027-01-01)

- Fixed: something.
- Fixed: something else.

## 0.9.0

- Nine.

## 0.8.0 (2026-12-20)
`;

describe("What's New (src/lib/whatsNew.ts)", () => {
  const releases = parseChangelog(CHANGELOG);

  it("reads the version sections of the changelog, newest first", () => {
    expect(releases).toEqual([
      { version: "0.10.0", date: "2027-01-02", notes: "- **Ten:** a big one." },
      { version: "0.9.1", date: "2027-01-01", notes: "- Fixed: something.\n- Fixed: something else." },
      { version: "0.9.0", date: "", notes: "- Nine." },
    ]);
  });

  it("orders versions by number, not by text", () => {
    expect(compareVersions("0.10.0", "0.9.1")).toBeGreaterThan(0);
    expect(compareVersions("0.9.0", "0.9.1")).toBeLessThan(0);
    expect(compareVersions("1.0.0", "1.0.0")).toBe(0);
  });

  it("shows every release since the one last seen", () => {
    expect(releasesSince(releases, "0.9.0", "0.10.0").map((r) => r.version)).toEqual(["0.10.0", "0.9.1"]);
  });

  it("never shows a release newer than the one running", () => {
    expect(releasesSince(releases, "0.8.0", "0.9.1").map((r) => r.version)).toEqual(["0.9.1", "0.9.0"]);
  });

  it("shows the running version when the last one seen is unknown or not older", () => {
    expect(releasesSince(releases, null, "0.9.1").map((r) => r.version)).toEqual(["0.9.1"]);
    expect(releasesSince(releases, "0.10.0", "0.9.1").map((r) => r.version)).toEqual(["0.9.1"]);
  });

  it("shows nothing for a version the changelog does not describe", () => {
    expect(releasesSince(releases, "0.9.1", "0.9.2")).toEqual([]);
  });

  it("has notes for the version being built", async () => {
    const { version } = await import("../package.json");
    expect(RELEASES.map((r) => r.version)).toContain(version);
  });
});
