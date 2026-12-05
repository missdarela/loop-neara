import { PostComposer } from "@/components/creators/PostComposer";

export default async function NewCreatorPostPage({
  searchParams,
}: {
  searchParams: Promise<{ post?: string }>;
}) {
  const { post } = await searchParams;
  return <PostComposer postId={post} />;
}
