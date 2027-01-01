import localFont from 'next/font/local';
import type { Metadata } from 'next';
import './globals.css';
import '../design-system/foundations.css';
import '../design-system/materials.css';
import '../design-system/platform.css';
import { ToastRegion } from '../components/toast';
const geist = localFont({
  src: './fonts/geist-latin.woff2',
  variable: '--font-body',
  display: 'swap',
  weight: '100 900',
});
const geistDisplay = localFont({
  src: './fonts/geist-latin.woff2',
  variable: '--font-display',
  display: 'swap',
  weight: '100 900',
});
export const metadata: Metadata = {
  title: 'BalduCore',
  description: 'Gestão e inteligência esportiva para treinadores.',
  robots: { index: false, follow: false },
};
// Preferência visual não contém dados de sessão. Executar antes da pintura evita flash de tema.
const themeScript = `(function(){try{var t=localStorage.getItem('balducore-theme');document.documentElement.dataset.theme=t==='light'?'light':'dark'}catch{}})()`;
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="pt-BR"
      className={`${geist.variable} ${geistDisplay.variable}`}
      data-theme="dark"
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        {children}
        <ToastRegion />
      </body>
    </html>
  );
}
