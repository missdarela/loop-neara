import { describe, expect, it } from "vitest";
import {
  canAddMediaToPost,
  CREATOR_IMAGE_MIMES,
  CREATOR_MEDIA_ACCEPT,
  CREATOR_VIDEO_MIMES,
  validateCreatorMedia,
} from "./creator-media";
import { CREATOR_MAX_MEDIA } from "./creator-constants";

const file = (name: string, type: string, size = 1024) => ({ name, type, size });

describe("validateCreatorMedia", () => {
  it("rejects GIF files with a dedicated message", () => {
    const r = validateCreatorMedia(file("anim.gif", "image/gif"));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error).toBe(
        "GIF files aren't supported. Please upload JPEG, PNG or WebP images.",
      );
    }
    // Rejected at selection time — the file never reaches pending media,
    // so no draft post and no upload request can be created for it.
    expect(r).not.toHaveProperty("kind");
  });

  it.each(["image/jpeg", "image/png", "image/webp"])(
    "accepts %s as IMAGE",
    (type) => {
      const r = validateCreatorMedia(file("photo.jpg", type));
      expect(r).toEqual({ ok: true, kind: "IMAGE" });
    },
  );

  it.each(["video/mp4", "video/quicktime", "video/webm"])(
    "accepts %s as VIDEO",
    (type) => {
      const r = validateCreatorMedia(file("clip.mp4", type));
      expect(r).toEqual({ ok: true, kind: "VIDEO" });
    },
  );

  it("rejects other unsupported types", () => {
    for (const type of ["text/plain", "application/pdf", "image/svg+xml", "video/x-msvideo"]) {
      const r = validateCreatorMedia(file("doc.txt", type));
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toMatch(/^Unsupported file type:/);
    }
  });

  it("rejects images over 10 MB", () => {
    const r = validateCreatorMedia(file("big.png", "image/png", 11 * 1024 * 1024));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("too large");
  });

  it("rejects videos over 100 MB", () => {
    const r = validateCreatorMedia(file("huge.mp4", "video/mp4", 101 * 1024 * 1024));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("too large");
  });
});

describe("accept attribute + MIME sets", () => {
  it("does not advertise GIF", () => {
    expect(CREATOR_MEDIA_ACCEPT).not.toContain("gif");
    expect(CREATOR_MEDIA_ACCEPT).not.toContain("image/gif");
  });

  it("advertises exactly the backend-supported types", () => {
    for (const t of ["image/jpeg", "image/png", "image/webp", "video/mp4", "video/quicktime", "video/webm"]) {
      expect(CREATOR_MEDIA_ACCEPT).toContain(t);
    }
    expect(CREATOR_MEDIA_ACCEPT.split(",")).toHaveLength(6);
  });

  it("image set contains only JPEG/PNG/WebP", () => {
    expect([...CREATOR_IMAGE_MIMES].sort()).toEqual(
      ["image/jpeg", "image/png", "image/webp"].sort(),
    );
  });

  it("video set is unchanged", () => {
    expect([...CREATOR_VIDEO_MIMES].sort()).toEqual(
      ["video/mp4", "video/quicktime", "video/webm"].sort(),
    );
  });
});

describe("carousel limit", () => {
  it("remains 10 media items", () => {
    expect(CREATOR_MAX_MEDIA).toBe(10);
  });
});

describe("canAddMediaToPost — composition rules", () => {
  it("allows a video only on an empty post", () => {
    expect(canAddMediaToPost([], "VIDEO")).toEqual({ ok: true });
    expect(canAddMediaToPost(["IMAGE"], "VIDEO").ok).toBe(false);
    expect(canAddMediaToPost(["VIDEO"], "VIDEO").ok).toBe(false);
  });

  it("allows images unless a video is present", () => {
    expect(canAddMediaToPost([], "IMAGE")).toEqual({ ok: true });
    expect(canAddMediaToPost(["IMAGE", "IMAGE"], "IMAGE")).toEqual({ ok: true });
    expect(canAddMediaToPost(["VIDEO"], "IMAGE").ok).toBe(false);
  });

  it("explains the mix rejection", () => {
    const r = canAddMediaToPost(["VIDEO"], "IMAGE");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/can't contain photos/);
  });
});
