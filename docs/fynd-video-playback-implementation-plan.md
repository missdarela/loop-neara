# FYND — Shared Video Playback Implementation Plan

Approved product decisions covered: muted autoplay default (5),
user-enabled sound (6), shared player for Creator + Vendor video (9),
Creator media rules (1–4) and unchanged Vendor listing rules (10).

**Constraint:** keep Creator and Vendor content models separate.
The shared player is a *presentation* component — it receives a URL,
poster and optional caption track; it never reads `CreatorPost` or
`Listing` business rules. Composition/duration limits stay in the
respective backend services.

---

## Current state (baseline)

Ten ad-hoc `<video>` elements across the codebase, no shared
component:

| File | Behaviour today |
|---|---|
| `feed/FeedCard.tsx:179` | muted loop, tap play/pause, local `muted`/`progress` state, thin progress bar — the most evolved one |
| `feed/FeedGridCard.tsx:63` | static muted loop |
| `feed/CreatorFeedCard.tsx:40` | `autoPlay` always-muted loop (autoplays everywhere, no visibility gate) |
| `feed/CreatorGridCard.tsx:35` | static muted loop |
| `feed/MediaCarousel.tsx:60` | muted loop, `preload=metadata`, **no autoplay** (frozen poster) |
| `creators/{PublicPostView,PostComposer×2,CreatorProfileView,CreatorPostsManager,CreatorStudioHome}` | assorted inline players/previews |

No fullscreen, seek, speed, captions, buffering states, error
handling, or coordination (multiple feed videos can autoplay at once
today). No playback metrics.

## Workstream 1 — Shared player foundation

**Deliverable:** `src/components/media/VideoPlayer.tsx` + `useVideoPlayer` hook.

- Thin wrapper over native `<video>`: `src`, `poster`, `alt`-equivalent
  (`aria-label`), `loop` default, `playsInline` always, `muted` default
  `true`, `preload="metadata"`.
- Imperative handle or controlled props: `playing`, `muted`,
  `playbackRate`, `currentTime`/`seek(t)`, `requestFullscreen()`.
- Event surface (callbacks, not internal state): `onPlay/onPause/
  onEnded/onError/onWaiting/onCanPlay/onProgress`.
- `<track kind="captions">` passthrough prop — **schema gap: no
  caption storage exists** (CreatorPostMedia/Video have no caption
  field). Phase 1 ships the prop; wiring a source is an open product
  item (roadmap contradiction #7).
- Styling contract: `h-full w-full object-cover` inside a sized
  container — matches every existing usage.

**Deps:** none. **Risk:** none — additive component.
**Acceptance:** renders in isolation on `/dev`-style story test or a
temporary route; all existing video sites could be swapped with no
visual change.

## Workstream 2 — Feed playback coordination

**Deliverable:** `PlaybackCoordinator` context + visibility hook.

- `IntersectionObserver` (threshold ~0.6) per registered player;
  coordinator keeps **one active player** — a new activation pauses
  the previous (decision: muted autoplay *of the visible card only*).
- Autoplay muted; scroll-away pauses and (config) resets to poster.
- Respect `prefers-reduced-motion` → no autoplay (consistent with
  the reaction-label pattern).
- `navigator.connection.saveData` → no autoplay, `preload="none"`
  (data-saving requirement).
- Replaces `CreatorFeedCard`'s unconditional `autoPlay` and fixes
  `MediaCarousel`'s never-plays-poster freeze (video items now play
  when their slide is active).

**Deps:** W1. **Affected:** `FeedCard`, `FeedGridCard`,
`CreatorFeedCard`, `CreatorGridCard`, `MediaCarousel`, `WindowShopFeed`.
**Risks:** multi-card grids (Grid variants) need a grid-level active
rule; observer churn on fast scroll → debounce.
**Acceptance:** scrolling a mixed feed never plays >1 audible-or-
muted video; leaving viewport pauses within ~300ms; reduced-motion
users see posters only.

## Workstream 3 — Playback controls

**Deliverable:** `VideoControls` overlay composed on `VideoPlayer`.

- Sound toggle (persisted per session, not per video), play/pause,
  loop+replay-on-ended, progress bar with **seek** (click/drag),
  fullscreen (`requestFullscreen`, mobile `webkitEnterFullscreen`
  fallback), playback speed menu (0.5/1/1.5/2×).
- Loading/buffering spinner (`waiting`/`stalled`), error state with
  retry (decisions require visible error states — today errors are silent).
- Controls auto-hide after ~2.5s idle; always visible on focus/
  keyboard; ARIA labels on every control; `Space`/`k`/`m`/`f` shortcuts
  optional.
- Sound toggle must survive scroll-away (muted autoplay resumes muted;
  explicit user unmute persists until changed — matches decision 6).

