import { ReviewDetail } from "@/components/reviews/review-detail";

export default async function ReviewDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ReviewDetail id={id} />;
}
