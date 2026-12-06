import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { createPortal } from 'react-dom';

/**
 * Modal co animation. onClose = dong han; headerExtra de nhet nut "thu nho".
 */
export default function Modal({ open, onClose, title, subtitle, icon, children, footer, headerExtra, size = 'lg' }) {
  const width = {
    md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl', '2xl': 'max-w-6xl',
  }[size];

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        >
          <motion.div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={onClose}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          />
          <motion.div
            className={`relative w-full ${width} max-h-[90vh] overflow-hidden flex flex-col
              rounded-2xl bg-surface border border-border shadow-2xl`}
            initial={{ y: 24, scale: 0.97, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 24, scale: 0.97, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 28 }}
          >
            <div className="flex items-start gap-3 p-5 border-b border-border">
              {icon && (
                <div className="shrink-0 w-10 h-10 rounded-xl bg-primary/10 text-primary grid place-items-center">
                  {icon}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-text truncate">{title}</h3>
                {subtitle && <p className="text-sm text-text-2 mt-0.5">{subtitle}</p>}
              </div>
              <div className="flex items-center gap-1">
                {headerExtra}
                <button
                  onClick={onClose}
                  className="p-1.5 rounded-lg text-text-2 hover:bg-surface-2 transition-colors"
                  aria-label="Đóng"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5">{children}</div>

            {footer && <div className="p-4 border-t border-border bg-surface-2/40">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
