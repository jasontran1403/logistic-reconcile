import { motion } from 'framer-motion';

const VARIANTS = {
  primary: 'bg-primary text-on-primary hover:bg-primary-hover',
  accent: 'bg-accent text-[#172B36] hover:bg-accent-2',
  ghost: 'bg-transparent text-text-2 hover:bg-surface-2',
  outline: 'border border-border text-text hover:bg-surface-2 bg-transparent',
  danger: 'bg-red-500 text-white hover:bg-red-600',
};

const SIZES = {
  sm: 'px-3 py-1.5 text-sm',
  md: 'px-4 py-2 text-sm',
  lg: 'px-5 py-2.5 text-base',
  icon: 'p-2',
};

export default function Button({
  children, variant = 'primary', size = 'md', className = '', ...props
}) {
  return (
    <motion.button
      whileTap={{ scale: 0.96 }}
      whileHover={{ y: -1 }}
      transition={{ type: 'spring', stiffness: 400, damping: 25 }}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-medium
        disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none
        focus-visible:ring-2 focus-visible:ring-ring/60 transition-colors
        ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...props}
    >
      {children}
    </motion.button>
  );
}
