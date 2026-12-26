'use client';
import { useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  ChevronRight,
  LayoutDashboard,
  Menu,
  Settings,
  Users,
  X,
} from 'lucide-react';
const navigation = [
  { label: 'Início', icon: LayoutDashboard, href: '/' },
  { label: 'Alunos', icon: Users, href: '/alunos' },
];
function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <>
      <Link
        className="brand"
        href="/"
        aria-label="BalduTraining — Início"
        onClick={onNavigate}
      >
        <span className="brand-emblem" aria-hidden="true">
          <Activity size={26} />
        </span>
        <span>
          <strong>
            Baldu<span>Training</span>
          </strong>
          <small>Painel do treinador</small>
        </span>
      </Link>
      <nav aria-label="Navegação principal">
        <ul className="nav-list">
          {navigation.map(({ label, icon: Icon, href }) => {
            const active =
              href === '/' ? pathname === '/' : pathname.startsWith(href);
            return (
              <li key={label}>
                <Link
                  className={`nav-item ${active ? 'active' : ''}`}
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  onClick={onNavigate}
                >
                  <Icon size={19} aria-hidden="true" />
                  <span>{label}</span>
                  <ChevronRight
                    className="active-chevron"
                    size={15}
                    aria-hidden="true"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="sidebar-footer">
        <Link
          className={`nav-item ${pathname.startsWith('/configuracoes') ? 'active' : ''}`}
          href="/configuracoes"
          onClick={onNavigate}
          aria-current={
            pathname.startsWith('/configuracoes') ? 'page' : undefined
          }
        >
          <Settings size={19} aria-hidden="true" />
          <span>Configurações</span>
        </Link>
        <p>
          BalduCore <span>•</span> Área do treinador
        </p>
      </div>
    </>
  );
}
export function Sidebar() {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <a className="skip-link" href="#dashboard">
        Pular para o conteúdo
      </a>
      <aside className="sidebar desktop-sidebar" aria-label="Menu lateral">
        <SidebarContent />
      </aside>
      <div className="mobile-bar">
        <button
          className="button"
          aria-label="Abrir menu"
          aria-haspopup="dialog"
          onClick={() => dialog.current?.showModal()}
        >
          <Menu size={20} aria-hidden="true" />
        </button>
        <span className="mobile-brand">
          Baldu<span>Training</span>
        </span>
        <span className="badge">Coach</span>
      </div>
      <dialog
        ref={dialog}
        className="mobile-dialog"
        aria-label="Menu de navegação"
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        <div className="drawer">
          <button
            className="button close-menu"
            aria-label="Fechar menu"
            onClick={() => dialog.current?.close()}
          >
            <X size={20} aria-hidden="true" />
          </button>
          <SidebarContent onNavigate={() => dialog.current?.close()} />
        </div>
      </dialog>
    </>
  );
}
