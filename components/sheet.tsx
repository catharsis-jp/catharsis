"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

export function Sheet({ title, eyebrow, children, footer, onClose, busy = false }: {
  title: string;
  eyebrow?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  busy?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => { element?.close(); };
  }, []);

  return (
    <dialog ref={dialog} className="sheet" aria-labelledby="sheet-title"
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <div className="sheet-panel">
        <header className="sheet-header">
          <div className="sheet-grip" aria-hidden="true" />
          <div className="min-w-0">
            {eyebrow}
            <h2 id="sheet-title">{title}</h2>
          </div>
          <button type="button" className="icon-button close-button" aria-label="閉じる" onClick={onClose} disabled={busy}>
            <X size={21} />
          </button>
        </header>
        <div className="sheet-content">{children}</div>
        {footer && <footer className="sheet-footer">{footer}</footer>}
      </div>
    </dialog>
  );
}
