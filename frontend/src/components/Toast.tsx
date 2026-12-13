import { useEffect } from 'react';
import { create } from 'zustand';

type ToastType = 'success' | 'error' | 'info';
type Toast = { id: number; message: string; type: ToastType };

let nextId = 0;

type ToastState = {
  toasts: Toast[];
  add: (message: string, type?: ToastType) => void;
  remove: (id: number) => void;
};

export const useToast = create<ToastState>((set) => ({
  toasts: [],
  add: (message, type = 'success') => {
    const id = ++nextId;
    set((s) => ({ toasts: [...s.toasts, { id, message, type }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 4000);
  },
  remove: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

const colors: Record<ToastType, { bg: string; border: string }> = {
  success: { bg: 'rgba(34,197,94,.15)', border: '#16a34a' },
  error: { bg: 'rgba(239,68,68,.15)', border: '#ef4444' },
  info: { bg: 'rgba(99,102,241,.15)', border: '#6366f1' },
};

function ToastItem({ toast }: { toast: Toast }) {
  const remove = useToast((s) => s.remove);

  useEffect(() => {
    const el = document.getElementById(`toast-${toast.id}`);
    if (el) { el.style.opacity = '0'; requestAnimationFrame(() => { el.style.opacity = '1'; }); }
  }, [toast.id]);

  const c = colors[toast.type];
  return (
    <div
      id={`toast-${toast.id}`}
      onClick={() => remove(toast.id)}
      style={{
        padding: '.6rem 1rem',
        borderRadius: '.35rem',
        background: c.bg,
        borderLeft: `3px solid ${c.border}`,
        color: 'var(--fg, #e2e8f0)',
        fontSize: '.85rem',
        cursor: 'pointer',
        transition: 'opacity .3s',
        maxWidth: '24rem',
        wordBreak: 'break-word',
      }}
    >
      {toast.message}
    </div>
  );
}

export function ToastContainer() {
  const toasts = useToast((s) => s.toasts);
  if (toasts.length === 0) return null;
  return (
    <div style={{
      position: 'fixed', top: '1rem', right: '1rem', zIndex: 9999,
      display: 'flex', flexDirection: 'column', gap: '.5rem',
    }}>
      {toasts.map((t) => <ToastItem key={t.id} toast={t} />)}
    </div>
  );
}
