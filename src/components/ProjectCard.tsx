import { motion } from 'framer-motion';
import { useMemo } from 'react';
import { ArrowUpRight, Trash2 } from 'lucide-react';
import type { Project } from '../types';
import { CircularProgress } from './CircularProgress';
import { calculateNestedProgress } from '../lib/projectUtils';

interface ProjectCardProps {
  project: Project;
  onTrash?: (projectId: string) => void;
  hasNotifications?: boolean;
}

export function ProjectCard({ project, onTrash, hasNotifications }: ProjectCardProps) {
  const totalTasks = useMemo(() => 
    project.categories.reduce((acc, cat) => acc + cat.tasks.length, 0),
    [project.categories]
  );
  const completedTasks = useMemo(() =>
    project.categories.reduce(
      (acc, cat) => acc + cat.tasks.filter(t => t.isCompleted).length,
      0
    ),
    [project.categories]
  );
  const dynamicProgress = useMemo(() => 
    calculateNestedProgress(project),
    [project]
  );

  return (
    <motion.div
      className="group relative bg-[#0F0F0F] border border-[#1a1a1a] rounded-2xl p-6 cursor-pointer overflow-hidden transition-colors duration-300"
      whileHover={{ y: -2, scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
      style={
        {
          '--card-color': project.color,
        } as React.CSSProperties
      }
    >
      {/* Accent color border on hover - replaces box-shadow */}
      <motion.div
        className="pointer-events-none absolute inset-0 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-300"
        style={{
          border: `1.5px solid ${project.color}`,
        }}
      />

      {/* Subtle gradient fill */}
      <div
        className="pointer-events-none absolute inset-0 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-500"
        style={{
          background: `radial-gradient(ellipse at top left, ${project.color}06 0%, transparent 60%)`,
        }}
      />

      {/* Header */}
      <div className="relative flex items-start justify-between mb-6">
        <div className="flex items-center gap-2">
          <div
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: project.color }}
          />
          <span className="text-[11px] uppercase tracking-[0.18em] text-neutral-500 font-medium">
            {project.categories[0]?.name || 'General'}
          </span>
          {hasNotifications && (
            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
          )}
        </div>
        <motion.div
          className="text-neutral-600 group-hover:text-[#C9A84C] transition-colors duration-300"
          whileHover={{ x: 2, y: -2 }}
        >
          <ArrowUpRight size={16} strokeWidth={1.5} />
        </motion.div>
      </div>

      {/* Title + Description */}
      <div className="relative mb-6">
        <h3 className="text-[15px] font-light text-neutral-100 leading-snug mb-1.5 group-hover:text-white transition-colors duration-300">
          {project.name}
        </h3>
        <p className="text-[12px] text-neutral-500 leading-relaxed line-clamp-2">
          {project.description}
        </p>
      </div>

      {/* Client & Budget Row */}
      <div className="relative flex items-center gap-4 mb-4 text-[11px] text-neutral-600">
        <span>{project.clientName}</span>
        <span className="text-neutral-700">|</span>
        <span className="text-[#C9A84C]">{project.totalBudget}</span>
      </div>

      {/* Progress row */}
      <div className="relative flex items-center justify-between gap-4">
        <div className="flex-1">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] uppercase tracking-[0.15em] text-neutral-600">
              Progress
            </span>
            <span className="text-[11px] text-neutral-500 tabular-nums">
              {completedTasks}/{totalTasks} tasks
            </span>
          </div>
          <div className="h-1.5 bg-[#1a1a1a] w-full relative overflow-hidden rounded-full">
            <motion.div
              className="absolute left-0 top-0 h-full rounded-full"
              style={{ backgroundColor: project.color }}
              initial={{ width: 0 }}
              whileInView={{ width: `${dynamicProgress}%` }}
              viewport={{ once: true }}
              transition={{ duration: 1.2, ease: [0.25, 0.1, 0.25, 1], delay: 0.2 }}
            />
          </div>
        </div>
        <div className="hidden sm:flex flex-shrink-0">
          <CircularProgress
            percentage={dynamicProgress}
            size={72}
            strokeWidth={4}
            color={project.color}
            showLabel={true}
          />
        </div>
      </div>

      {onTrash && (
        <motion.button
          type="button"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onTrash(project.id);
          }}
          className="absolute bottom-4 right-4 p-1.5 rounded-md text-neutral-600 hover:text-red-400 hover:bg-red-500/10 transition-colors"
          aria-label={`Move ${project.name} to trash`}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
        >
          <Trash2 size={14} strokeWidth={1.5} />
        </motion.button>
      )}
    </motion.div>
  );
}
