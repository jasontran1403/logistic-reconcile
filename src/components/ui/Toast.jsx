import { AnimatePresence, motion } from 'framer-motion';
import { createPortal } from 'react-dom';
import { CheckCircle2, AlertTriangle, Info, X, WifiOff } from 'lucide-react';
import { useToastStore } from '../../store/toastStore';

const STYLE = {
  error: { icon: WifiOff, cls: 'border-red-400/40 bg-red-500/10 text-red-500' },
  success: { icon: CheckCircle2, cls: 'border-green-400/40 bg-green-500/10 text-green-600' },
  info: { icon: Info, cls: 'border-accent/40 bg-accent/10 text-text' },
};

export default function ToastHost() {
  const toasts = useToastStore((s) => s.toasts);
  const remove = useToastStore((s) => s.remove);

  return createPortal(
    <div className="fixed top-4 right-4 z-[100] flex flex-col gap-2 w-[min(92vw,360px)]">
      <AnimatePresence initial={false}>
        {toasts.map((t) => {
          const conf = STYLE[t.type] || STYLE.info;
          const Icon = conf.icon;
          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, x: 40, scale: 0.95 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 40, scale: 0.9 }}
              transition={{ type: 'spring', stiffness: 350, damping: 28 }}
              className={`flex items-start gap-2.5 p-3 rounded-xl border shadow-lg backdrop-blur
                bg-surface/95 ${conf.cls}`}
            >
              <Icon size={18} className="shrink-0 mt-0.5" />
              <p className="flex-1 text-sm text-text leading-snug">{t.message}</p>
              <button onClick={() => remove(t.id)} className="shrink-0 text-text-2 hover:text-text">
                <X size={16} />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>,
    document.body
  );
}
