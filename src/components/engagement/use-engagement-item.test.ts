/**
 * Unit coverage for the viewer-sync decision that owns the reaction
 * toggle fix: a batched /engagement/state refresh (or a lazy summary
 * response) may adopt fields only while no local mutation has claimed
 * them. The vitest env is node — interactive behaviour is covered by
 * e2e/reaction-toggle.spec.ts.
 */

import { describe, expect, it } from "vitest";
import { adoptViewerFields } from "./use-engagement-item";

const none = { reaction: false, saved: false };

describe("adoptViewerFields", () => {
  it("adopts incoming viewer state when nothing was mutated locally", () => {
    expect(
      adoptViewerFields(
        { reaction: null, saved: false },
        { reaction: "LOVE", saved: true },
        none,
      ),
    ).toEqual({ reaction: "LOVE", saved: true });
  });

  it("adopts null/absent viewer state to defaults", () => {
    expect(
      adoptViewerFields({ reaction: null, saved: false }, null, none),
    ).toEqual({ reaction: null, saved: false });
    expect(
      adoptViewerFields(
        { reaction: null, saved: false },
        undefined,
        none,
      ),
    ).toEqual({ reaction: null, saved: false });
  });

  it("keeps a locally-mutated reaction against a stale refresh", () => {
    // User removed LOVE; a refresh whose snapshot predates the DELETE
    // still carries LOVE — the local removal must win.
    expect(
      adoptViewerFields(
        { reaction: null, saved: false },
        { reaction: "LOVE", saved: false },
        { reaction: true, saved: false },
      ),
    ).toEqual({ reaction: null, saved: false });
  });

  it("keeps a locally-added reaction against a stale empty refresh", () => {
    expect(
      adoptViewerFields(
        { reaction: "FIRE", saved: false },
        { reaction: null, saved: false },
        { reaction: true, saved: false },
      ),
    ).toEqual({ reaction: "FIRE", saved: false });
  });

  it("still adopts untouched fields alongside mutated ones", () => {
    // User reacted; the refresh brings a saved flag the user never
    // touched locally — saved may adopt, reaction may not.
    expect(
      adoptViewerFields(
        { reaction: "LOVE", saved: false },
        { reaction: null, saved: true },
        { reaction: true, saved: false },
      ),
    ).toEqual({ reaction: "LOVE", saved: true });
  });

  it("keeps both fields after a full mutation summary applied", () => {
    expect(
      adoptViewerFields(
        { reaction: "SLAY", saved: true },
        { reaction: "LOVE", saved: false },
        { reaction: true, saved: true },
      ),
    ).toEqual({ reaction: "SLAY", saved: true });
  });
});
