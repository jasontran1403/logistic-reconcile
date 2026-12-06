import { motion } from 'framer-motion';

export default function ProgressBar({ value = 0, className = '', color = 'accent' }) {
  const bg = color === 'accent' ? 'bg-accent' : color === 'primary' ? 'bg-primary' : 'bg-green-500';
  return (
    <div className={`h-2 w-full rounded-full bg-surface-2 overflow-hidden ${className}`}>
      <motion.div
        className={`h-full rounded-full ${bg}`}
        initial={{ width: 0 }}
        animate={{ width: `${Math.max(0, Math.min(100, value))}%` }}
        transition={{ type: 'spring', stiffness: 120, damping: 20 }}
      />
    </div>
  );
}
