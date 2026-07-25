import { useEffect, useRef, useState } from 'react';
import { motion, useInView } from 'framer-motion';

interface CircularProgressProps {
  percentage: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  showLabel?: boolean;
  className?: string;
  animated?: boolean;
  animate?: boolean;
}

// Counter animation hook for smooth number transitions
function useAnimatedCounter(target: number, duration = 800, enabled = true) {
  const [value, setValue] = useState(target);
  const prevTargetRef = useRef(target);

  useEffect(() => {
    if (!enabled) {
      prevTargetRef.current = target;
      return;
    }

    const from = prevTargetRef.current;
    prevTargetRef.current = target;
    
    if (from === target) return;

    let start: number | null = null;
    
    const step = (timestamp: number) => {
      if (!start) start = timestamp;
      const elapsed = timestamp - start;
      const progress = Math.min(elapsed / duration, 1);
      // Ease out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(from + (target - from) * eased);
      setValue(current);
      
      if (progress < 1) {
        requestAnimationFrame(step);
      }
    };

    requestAnimationFrame(step);
  }, [target, duration, enabled]);

  return enabled ? value : target;
}

export function CircularProgress({
  percentage,
  size = 120,
  strokeWidth = 6,
  color = '#C9A84C',
  showLabel = true,
  className = '',
  animated = true,
  animate = true,
}: CircularProgressProps) {
  const ref = useRef<SVGSVGElement>(null);
  const isInView = useInView(ref, { once: true, margin: '-50px' });
  // Use counter animation for smooth number transitions (500ms as requested)
  const displayValue = useAnimatedCounter(percentage, 500, animated && animate);

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;

  const targetOffset = circumference - (percentage / 100) * circumference;
  const animatedOffset = (isInView && animate) ? targetOffset : circumference;

  return (
    <div className={`relative inline-flex items-center justify-center ${className}`}>
      <svg
        ref={ref}
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
      >
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="rgba(201,168,76,0.12)"
          strokeWidth={strokeWidth}
        />
        <motion.circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: animatedOffset }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
          style={{ filter: `drop-shadow(0 0 6px ${color}60)` }}
        />
      </svg>
      {showLabel && (
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-light text-gold-400 tabular-nums leading-none">
            {displayValue}
          </span>
          <span className="text-[10px] uppercase tracking-[0.2em] text-neutral-500 mt-0.5">
            %
          </span>
        </div>
      )}
    </div>
  );
}
