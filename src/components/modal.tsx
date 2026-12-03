'use client';
import { useEffect, useRef, useId } from 'react';
import { X } from 'lucide-react';
export default function Modal({
  title,
  close,
  children,
  className,
  dismissible = true,
  minimalHeader = false,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
  className?: string;
  dismissible?: boolean;
  minimalHeader?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement as HTMLElement;
    const scrollY = window.scrollY;
    const body = document.body;
    const saved = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      overflow: body.style.overflow,
    };
    // A fixed body prevents background scrolling on iOS as well as desktop browsers.
    Object.assign(body.style, {
      position: 'fixed',
      top: `-${scrollY}px`,
      left: '0',
      right: '0',
      overflow: 'hidden',
    });
    const viewport = window.visualViewport;
    const resize = () => {
      dialog?.style.setProperty(
        '--modal-viewport-height',
        `${viewport?.height ?? window.innerHeight}px`,
      );
      dialog?.style.setProperty('--modal-viewport-top', `${viewport?.offsetTop ?? 0}px`);
    };
    resize();
    viewport?.addEventListener('resize', resize);
    viewport?.addEventListener('scroll', resize);
    window.addEventListener('resize', resize);
    dialog?.showModal();
    dialog?.querySelector<HTMLElement>('.modal-header button')?.focus({ preventScroll: true });
    return () => {
      viewport?.removeEventListener('resize', resize);
      viewport?.removeEventListener('scroll', resize);
      window.removeEventListener('resize', resize);
      dialog?.close();
      Object.assign(body.style, saved);
      window.scrollTo(0, scrollY);
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={className ? `modal ${className}` : 'modal'}
      aria-labelledby={titleId}
      onKeyDown={(event) => {
        if (event.key !== 'Tab') return;
        const targets = Array.from(
          event.currentTarget.querySelectorAll<HTMLElement>(
            'button, [href], input, select, textarea, summary, [tabindex]',
          ),
        ).filter(
          (element) =>
            element.tabIndex >= 0 &&
            !element.matches(':disabled') &&
            element.getClientRects().length > 0,
        );
        const first = targets[0],
          last = targets[targets.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        if (dismissible) close();
      }}
    >
      <div className="modal-panel">
        <header className="modal-header">
          <div>
            {!minimalHeader && <span className="eyebrow">HALOCLOSET TRACKER</span>}
            <h2 id={titleId}>{title}</h2>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="Close dialog"
            onClick={close}
            disabled={!dismissible}
          >
            <X size={20} />
          </button>
        </header>
        <div className="modal-body">{children}</div>
      </div>
    </dialog>
  );
}
