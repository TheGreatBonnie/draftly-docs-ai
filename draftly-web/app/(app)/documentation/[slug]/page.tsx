import { DocumentationDetail } from "@/components/documentation/documentation-detail";

export default async function DocumentationDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <DocumentationDetail slug={slug} />;
}
