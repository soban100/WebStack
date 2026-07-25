import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Plus, Target, ChartBar as BarChart3, Layers } from 'lucide-react';
import type { ProjectWithStats, Task } from '../lib/supabase';
import { TaskRow } from '../components/TaskRow';
import { CircularProgress } from '../components/CircularProgress';
import { ScrollReveal } from '../components/ScrollReveal';
import { MagneticButton } from '../components/MagneticButton';

interface ProjectDetailProps {
  project: ProjectWithStats;
  tasks: Task[];
  onBack: () => void;
  onToggleTask: (taskId: string, completed: boolean) => void;
  onAddTask: () => void;
}

function useCountUp(target: number, duration = 600) {
  const [value, setValue] = useState(target);
  const prevRef = useRef(target);

  useEffect(() => {
    const from = prevRef.current;
    prevRef.current = target;
    if (from === target) return;

    let start: number | null = null;
    const step = (ts: number) => {
      if (!start) start = ts;
      const elapsed = ts - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(from + (target - from) * eased));
      if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, [target, duration]);

  return value;
}

function computeStats(tasks: Task[]) {
  if (!tasks.length) return { percentage: 0, completedWeight: 0, totalWeight: 0 };
  const totalWeight = tasks.reduce((s, t) => s + t.weight, 0);
  const completedWeight = tasks.filter(t => t.completed).reduce((s, t) => s + t.weight, 0);
  const percentage = totalWeight > 0 ? Math.round((completedWeight / totalWeight) * 100) : 0;
  return { percentage, completedWeight, totalWeight };
}

export function ProjectDetail({ project, tasks, onBack, onToggleTask, onAddTask }: ProjectDetailProps) {
  const { percentage, completedWeight, totalWeight } = computeStats(tasks);
  const displayPercentage = useCountUp(percentage);
  const completedCount = tasks.filter(t => t.completed).length;

  return (
    <div className="min-h-screen bg-neutral-950">
      {/* Sticky header */}
      <div className="border-b border-neutral-900 sticky top-0 z-10 backdrop-blur-xl bg-neutral-950/90">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center gap-4">
          <MagneticButton
            onClick={onBack}
            className="w-8 h-8 rounded-lg border border-neutral-800 flex items-center justify-center text-neutral-500 hover:text-neutral-300 hover:border-neutral-700 transition-colors duration-200"
          >
            <ArrowLeft size={15} strokeWidth={1.5} />
          </MagneticButton>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <div
                className="w-2 h-2 rounded-full flex-shrink-0"
                style={{ backgroundColor: project.color }}
              />
              <span className="text-[11px] uppercase tracking-[0.18em] text-neutral-500 truncate">
                {project.category}
              </span>
            </div>
            <h2 className="text-[14px] font-light text-neutral-200 truncate leading-tight">
              {project.title}
            </h2>
          </div>
          <MagneticButton
            onClick={onAddTask}
            className="flex items-center gap-2 px-4 py-2 rounded-lg border text-[11px] uppercase tracking-[0.18em] transition-colors duration-300"
            style={
              {
                borderColor: `${project.color}40`,
                color: project.color,
                backgroundColor: `${project.color}08`,
              } as React.CSSProperties
            }
          >
            <Plus size={13} strokeWidth={1.5} />
            <span className="hidden sm:inline">Task</span>
          </MagneticButton>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 py-10">
        {/* Hero card */}
        <ScrollReveal className="mb-10">
          <div
            className="relative rounded-2xl border p-6 sm:p-8 overflow-hidden"
            style={{
              borderColor: `${project.color}20`,
              background: `linear-gradient(135deg, ${project.color}06 0%, transparent 60%)`,
            }}
          >
            {/* Decorative ring */}
            <div
              className="absolute -top-16 -right-16 w-48 h-48 rounded-full opacity-10 pointer-events-none"
              style={{
                border: `1px solid ${project.color}`,
              }}
            />
            <div
              className="absolute -top-8 -right-8 w-32 h-32 rounded-full opacity-5 pointer-events-none"
              style={{
                border: `1px solid ${project.color}`,
              }}
            />

            <div className="flex flex-col sm:flex-row sm:items-center gap-6 sm:gap-10">
              {/* Large progress ring */}
              <div className="flex-shrink-0 relative">
                <CircularProgress
                  percentage={percentage}
                  size={140}
                  strokeWidth={6}
                  color={project.color}
                  showLabel={false}
                />
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span
                    className="text-4xl font-extralight tabular-nums"
                    style={{ color: project.color }}
                  >
                    {displayPercentage}
                  </span>
                  <span className="text-[10px] uppercase tracking-[0.2em] text-neutral-600 mt-0.5">
                    Complete
                  </span>
                </div>
              </div>

              <div className="flex-1">
                <h1 className="text-xl sm:text-2xl font-extralight text-white mb-2 leading-snug">
                  {project.title}
                </h1>
                <p className="text-[13px] text-neutral-500 leading-relaxed mb-5">
                  {project.description}
                </p>

                {/* Mini stats */}
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { icon: <Target size={13} strokeWidth={1.5} />, label: 'Tasks', value: `${completedCount}/${tasks.length}` },
                    { icon: <BarChart3 size={13} strokeWidth={1.5} />, label: 'Weight', value: `${completedWeight}/${totalWeight}` },
                    { icon: <Layers size={13} strokeWidth={1.5} />, label: 'Category', value: project.category },
                  ].map((item) => (
                    <div key={item.label} className="bg-neutral-900/50 border border-neutral-800 rounded-lg p-3">
                      <div
                        className="flex items-center gap-1.5 mb-1.5"
                        style={{ color: project.color }}
                      >
                        {item.icon}
                        <span className="text-[9px] uppercase tracking-[0.18em] text-neutral-600">
                          {item.label}
                        </span>
                      </div>
                      <span className="text-[12px] font-light text-neutral-300 tabular-nums">
                        {item.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </ScrollReveal>

        {/* Weight legend */}
        <ScrollReveal className="mb-6">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-[0.25em] text-neutral-600">
              Tasks
            </span>
            <div className="flex items-center gap-4 text-[10px] text-neutral-600">
              <span className="flex items-center gap-1.5">
                <div className="flex gap-0.5">
                  {[1,2,3,4,5,6,7,8,9,10].map(i => (
                    <div key={i} className="w-1 h-1 rounded-full bg-neutral-700" />
                  ))}
                </div>
                Weight
              </span>
              <span className="text-neutral-700">|</span>
              <span>{tasks.length} items</span>
            </div>
          </div>
        </ScrollReveal>

        {/* Task list */}
        <ScrollReveal>
          <div
            className="rounded-2xl border border-neutral-800/60 overflow-hidden"
            style={{ background: 'rgba(255,255,255,0.01)' }}
          >
            {/* Column headers */}
            <div className="flex items-center gap-4 px-5 py-3 border-b border-neutral-800/60">
              <div className="w-3.5" />
              <div className="w-5" />
              <div className="flex-1">
                <span className="text-[10px] uppercase tracking-[0.2em] text-neutral-700">
                  Task
                </span>
              </div>
              <span className="text-[10px] uppercase tracking-[0.2em] text-neutral-700 w-24 text-right">
                Weight
              </span>
              <span className="text-[10px] uppercase tracking-[0.2em] text-neutral-700 w-16 text-right hidden sm:block">
                Due
              </span>
            </div>

            {/* Tasks */}
            <AnimatePresence initial={false}>
              {tasks.length === 0 ? (
                <div className="py-16 text-center">
                  <p className="text-[12px] text-neutral-600 mb-4">No tasks yet</p>
                  <MagneticButton
                    onClick={onAddTask}
                    className="px-4 py-2 rounded-lg border border-neutral-800 text-[11px] text-neutral-500 hover:text-neutral-300 transition-colors duration-200"
                  >
                    Add your first task
                  </MagneticButton>
                </div>
              ) : (
                tasks.map((task, i) => (
                  <motion.div
                    key={task.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.3, delay: i * 0.04 }}
                    className={i < tasks.length - 1 ? 'border-b border-neutral-900' : ''}
                  >
                    <TaskRow
                      task={task}
                      onToggle={onToggleTask}
                      accentColor={project.color}
                    />
                  </motion.div>
                ))
              )}
            </AnimatePresence>
          </div>
        </ScrollReveal>

        {/* Weightage explanation */}
        {tasks.length > 0 && (
          <ScrollReveal className="mt-6" delay={0.1}>
            <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-neutral-900/30 border border-neutral-800/40">
              <BarChart3 size={13} strokeWidth={1.5} className="text-neutral-600 mt-0.5 flex-shrink-0" />
              <p className="text-[11px] text-neutral-600 leading-relaxed">
                Completion percentage is weighted — higher-value tasks contribute more to overall progress.
                Each dot represents 1 weight point.
              </p>
            </div>
          </ScrollReveal>
        )}
      </div>
    </div>
  );
}
