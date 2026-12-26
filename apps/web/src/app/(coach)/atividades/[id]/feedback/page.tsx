import { redirect } from 'next/navigation';
export default async function Feedback({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/atividades/${encodeURIComponent(id)}#avaliacao`);
}
