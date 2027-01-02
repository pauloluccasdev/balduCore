'use client';
import { useRouter } from 'next/navigation';
import { Select } from '../../components/select';

export function AthleteSelector({
  athletes,
  context,
  path = '/assistente',
}: {
  athletes: { id: string; name: string }[];
  context: Record<string, string>;
  path?: '/assistente' | '/planejamento';
}) {
  const router = useRouter();
  const all = context.aba === 'treinos';
  return (
    <label>
      Aluno
      <Select
        aria-label="Aluno"
        value={context.aluno}
        onChange={({ target }) => {
          const next = new URLSearchParams({ ...context, aluno: target.value });
          router.push(path + '?' + next, { scroll: false });
        }}
      >
        <option value="" disabled={!all}>
          {all ? 'Todos os alunos' : 'Selecione o aluno'}
        </option>
        {athletes.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </Select>
    </label>
  );
}
