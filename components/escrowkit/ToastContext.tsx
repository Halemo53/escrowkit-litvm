'use client';

import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, CheckCircle2, ExternalLink, Info, Loader2, X } from 'lucide-react';
import { explorerTxUrl } from '@/lib/litvm';

export type ToastVariant = 'pending' | 'success' | 'error' | 'info';

export interface ToastInput {
  variant: ToastVariant;
  title: string;
  description?: string;
  txHash?: string;
  durationMs?: number;
}

interface ToastItem extends ToastInput {
  id: string;
}

interface ToastContextValue {
  pushToast: (toast: ToastInput) => string;
  updateToast: (id: string, patch: Partial<ToastInput>) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const counterRef = useRef(0);
  const timersRef = useRef<Map<string, number>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const existing = timersRef.current.get(id);
    if (existing) {
      window.clearTimeout(existing);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const scheduleDismiss = useCallback(
    (id: string, variant: ToastVariant, durationMs?: number) => {
      const existing = timersRef.current.get(id);
      if (existing) {
        window.clearTimeout(existing);
        timersRef.current.delete(id);
      }
      if (variant === 'pending') return;
      const ms = durationMs ?? (variant === 'error' ? 6500 : 3800);
      const timer = window.setTimeout(() => {
        dismissToast(id);
      }, ms);
      timersRef.current.set(id, timer);
    },
    [dismissToast]
  );

  const pushToast = useCallback(
    (toast: ToastInput) => {
      counterRef.current += 1;
      const id = `toast-${counterRef.current}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      scheduleDismiss(id, toast.variant, toast.durationMs);
      return id;
    },
    [scheduleDismiss]
  );

  const updateToast = useCallback(
    (id: string, patch: Partial<ToastInput>) => {
      setToasts((prev) =>
        prev.map((t) => (t.id === id ? { ...t, ...patch } : t))
      );
      if (patch.variant) {
        scheduleDismiss(id, patch.variant, patch.durationMs);
      }
    },
    [scheduleDismiss]
  );

  return (
    <ToastContext.Provider value={{ pushToast, updateToast, dismissToast }}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="fixed bottom-20 md:bottom-5 right-4 z-[60] flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
      >
        <AnimatePresence initial={false}>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-auto rounded-lg border border-white/[0.12] bg-[#141416] p-3.5 shadow-xl flex items-start gap-3"
              role="status"
            >
              <div className="shrink-0 mt-0.5">
                {toast.variant === 'pending' && (
                  <Loader2 className="w-4 h-4 text-[#C6F432] animate-spin" />
                )}
                {toast.variant === 'success' && (
                  <CheckCircle2 className="w-4 h-4 text-[#22C55E]" />
                )}
                {toast.variant === 'error' && (
                  <AlertCircle className="w-4 h-4 text-[#EF4444]" />
                )}
                {toast.variant === 'info' && (
                  <Info className="w-4 h-4 text-[#8B5CF6]" />
                )}
              </div>
              <div className="flex-1 min-w-0 space-y-1">
                <div className="text-[13px] font-medium text-[#F5F5F7] leading-snug">
                  {toast.title}
                </div>
                {toast.description && (
                  <div className="text-xs text-[#A1A1AA] leading-relaxed break-words">
                    {toast.description}
                  </div>
                )}
                {toast.txHash && (
                  <a
                    href={explorerTxUrl(toast.txHash)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-xs text-[#C6F432] hover:underline pt-0.5"
                  >
                    Tx {toast.txHash.slice(0, 10)}…{toast.txHash.slice(-6)}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="p-1 text-[#71717A] hover:text-[#F5F5F7] rounded transition-colors cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      pushToast: () => '',
      updateToast: () => {},
      dismissToast: () => {},
    };
  }
  return ctx;
}
