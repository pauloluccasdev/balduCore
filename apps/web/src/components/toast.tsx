'use client';
import { useEffect, useState } from 'react';

type Notice = { message: string; tone: 'success' | 'error' | 'loading' };
function notify(tone: Notice['tone'], message: string) {
  window.dispatchEvent(
    new CustomEvent<Notice>('baldu:notice', { detail: { tone, message } }),
  );
}
export const notifySuccess = (message: string) => notify('success', message);
export const notifyError = (message: string) => notify('error', message);

export function notifyLoading(message: string) {
  const detail: Notice = { tone: 'loading', message };
  let closed = false;
  queueMicrotask(() => {
    if (!closed)
      window.dispatchEvent(new CustomEvent('baldu:notice', { detail }));
  });
  return () => {
    closed = true;
    window.dispatchEvent(new CustomEvent('baldu:dismiss', { detail }));
  };
}

export function ToastRegion() {
  const [notice, setNotice] = useState<Notice | null>(null);
  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout>;
    function receive(event: Event) {
      const detail = (event as CustomEvent<Notice>).detail;
      setNotice(detail);
      clearTimeout(timeout);
      if (detail.tone === 'loading') return;
      timeout = setTimeout(
        () => setNotice(null),
        detail.tone === 'error' ? 8000 : 5000,
      );
    }
    function dismiss(event: Event) {
      setNotice((current) =>
        current === (event as CustomEvent<Notice>).detail ? null : current,
      );
    }
    window.addEventListener('baldu:dismiss', dismiss);
    window.addEventListener('baldu:notice', receive);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener('baldu:notice', receive);
      window.removeEventListener('baldu:dismiss', dismiss);
    };
  }, []);
  return (
    <div className="toast-region">
      {notice && (
        <div className="platform-toast" data-tone={notice.tone}>
          <span aria-hidden="true">
            {notice.tone === 'loading'
              ? '…'
              : notice.tone === 'error'
                ? '!'
                : '✓'}
          </span>
          <div role={notice.tone === 'error' ? 'alert' : 'status'}>
            {notice.message}
          </div>
          <button
            type="button"
            aria-label="Fechar aviso"
            onClick={() => setNotice(null)}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
