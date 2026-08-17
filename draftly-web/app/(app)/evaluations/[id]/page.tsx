import { EvalDetail } from "@/components/evaluations/eval-detail";

export default async function EvalDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <EvalDetail id={id} />;
}
