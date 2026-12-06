import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { createPortal } from 'react-dom';

/** Modal lon 90dvw x 90dvh, co animation. */
export default function BigModal({ open, onClose, title, subtitle, icon, children }) {
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-center justify-center p-2"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={onClose}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
          <motion.div
            className="relative flex flex-col rounded-2xl bg-surface border border-border shadow-2xl overflow-hidden"
            style={{ width: '90dvw', height: '90dvh' }}
            initial={{ y: 24, scale: 0.97, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 24, scale: 0.97, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 28 }}
          >
            <div className="flex items-center gap-3 p-4 border-b border-border shrink-0">
              {icon && (
                <div className="shrink-0 w-10 h-10 rounded-xl bg-primary/10 text-primary grid place-items-center">{icon}</div>
              )}
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-text truncate">{title}</h3>
                {subtitle && <p className="text-sm text-text-2 truncate">{subtitle}</p>}
              </div>
              <button onClick={onClose} className="p-1.5 rounded-lg text-text-2 hover:bg-surface-2 transition-colors" aria-label="Đóng">
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 min-h-0">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