**Deps:** W1 (+W2 for feed context). **Affected:** same card set.
**Risks:** iOS fullscreen quirks (use `playsInline` + webkit fallback);
seek conflicts with tap-to-play — define one gesture contract
(tap = play/pause, controls hit-targets above it).
**Acceptance:** every control works at 1440/768/390; a11y tree exposes
named controls; error path proven by a 404 video src.

## Workstream 4 — Creator and Vendor integration

- **Vendor path unchanged:** `FeedCard`/`FeedGridCard`/`MediaCarousel`
  listing videos swap to the shared player; the 30–180s / 1–3 rule
  stays server-side (`listings.service.ts`) — untouched.
- **Creator path:** `CreatorFeedCard`, `CreatorGridCard`,
  `PublicPostView`, `CreatorProfileView`, `CreatorStudioHome`,
  `CreatorPostsManager`, `PostComposer` previews swap in.
- **Creator duration rule (decision 1):** add `MIN_CREATOR_VIDEO_
  SECONDS = 5`, `MAX = 180` to `creator-posts.service.ts` `addMedia`
  (Cloudinary `duration`, same pattern as listings) — backend item,
  tracked under Day-1 Creator Studio hardening, *not* part of the
  shared player.
- Detail pages (`/listings/[slug]`, post permalink) get the full
  control set; feed cards keep a reduced set (sound + play/pause +
  progress) to avoid chrome overload — resolved per-card via a
  `variant` prop, not divergent components.
- Legacy mixed `MediaCarousel` posts keep rendering (existing decision).

**Deps:** W1–W3. **Risks:** composer preview uses object-URL blobs —
player must handle non-Cloudinary srcs and not apply poster logic to
blobs; `PostComposer` upload-in-progress preview needs a non-controls
variant.
**Acceptance:** every former `<video>` site renders through
`VideoPlayer`; zero regression in existing engagement/reaction
positions (absolute overlays stay under controls z-order).

## Workstream 5 — Performance and reliability

- **Preload:** feed posters eagerly, `preload="none"` until
  near-viewport (observer rootMargin ~200px) then `metadata`; active
  card only `auto`.
- **Data saving:** `Save-Data`/low-`effectiveType` → poster-only mode
  with explicit tap-to-load.
- **Monitoring:** emit `onError`/`onWaiting` events to a lightweight
  client metric buffer → backend metrics endpoint or console batch
  (Day-3 monitoring pipeline consumes it later).
- Thumbnail strategy: reuse Cloudinary `.jpg` poster convention;
  videos missing `thumbnailUrl` get generated-poster fallback.
- Long-watch memory: pause + `load()` reset on far-scrolled players.

**Deps:** W2. **Risks:** preload tuning is empirical — ship
conservative defaults; metric endpoint needs a (small) backend route
or defer to Day-3 monitoring.
**Acceptance:** no video byte fetch for cards never scrolled to;
error/waiting events observable; feed stays smooth at 50+ items.

## Workstream 6 — Automated and manual UAT

- **Vitest:** player state machine (mute/unmute, seek math, speed
  cycle, error→retry) — pure logic extracted where possible (pattern:
  `use-engagement-item.test.ts`).
- **Playwright (`fynd-test` env):** autoplay-visible-only assertion
  (two players → one playing), scroll-pause, sound toggle persistence,
  seek, fullscreen non-fatal on headless, reduced-motion emulation →
  no autoplay, `MediaCarousel` video item plays when slided to.
- **Manual UAT matrix:** desktop/tablet/mobile × creator video post,
  listing video, mixed legacy post, slow-network throttling.
- iOS Safari spot-check via device or BrowserStack equivalent —
  `playsInline` + fullscreen + autoplay policies are the risk surface.

**Deps:** W1–W5. **Acceptance:** new spec file green ×3 viewports;
manual checklist signed off; no regression in the 285-test UAT suite.

## Summary dependency graph

```
W1 foundation ──┬──> W2 coordination ──> W3 controls ──> W4 integration
                │           │                                    │
                └───────────┴──> W5 perf/reliability <───────────┘
                                        │
                                  W6 UAT gates merge
```

## Open product items

1. **Caption source** — player accepts a track; storage/authoring of
   caption files needs a schema + product decision (roadmap #7).
2. **Metric transport** — client buffer exists; whether a backend
   `/metrics` route ships now or waits for Day-3 monitoring.
3. **Sound persistence** — session-only (implemented) vs account
   preference (needs settings surface, Day-1 item 6 dependency).
4. **Feed unmute audio ducking** — when user unmutes, do background
   videos duck or pause? Recommended: coordinator pauses others
   (already enforced) — confirm.
