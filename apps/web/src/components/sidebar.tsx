'use client';
import Image from 'next/image';
import { useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  Bell,
  CalendarDays,
  ChartNoAxesCombined,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
const navigation = [
  { label: 'Dashboard', icon: LayoutDashboard, sprint: null },
  { label: 'Alunos', icon: Users, sprint: null },
  { label: 'Planejamento', icon: CalendarDays, sprint: 'MVP 2' },
  { label: 'Atividades', icon: Activity, sprint: null },
  {
    label: 'Análise Esportiva',
    icon: ChartNoAxesCombined,
    sprint: null,
  },
  { label: 'Assistente IA', icon: Sparkles, sprint: null },
  { label: 'Notificações', icon: Bell, sprint: null },
];
function SidebarContent({
  onNavigate,
  collapsed = false,
}: {
  onNavigate?: () => void;
  collapsed?: boolean;
}) {
  const pathname = usePathname();
  return (
    <>
      <Link
        className="brand"
        href="/"
        aria-label="BalduCore — Dashboard"
        onClick={onNavigate}
      >
        <Image
          className="brand-mark"
          src="/marca/balducore.png"
          width={30}
          height={30}
          alt=""
          unoptimized
        />
        <strong>BalduCore</strong>
      </Link>
      <nav className="sidebar-navigation" aria-label="Navegação principal">
        <ul className="nav-list">
          {navigation.map(({ label, icon: Icon, sprint }) => {
            const href =
              label === 'Dashboard'
                ? '/'
                : label === 'Atividades'
                  ? '/atividades'
                  : label === 'Notificações'
                    ? '/monitoramento'
                    : label === 'Análise Esportiva'
                      ? '/analise-esportiva'
                      : label === 'Assistente IA'
                        ? '/assistente'
                        : '/alunos';
            const active =
              href === '/' ? pathname === '/' : pathname.startsWith(href);
            return (
              <li key={label}>
                {sprint ? (
                  <div
                    className="nav-item future"
                    aria-label={
                      collapsed ? label + ' em desenvolvimento' : undefined
                    }
                    aria-disabled="true"
                    title={`${label} em desenvolvimento`}
                  >
                    <Icon size={19} aria-hidden="true" />
                    <span>{label}</span>
                    <small>{sprint === 'MVP 2' ? 'MVP 2' : 'Em breve'}</small>
                  </div>
                ) : (
                  <Link
                    className={`nav-item ${active ? 'active' : ''}`}
                    title={collapsed ? label : undefined}
                    aria-label={collapsed ? label : undefined}
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    onClick={onNavigate}
                  >
                    <Icon size={19} aria-hidden="true" />
                    <span>{label}</span>
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="sidebar-footer">
        <Link
          className={`nav-item ${pathname.startsWith('/configuracoes') ? 'active' : ''}`}
          title={collapsed ? 'Configurações' : undefined}
          aria-label={collapsed ? 'Configurações' : undefined}
          href="/configuracoes"
          onClick={onNavigate}
          aria-current={
            pathname.startsWith('/configuracoes') ? 'page' : undefined
          }
        >
          <Settings size={19} aria-hidden="true" />
          <span>Configurações</span>
        </Link>
      </div>
    </>
  );
}
export function Sidebar({
  initiallyCollapsed = false,
}: {
  initiallyCollapsed?: boolean;
}) {
  const [collapsed, setCollapsed] = useState(initiallyCollapsed);
  const [preview, setPreview] = useState(false);
  const path = usePathname();
  const compact = collapsed && !preview;
  const toggleLabel =
    collapsed && preview
      ? 'Manter barra lateral expandida'
      : collapsed
        ? 'Expandir barra lateral'
        : 'Retrair barra lateral';
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <a className="skip-link" href="#dashboard">
        Pular para o conteúdo
      </a>
      <aside
        className="sidebar desktop-sidebar"
        data-compact={compact}
        data-retracted={collapsed}
        onPointerEnter={(event) => {
          if (collapsed && event.pointerType === 'mouse') setPreview(true);
        }}
        onPointerLeave={() => setPreview(false)}
        aria-label="Menu lateral"
      >
        <button
          className="sidebar-toggle"
          type="button"
          aria-label={toggleLabel}
          title={toggleLabel}
          aria-expanded={!compact}
          onClick={() => {
            const next = !collapsed;
            setPreview(false);
            setCollapsed(next);
            document.cookie =
              'balducore-sidebar=' +
              (next ? 'compact' : 'expanded') +
              '; Path=/; Max-Age=31536000; SameSite=Lax';
          }}
        >
          {collapsed ? (
            <PanelLeftOpen size={18} aria-hidden />
          ) : (
            <PanelLeftClose size={18} aria-hidden />
          )}
        </button>
        <SidebarContent collapsed={compact} />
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
      <nav className="glass-dock" aria-label="Acesso rápido">
        {[
          { href: '/', label: 'Início', icon: LayoutDashboard },
          { href: '/alunos', label: 'Alunos', icon: Users },
          { href: '/assistente', label: 'Assistente', icon: Sparkles },
        ].map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={
              (href === '/' ? path === '/' : path.startsWith(href))
                ? 'page'
                : undefined
            }
          >
            <Icon size={18} aria-hidden />
            {label}
          </Link>
        ))}
        <button
          type="button"
          aria-label="Abrir menu"
          aria-haspopup="dialog"
          onClick={() => dialog.current?.showModal()}
        >
          <Menu size={18} aria-hidden />
          Menu
        </button>
      </nav>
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
