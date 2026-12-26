import { redirect } from 'next/navigation';
export default async function History({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { id } = await params;
  const { page } = await searchParams;
  redirect(
    `/alunos/${encodeURIComponent(id)}?feedbackPage=${page && /^[1-9]\d{0,3}$/.test(page) ? page : '1'}`,
  );
}
