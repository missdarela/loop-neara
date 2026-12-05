/**
 * Self-profile API client — GET/PATCH /users/me plus avatar upload/delete.
 * Every route resolves the caller from the JWT; there is no :id param.
 */
import { apiRequest, API_URL } from "./api";
import { getStoredToken } from "./token-storage";

export interface UserProfile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  username: string | null;
  displayName: string | null;
  bio: string | null;
  avatarUrl: string | null;
  avatarPublicId: string | null;
  primaryIntent: string | null;
  createdAt: string;
}

export interface UpdateProfileInput {
  firstName?: string;
  lastName?: string;
  username?: string | null;
  bio?: string | null;
}

function auth() {
  return { token: getStoredToken() };
}

/** GET /users/me — the caller's full profile. */
export async function getMyProfile(): Promise<UserProfile> {
  const res = await apiRequest<{ user: UserProfile }>("/users/me", {
    ...auth(),
  });
  return res.user;
}

/** PATCH /users/me — partial profile update (names, username, bio). */
export async function updateMyProfile(
  input: UpdateProfileInput,
): Promise<UserProfile> {
  const res = await apiRequest<{ user: UserProfile }>("/users/me", {
    method: "PATCH",
    body: input,
    ...auth(),
  });
  return res.user;
}

/**
 * POST /users/me/avatar — multipart upload (field "avatar").
 * Images only (jpeg/png/webp, ≤5 MB server-side).
 */
export function uploadMyAvatar(
  file: File,
  onProgress?: (percent: number) => void,
): Promise<UserProfile> {
  const token = getStoredToken();
  const form = new FormData();
  form.append("avatar", file, file.name);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_URL}/users/me/avatar`);
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };

    xhr.onload = () => {
      let body: { user?: UserProfile; message?: string | string[] } | null =
        null;
      try {
        body = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        // handled via status below
      }
      if (xhr.status >= 200 && xhr.status < 300 && body?.user) {
        onProgress?.(100);
        resolve(body.user);
        return;
      }
      const message = Array.isArray(body?.message)
        ? body.message.join(". ")
        : body?.message;
      reject(new Error(message ?? `Upload failed (${xhr.status})`));
    };
    xhr.onerror = () => reject(new Error("Network error during upload."));
    xhr.send(form);
  });
}

/** DELETE /users/me/avatar — remove the profile image. Idempotent. */
export async function deleteMyAvatar(): Promise<UserProfile> {
  const res = await apiRequest<{ user: UserProfile }>("/users/me/avatar", {
    method: "DELETE",
    ...auth(),
  });
  return res.user;
}
