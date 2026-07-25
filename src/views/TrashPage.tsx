import { ArrowLeft, RotateCcw, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useEffect, useMemo, useState } from 'react';
import type { Project } from '../types';
import { motion } from 'framer-motion';
import { deleteProject, fetchProjects, updateProject } from '../lib/api';

const MotionLink = motion.create(Link);

export function TrashPage() {
  const [projects, setProjects] = useState<Project[]>([]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const data = await fetchProjects();
        if (mounted) setProjects(data);
      } catch (error) {
        console.error('Failed to fetch projects for trash', error);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const deletedProjects = useMemo(
    () => projects.filter((project) => (project.status ?? 'active') === 'deleted'),
    [projects]
  );

  const restoreProject = async (projectId: string) => {
    try {
      await updateProject(projectId, { status: 'active' });
      setProjects((prev) =>
        prev.map((project) => (project.id === projectId ? { ...project, status: 'active' as const } : project))
      );
    } catch (error) {
      console.error('Failed to restore project', error);
    }
  };

  const permanentlyDeleteProject = async (projectId: string) => {
    try {
      await deleteProject(projectId);
      setProjects((prev) => prev.filter((project) => project.id !== projectId));
    } catch (error) {
      console.error('Failed to remove project from trash list', error);
    }
  };

  return (
    <div className="min-h-screen bg-[#050505] text-white">
      <div className="border-b border-[#1a1a1a] sticky top-0 z-10 backdrop-blur-xl bg-[#050505]/90">
        <div className="max-w-6xl mx-auto px-6 py-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <MotionLink
              to="/"
              className="w-8 h-8 rounded-lg border border-[#374151] flex items-center justify-center text-[#94a3b8] hover:text-[#C9A84C] hover:border-[#C9A84C]/40 transition-colors"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              <ArrowLeft size={14} strokeWidth={1.5} />
            </MotionLink>
            <span className="text-[13px] font-light tracking-[0.2em] uppercase text-[#C9A84C]">Recycle Bin</span>
          </div>
          <span className="text-[11px] text-neutral-600">{deletedProjects.length} projects</span>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-10">
        {deletedProjects.length === 0 ? (
          <div className="rounded-2xl border border-[#1a1a1a] bg-[#0F0F0F] p-8 text-center">
            <p className="text-[#94a3b8] text-sm tracking-[0.1em] uppercase">No projects in the void.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {deletedProjects.map((project) => (
              <motion.div
                key={project.id}
                className="rounded-2xl border border-[#1a1a1a] bg-[#0F0F0F] p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                <div>
                  <p className="text-[15px] text-neutral-200">{project.name}</p>
                  <p className="text-[12px] text-neutral-600">{project.clientName}</p>
                </div>
                <div className="flex items-center gap-2">
                  <motion.button
                    type="button"
                    onClick={() => restoreProject(project.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#C9A84C]/35 text-[#C9A84C] text-xs uppercase tracking-[0.15em] hover:bg-[#C9A84C]/10 transition-colors"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    <RotateCcw size={12} strokeWidth={1.5} />
                    Restore
                  </motion.button>
                  <motion.button
                    type="button"
                    onClick={() => permanentlyDeleteProject(project.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-500/35 text-red-400 text-xs uppercase tracking-[0.15em] hover:bg-red-500/10 transition-colors"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    <Trash2 size={12} strokeWidth={1.5} />
                    Delete Forever
                  </motion.button>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

