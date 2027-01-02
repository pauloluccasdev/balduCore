'use client';
import { ChevronDown, LogOut } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ThemeToggle } from './theme-toggle';
import { NotificationBell } from './notification-bell';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { mutate } from '../lib/client-api';
export function SessionBar({ name }: { name: string }) {
  const pathname = usePathname();
  const search = useSearchParams();
  const [area, id, child] = pathname.split('/').filter(Boolean);
  const areas: Record<string, string> = {
    alunos: 'Alunos',
    assistente: 'Assistente IA',
    planejamento: 'Planejamento',
    atividades: 'Atividades',
    'analise-esportiva': 'Análise esportiva',
    monitoramento: 'Central de monitoramento',
    configuracoes: 'Configurações',
  };
  const tabs: Record<string, string> = {
    resumo: 'Resumo',
    importacoes: 'Importações',
    comparacao: 'Comparar sessões',
    conexao: 'Conexão Garmin',
    diario: 'Notas',
    cadastro: 'Editar cadastro',
  };
  const trail = [{ label: 'Dashboard', href: '/' }];
  if (areas[area]) trail.push({ label: areas[area], href: `/${area}` });
  if (id) {
    const label =
      area === 'alunos'
        ? 'Perfil do aluno'
        : area === 'analise-esportiva'
          ? 'Análise da atividade'
          : 'Detalhe da atividade';
    trail.push({ label, href: `/${area}/${id}` });
    if (child === 'feedback')
      trail.push({
        label: 'Notas do treinador',
        href: pathname,
      });
    else if (area === 'alunos')
      trail.push({
        label: tabs[search.get('secao') ?? 'resumo'] ?? 'Resumo',
        href: pathname,
      });
  }
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    function close(event: PointerEvent) {
      if (!menu.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <>
      <div className="session-bar">
        <form className="coach-search" action="/alunos">
          <input
            name="q"
            aria-label="Buscar atletas"
            placeholder="Buscar atletas por nome ou e-mail…"
            type="search"
          />
        </form>
        <NotificationBell />
        <ThemeToggle iconOnly />
        <div
          className="session-menu"
          ref={menu}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget))
              setOpen(false);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setOpen(false);
              trigger.current?.focus();
            }
          }}
        >
          <button
            ref={trigger}
            type="button"
            className="button session-identity"
            aria-expanded={open}
            aria-controls="session-dropdown"
            onClick={() => setOpen(!open)}
          >
            <span className="session-avatar" aria-hidden="true">
              {name
                .split(/\s+/)
                .filter(Boolean)
                .map((part) => part[0])
                .slice(0, 2)
                .join('')}
            </span>
            <span>{name}</span>
            <ChevronDown size={14} aria-hidden="true" />
          </button>
          {open && (
            <div id="session-dropdown" className="session-dropdown">
              {error && <span role="alert">{error}</span>}
              <button
                className="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError('');
                  try {
                    await mutate('/auth/logout', 'POST');
                    window.location.assign('/login');
                  } catch {
                    setError('Não foi possível sair. Tente novamente.');
                    setBusy(false);
                  }
                }}
              >
                <LogOut size={15} aria-hidden="true" />
                {busy ? 'Saindo…' : 'Sair'}
              </button>
            </div>
          )}
        </div>
      </div>
      {pathname !== '/' && (
        <nav className="coach-breadcrumb" aria-label="Caminho de navegação">
          <ol>
            {trail.map(({ label, href }, index) => (
              <li key={index}>
                {index > 0 && <span aria-hidden="true">/</span>}
                {index === trail.length - 1 ? (
                  <strong aria-current="page">{label}</strong>
                ) : (
                  <Link href={href}>{label}</Link>
                )}
              </li>
            ))}
          </ol>
        </nav>
      )}
    </>
  );
}
