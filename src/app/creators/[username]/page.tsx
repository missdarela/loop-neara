import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ApiError } from "@/lib/api";
import {
  getPublicCreatorPosts,
  getPublicCreatorProfile,
  type CreatorProfilePublic,
  type PublicCreatorPost,
} from "@/lib/creators-api";
import { CreatorProfileView } from "@/components/creators/CreatorProfileView";

// Creator content changes constantly — never serve a build-time snapshot.
export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}): Promise<Metadata> {
  const { username } = await params;
  try {
    const { profile } = await getPublicCreatorProfile(username);
    return {
      title: `${profile.displayName} (@${profile.username})`,
      description:
        profile.bio ??
        `Posts by ${profile.displayName} on LOOP NEARA.`,
    };
  } catch {
    return { title: "Creator" };
  }
}

/**
 * `/creators/[username]` — public creator profile, anonymous-safe.
 * Profile + first posts page arrive server-fetched; unknown usernames
 * answer 404 via notFound().
 */
export default async function CreatorRoute({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;

  let profile: CreatorProfilePublic;
  try {
    ({ profile } = await getPublicCreatorProfile(username));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    return <CreatorProfileView username={username} initialProfile={null} initialPosts={null} />;
  }

  let initialPosts: { posts: PublicCreatorPost[]; nextCursor: string | null } | null =
    null;
  try {
    initialPosts = await getPublicCreatorPosts(username);
  } catch {
    // Profile is primary — post fetch failures recover inside the view.
  }

  return (
    <CreatorProfileView
      username={username}
      initialProfile={profile}
      initialPosts={initialPosts}
    />
  );
}
