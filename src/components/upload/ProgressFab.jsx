import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Activity, CheckCircle2, AlertCircle } from 'lucide-react';
import ProgressModal from './ProgressModal';
import { useUploadStore } from '../../store/uploadStore';
import { clampPercent } from '../../lib/format';

/**
 * Nut tien do - KHONG keo-tha, do page dat trong dock co dinh (bottom-right).
 * Chi hien khi co phien upload (dang chay hoac vua xong chua dismiss).
 */
export default function ProgressFab() {
  const [open, setOpen] = useState(false);
  const s = useUploadStore();
  const running = ['preparing', 'uploading', 'committing'].includes(s.phase);

  if (!s.active) return <ProgressModal open={open} onClose={() => setOpen(false)} />;

  const R = 26, C = 2 * Math.PI * R;
  const pct = clampPercent(s.overallPercent);
  const ringColor = s.phase === 'error' ? '#ef4444' : s.phase === 'done' ? '#22c55e' : 'var(--accent)';

  return (
    <>
      <motion.button
        initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        onClick={() => setOpen(true)}
        className="relative w-14 h-14 grid place-items-center" aria-label="Tiến trình upload">
        <svg className="absolute inset-0 -rotate-90" width="56" height="56" viewBox="0 0 56 56">
          <circle cx="28" cy="28" r={R} fill="var(--surface)" stroke="var(--border)" strokeWidth="4" />
          <motion.circle
            cx="28" cy="28" r={R} fill="none" stroke={ringColor} strokeWidth="4" strokeLinecap="round"
            strokeDasharray={C}
            animate={{ strokeDashoffset: C - (pct / 100) * C }}
            transition={{ type: 'spring', stiffness: 100, damping: 20 }}
          />
        </svg>
        <span className="relative text-primary">
          {s.phase === 'done' ? <CheckCircle2 size={20} className="text-green-500" />
            : s.phase === 'error' ? <AlertCircle size={20} className="text-red-500" />
            : <motion.span animate={running ? { scale: [1, 1.15, 1] } : {}} transition={{ repeat: Infinity, duration: 1.4 }}>
                <Activity size={20} />
              </motion.span>}
        </span>

        <AnimatePresence>
          <motion.span key="badge" initial={{ scale: 0 }} animate={{ scale: 1 }}
            className="absolute -top-1 -right-1 min-w-[22px] h-[22px] px-1 rounded-full
              bg-accent-2 text-white text-[11px] font-bold grid place-items-center shadow">
            {s.doneCount}/{s.totalCount}
          </motion.span>
        </AnimatePresence>

        {running && (
          <span className="absolute -bottom-5 left-1/2 -translate-x-1/2 text-[10px] font-semibold text-text-2 whitespace-nowrap">
            {clampPercent(s.currentPercent)}%
          </span>
        )}
      </motion.button>

      <ProgressModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}
