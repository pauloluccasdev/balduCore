'use client';

import { TriangleAlert } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

type Confirmation = {
  title: string;
  description: string;
  action: string;
};
type Ask = (options: Confirmation, signal: AbortSignal) => Promise<boolean>;
const ConfirmationContext = createContext<Ask | null>(null);

export function useConfirmation() {
  const ask = useContext(ConfirmationContext);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const confirm = useCallback(
    (options: Confirmation) => {
      if (!ask) throw new Error('ConfirmationProvider ausente.');
      pending.current?.abort();
      pending.current = new AbortController();
      return ask(options, pending.current.signal);
    },
    [ask],
  );
  return confirm;
}

export function ConfirmationProvider({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const resolve = useRef<((answer: boolean) => void) | null>(null);
  const [options, setOptions] = useState<Confirmation | null>(null);

  const finish = useCallback((answer: boolean) => {
    dialog.current?.close();
    resolve.current?.(answer);
    resolve.current = null;
    setOptions(null);
  }, []);
  const ask = useCallback<Ask>(
    (options, signal) => {
      if (resolve.current || signal.aborted) return Promise.resolve(false);
      return new Promise<boolean>((done) => {
        const cancel = () => finish(false);
        signal.addEventListener('abort', cancel, { once: true });
        resolve.current = (answer) => {
          signal.removeEventListener('abort', cancel);
          done(answer);
        };
        setOptions(options);
      });
    },
    [finish],
  );

  useEffect(() => {
    if (options) dialog.current?.showModal();
  }, [options]);

  return (
    <ConfirmationContext.Provider value={ask}>
      {children}
      {options && (
        <dialog
          ref={dialog}
          className="app-dialog confirmation-dialog"
          role="alertdialog"
          aria-labelledby="confirmation-title"
          aria-describedby="confirmation-description"
          onCancel={(event) => {
            event.preventDefault();
            finish(false);
          }}
        >
          <div className="dialog-header">
            <span className="confirmation-symbol">
              <TriangleAlert size={21} aria-hidden />
            </span>
            <div>
              <h2 id="confirmation-title">{options.title}</h2>
              <p id="confirmation-description">{options.description}</p>
            </div>
          </div>
          <footer>
            <button
              type="button"
              className="button"
              onClick={() => finish(false)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="button primary-button"
              onClick={() => finish(true)}
            >
              {options.action}
            </button>
          </footer>
        </dialog>
      )}
    </ConfirmationContext.Provider>
  );
}
