import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ApiError } from "@/lib/api";
import { getPublicCreatorPost } from "@/lib/creators-api";
import { PublicPostView } from "@/components/creators/PublicPostView";

// Post engagement changes constantly — never serve a build-time snapshot.
export const dynamic = "force-dynamic";

/**
 * Public creator-post permalink — the canonical URL share links and
 * engagement notifications point at. 404s for drafts, archived posts
 * and wrong-username links.
 */

interface PageProps {
  params: Promise<{ username: string; postId: string }>;
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { username, postId } = await params;
  try {
    const { post } = await getPublicCreatorPost(username, postId);
    return { title: post.caption?.slice(0, 80) || `Post by @${username}` };
  } catch {
    return { title: "Creator post" };
  }
}

export default async function CreatorPostPage({ params }: PageProps) {
  const { username, postId } = await params;
  let post: Awaited<ReturnType<typeof getPublicCreatorPost>>["post"];
  try {
    ({ post } = await getPublicCreatorPost(username, postId));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
  return <PublicPostView post={post} />;
}
