import { motion } from 'framer-motion';

interface LinearProgressProps {
  percentage: number;
  color?: string;
  heightClassName?: string;
  showValue?: boolean;
  className?: string;
  animate?: boolean;
}

export function LinearProgress({
  percentage,
  color = '#C9A84C',
  heightClassName = 'h-2',
  showValue = true,
  className = '',
  animate = true,
}: LinearProgressProps) {
  const safePercentage = Math.max(0, Math.min(100, percentage));

  return (
    <div className={`w-full ${className}`}>
      {showValue && (
        <div className="flex items-center justify-between mb-2">
          <span className="text-[10px] uppercase tracking-[0.2em] text-neutral-500 whitespace-nowrap">Progress</span>
          <span className="text-[12px] tabular-nums whitespace-nowrap" style={{ color }}>
            {safePercentage}%
          </span>
        </div>
      )}
      <div className={`w-full rounded-full bg-[#1a1a1a] overflow-hidden ${heightClassName}`}>
        <motion.div
          className="h-full rounded-full"
          style={{ backgroundColor: color }}
          initial={{ width: 0 }}
          animate={animate ? { width: `${safePercentage}%` } : { width: `${safePercentage}%` }}
          transition={animate ? { duration: 0.8, ease: 'easeOut' } : { duration: 0 }}
        />
      </div>
    </div>
  );
}
