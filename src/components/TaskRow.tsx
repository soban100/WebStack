import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { GripVertical, Calendar } from 'lucide-react';
import type { Task } from '../lib/supabase';

interface TaskRowProps {
  task: Task;
  onToggle: (id: string, completed: boolean) => void;
  accentColor?: string;
}

export function TaskRow({ task, onToggle, accentColor = '#C9A84C' }: TaskRowProps) {
  const [hovered, setHovered] = useState(false);

  const handleToggle = () => {
    onToggle(task.id, !task.completed);
  };

  const weightDots = Array.from({ length: 10 }, (_, i) => i < task.weight);

  return (
    <motion.div
      className="group relative flex items-center gap-4 px-5 py-4 rounded-xl border border-transparent transition-colors duration-200"
      style={{
        backgroundColor: hovered ? 'rgba(255,255,255,0.02)' : 'transparent',
        borderColor: hovered ? 'rgba(255,255,255,0.06)' : 'transparent',
      }}
      onHoverStart={() => setHovered(true)}
      onHoverEnd={() => setHovered(false)}
      layout
    >
      {/* Drag handle */}
      <div className="text-neutral-700 group-hover:text-neutral-500 transition-colors duration-200 cursor-grab flex-shrink-0">
        <GripVertical size={14} strokeWidth={1.5} />
      </div>

      {/* Custom checkbox */}
      <button
        onClick={handleToggle}
        className="flex-shrink-0 w-5 h-5 rounded-full border flex items-center justify-center transition-all duration-300 focus:outline-none"
        style={{
          borderColor: task.completed ? accentColor : 'rgba(255,255,255,0.15)',
          backgroundColor: task.completed ? `${accentColor}20` : 'transparent',
        }}
      >
        <AnimatePresence>
          {task.completed && (
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0 }}
              transition={{ type: 'spring', stiffness: 500, damping: 25 }}
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: accentColor }}
            />
          )}
        </AnimatePresence>
      </button>

      {/* Title with strikethrough */}
      <div className="flex-1 min-w-0 relative">
        <div className="relative inline-block max-w-full">
          <span
            className="text-[13px] leading-snug transition-colors duration-300"
            style={{ color: task.completed ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.8)' }}
          >
            {task.title}
          </span>
          <AnimatePresence>
            {task.completed && (
              <motion.div
                className="absolute top-1/2 left-0 h-px -translate-y-1/2"
                style={{ backgroundColor: `${accentColor}60` }}
                initial={{ width: 0 }}
                animate={{ width: '100%' }}
                exit={{ width: 0 }}
                transition={{ duration: 0.4, ease: [0.25, 0.1, 0.25, 1] }}
              />
            )}
          </AnimatePresence>
        </div>
        {task.description && (
          <p className="text-[11px] text-neutral-600 mt-0.5 truncate">{task.description}</p>
        )}
      </div>

      {/* Weight indicator */}
      <div className="flex-shrink-0 flex items-center gap-0.5">
        {weightDots.map((filled, i) => (
          <div
            key={i}
            className="w-1 h-1 rounded-full transition-colors duration-200"
            style={{
              backgroundColor: filled
                ? task.completed
                  ? `${accentColor}40`
                  : accentColor
                : 'rgba(255,255,255,0.08)',
            }}
          />
        ))}
        <span className="text-[10px] text-neutral-600 ml-1.5 tabular-nums">{task.weight}</span>
      </div>

      {/* Due date */}
      {task.due_date && (
        <div className="flex-shrink-0 flex items-center gap-1 text-neutral-600">
          <Calendar size={11} strokeWidth={1.5} />
          <span className="text-[10px] tabular-nums">
            {new Date(task.due_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
          </span>
        </div>
      )}
    </motion.div>
  );
}
