import { Plus, TrendingUp, CircleCheck as CheckCircle2, Clock, Zap, LogOut, User, ChevronDown, Settings } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { type Project, type Category } from '../types';
import { ProjectCard } from '../components/ProjectCard';
import { ScrollReveal } from '../components/ScrollReveal';
import { MagneticButton } from '../components/MagneticButton';
import { CircularProgress } from '../components/CircularProgress';
import { LinearProgress } from '../components/LinearProgress';
import { ProjectCreationModal } from '../components/ProjectCreationModal';
import { ProfileUpdateModal } from '../components/ProfileUpdateModal';
import { WelcomeModal } from '../components/WelcomeModal';
import { useState, useEffect, useRef } from 'react';
import { createProject, fetchProjects, updateProject, fetchMessages, fetchTaskComments } from '../lib/api';
import { calculateNestedProgress, normalizeTaskWeightages } from '../lib/projectUtils';
import { getUser, clearAuth, completeOnboarding, setUser as persistUser } from '../lib/auth.ts';

const MotionLink = motion.create(Link);

type ProjectFormTask = { name: string; weightage: number };
type ProjectFormCategory = { name: string; tasks: ProjectFormTask[] };
type ProjectFormData = {
  name: string;
  description: string;
  clientName: string;
  budget: string;
  accentColor: string;
  categories: ProjectFormCategory[];
};

export function Dashboard() {
  const navigate = useNavigate();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [user, setUser] = useState(getUser());
  const [projectNotifications, setProjectNotifications] = useState<Record<string, boolean>>({});
  const [showOnboarding, setShowOnboarding] = useState(false);
  const lastSeenCounts = useRef<Record<string, { messages: number; comments: number }>>({});
  const initializedRef = useRef(false);

  useEffect(() => {
    if (user && !user.hasSeenOnboarding) {
      const localLock = localStorage.getItem(`onboarding_seen_${user.id}`);
      if (!localLock) {
        setShowOnboarding(true);
      }
    }
  }, [user]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const data = await fetchProjects();
        if (mounted) setProjects(Array.isArray(data) ? data : []);
      } catch (error) {
        console.error('Failed to load projects', error);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  // Poll for notifications on projects
  useEffect(() => {
    if (projects.length === 0) return;
    let mounted = true;

    const checkNotifications = async () => {
      const activeProjects = projects.filter((p) => (p.status ?? 'active') === 'active');
      const newNotifications: Record<string, boolean> = {};

      for (const project of activeProjects) {
        try {
          // Check messages
          const messages = await fetchMessages(project.id);
          if (!mounted) return;
          const msgCount = messages.length;
          const prevMsgCount = lastSeenCounts.current[project.id]?.messages ?? msgCount;

          if (msgCount > prevMsgCount) {
            newNotifications[project.id] = true;
          }

          // Check task comments
          const allTaskIds = project.categories.flatMap((cat) =>
            cat.tasks.map((t) => t.id!).filter(Boolean)
          );

          let totalComments = 0;
          for (const taskId of allTaskIds.slice(0, 10)) {
            try {
              const comments = await fetchTaskComments(taskId);
              totalComments += comments.length;
            } catch {
              // Skip failed requests
            }
          }

          const prevCommentCount = lastSeenCounts.current[project.id]?.comments ?? totalComments;
          if (totalComments > prevCommentCount) {
            newNotifications[project.id] = true;
          }

          // Update seen counts
          lastSeenCounts.current[project.id] = {
            messages: msgCount,
            comments: totalComments,
          };
        } catch (error) {
          console.error('Failed to check notifications for project:', project.id, error);
        }
      }

      if (mounted) {
        setProjectNotifications((prev) => ({ ...prev, ...newNotifications }));
      }
    };

    // Initialize on first load
    if (!initializedRef.current) {
      const initSeenCounts = async () => {
        const activeProjects = projects.filter((p) => (p.status ?? 'active') === 'active');

        for (const project of activeProjects) {
          try {
            const messages = await fetchMessages(project.id);
            const allTaskIds = project.categories.flatMap((cat) =>
              cat.tasks.map((t) => t.id!).filter(Boolean)
            );

            let totalComments = 0;
            for (const taskId of allTaskIds.slice(0, 10)) {
              try {
                const comments = await fetchTaskComments(taskId);
                totalComments += comments.length;
              } catch {
                // Skip failed requests
              }
            }

            lastSeenCounts.current[project.id] = {
              messages: messages.length,
              comments: totalComments,
            };
          } catch {
            // Skip failed requests
          }
        }

        initializedRef.current = true;
      };

      initSeenCounts().then(() => {
        if (mounted) checkNotifications();
      });
    } else {
      checkNotifications();
    }

    const interval = setInterval(checkNotifications, 10000);

    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, [projects]);

  const activeProjects = projects.filter((project) => (project.status ?? 'active') === 'active');
  const totalProjects = activeProjects.length;
  const avgCompletion = totalProjects > 0
    ? Math.round(activeProjects.reduce((sum, p) => sum + calculateNestedProgress(p), 0) / totalProjects)
    : 0;
  const completedProjects = activeProjects.filter((p) => p.totalProgress === 100).length;
  const inProgress = activeProjects.filter((p) => p.totalProgress > 0 && p.totalProgress < 100).length;

  const handleProjectSubmit = async (projectData: ProjectFormData) => {
    const payload = {
      name: projectData.name,
      clientName: projectData.clientName,
      totalBudget: projectData.budget ? `Rs. ${projectData.budget}` : 'TBD',
      color: projectData.accentColor || '#C9A84C',
      description: projectData.description,
      categories: projectData.categories
        .map((cat: ProjectFormCategory) => ({
          name: cat.name,
          color: projectData.accentColor || '#C9A84C',
          contributionWeight: 1,
          tasks: normalizeTaskWeightages(
            cat.tasks
              .filter((t: ProjectFormTask) => t.name.trim() !== '')
              .map((t: ProjectFormTask) => ({
                taskName: t.name,
                weightage: t.weightage,
                isCompleted: false,
              }))
          ),
        }))
        .filter((cat: Category) => cat.name.trim() !== '' || cat.tasks.length > 0),
    };

    try {
      const created = await createProject(payload);
      created.totalProgress = calculateNestedProgress(created);
      setProjects((prev) => [created, ...prev]);
    } catch (error) {
      console.error('Failed to create project', error);
    }
  };

  const handleMoveProjectToTrash = async (projectId: string) => {
    try {
      await updateProject(projectId, { status: 'deleted' });
      setProjects((prev) =>
        prev.map((project) =>
          project.id === projectId ? { ...project, status: 'deleted' as const } : project
        )
      );
    } catch (error) {
      console.error('Failed to move project to trash', error);
    }
  };

  const handleLogout = () => {
    clearAuth();
    navigate('/login');
  };

  const handleProfileUpdate = () => {
    setUser(getUser());
  };

  const handleOnboardingComplete = async () => {
    try {
      await completeOnboarding();
      persistUser({ ...user!, hasSeenOnboarding: true });
      localStorage.setItem(`onboarding_seen_${user!.id}`, 'true');
      setUser((prev) => ({ ...prev!, hasSeenOnboarding: true }));
    } catch (error) {
      console.error('Failed to complete onboarding:', error);
    }
    setShowOnboarding(false);
  };

  const stats = [
    { label: 'Active Projects', value: totalProjects, icon: <Zap size={16} strokeWidth={1.5} />, color: '#C9A84C' },
    { label: 'Avg Completion', value: `${avgCompletion}%`, icon: <TrendingUp size={16} strokeWidth={1.5} />, color: '#4C8EC9' },
    { label: 'Completed', value: completedProjects, icon: <CheckCircle2 size={16} strokeWidth={1.5} />, color: '#4CC9A0' },
    { label: 'In Progress', value: inProgress, icon: <Clock size={16} strokeWidth={1.5} />, color: '#C97A4C' },
  ];

  return (
    <div className="min-h-screen bg-[#050505]">
      {/* Header */}
      <div className="border-b border-[#1a1a1a] sticky top-0 z-10 backdrop-blur-xl bg-[#050505]/90">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 sm:py-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-7 h-7 rounded-lg bg-[#C9A84C]/10 border border-[#C9A84C]/20 flex items-center justify-center">
              <div className="w-2 h-2 rounded-sm bg-[#C9A84C]" />
            </div>
            <span className="text-[13px] font-light tracking-[0.15em] uppercase text-neutral-300">
              Developer Dashboard
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[11px] uppercase tracking-[0.2em] text-neutral-600 hidden sm:block">
              Portfolio Overview
            </span>
            {user && (
              <div className="relative">
                <motion.button
                  onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0F0F0F] border border-[#1a1a1a] hover:border-[#2a2a2a] transition-colors duration-200"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <User size={12} className="text-neutral-600" />
                  <span className="text-[11px] text-neutral-300 hidden sm:block">
                    {user.name || 'User'}
                  </span>
                  <span className="text-[10px] text-[#C9A84C] px-2 py-0.5 rounded bg-[#C9A84C]/10">
                    {user.role}
                  </span>
                  <ChevronDown size={10} className="text-neutral-600" />
                </motion.button>

                {/* Dropdown Menu */}
                {isDropdownOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="absolute right-0 top-full mt-2 w-64 bg-[#1a1a1a] border border-[#C9A84C]/30 rounded-xl shadow-2xl overflow-hidden z-50"
                  >
                    {/* User Info Section */}
                    <div className="p-4 border-b border-[#C9A84C]/20">
                      <div className="flex items-center gap-3">
                        {/* Avatar with fallback */}
                        {user?.avatarUrl ? (
                          <img
                            src={user.avatarUrl}
                            alt="Avatar"
                            className="w-12 h-12 rounded-full object-cover border-2 border-[#C9A84C]"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-full bg-[#C9A84C]/10 border-2 border-[#C9A84C]/30 flex items-center justify-center">
                            <span className="text-[#C9A84C] font-light text-sm">
                              {user?.name?.charAt(0).toUpperCase() || user?.email?.charAt(0).toUpperCase() || 'U'}
                            </span>
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-white font-light truncate">
                            {user?.name || 'User'}
                          </p>
                          <p className="text-[11px] text-neutral-500 truncate">
                            {user?.email}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Menu Items */}
                    <div className="p-2">
                      <button
                        onClick={() => {
                          setIsDropdownOpen(false);
                          setIsProfileModalOpen(true);
                        }}
                        className="w-full flex items-center gap-3 px-4 py-3 text-left text-[12px] text-neutral-300 hover:bg-[#C9A84C]/10 hover:text-[#C9A84C] rounded-lg transition-colors duration-200"
                      >
                        <Settings size={14} strokeWidth={1.5} />
                        <span>Profile Settings</span>
                      </button>
                      <button
                        onClick={() => {
                          setIsDropdownOpen(false);
                          handleLogout();
                        }}
                        className="w-full flex items-center gap-3 px-4 py-3 text-left text-[12px] text-neutral-400 hover:bg-red-400/10 hover:text-red-400 rounded-lg transition-colors duration-200"
                      >
                        <LogOut size={14} strokeWidth={1.5} />
                        <span>Logout</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {/* Hero section */}
        <ScrollReveal className="mb-14">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
            <div>
              <p className="text-[11px] uppercase tracking-[0.25em] text-[#C9A84C]/80 mb-3">
                Project Portfolio
              </p>
              <h1 className="text-3xl sm:text-4xl font-extralight text-white leading-tight">
                Strategic
                <br />
                <span className="text-neutral-500">Initiatives</span>
              </h1>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <MotionLink
                to="/trash"
                className="px-4 py-3 rounded-xl border border-[#374151] text-[#94a3b8] text-[12px] uppercase tracking-[0.18em] hover:text-[#C9A84C] hover:border-[#C9A84C]/40 transition-colors duration-300"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                Trash
              </MotionLink>
              <MagneticButton
                onClick={() => setIsModalOpen(true)}
                className="flex items-center gap-2 px-5 py-3 rounded-xl bg-[#C9A84C]/10 border border-[#C9A84C]/25 text-[#C9A84C] text-[12px] uppercase tracking-[0.18em] hover:bg-[#C9A84C]/15 hover:border-[#C9A84C]/40 transition-colors duration-300 self-start sm:self-auto"
              >
                <Plus size={14} strokeWidth={1.5} />
                New Project
              </MagneticButton>
            </div>
          </div>
        </ScrollReveal>

        {/* Stats row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-12">
          {stats.map((stat, i) => (
            <ScrollReveal key={stat.label} delay={i * 0.08}>
              <motion.div
                className="bg-[#0F0F0F] border border-[#1a1a1a] rounded-xl p-4 hover:border-[#2a2a2a] transition-colors duration-300"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                <div className="flex items-center gap-2 mb-3">
                  <span style={{ color: stat.color }}>{stat.icon}</span>
                  <span className="text-[10px] uppercase tracking-[0.18em] text-neutral-600">
                    {stat.label}
                  </span>
                </div>
                <div className="text-2xl font-extralight" style={{ color: stat.color }}>
                  {stat.value}
                </div>
              </motion.div>
            </ScrollReveal>
          ))}
        </div>

        {/* Overall ring */}
        <ScrollReveal className="mb-12">
          <motion.div
            className="bg-[#0F0F0F] border border-[#1a1a1a] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-5 sm:gap-6"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <div className="sm:hidden">
              <LinearProgress percentage={avgCompletion} color="#C9A84C" heightClassName="h-2.5" />
            </div>
            <div className="hidden sm:flex flex-shrink-0">
              <CircularProgress
                percentage={avgCompletion}
                size={100}
                strokeWidth={5}
                color="#C9A84C"
                showLabel={true}
              />
            </div>
            <div>
              <h2 className="text-[15px] font-light text-neutral-200 mb-1">
                Project Completion Status
              </h2>
              <p className="text-[12px] text-neutral-500 leading-relaxed max-w-sm">
                Weighted average completion across all active strategic initiatives.
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                {activeProjects.slice(0, 4).map(p => (
                  <Link 
                    key={p.id} 
                    to={`/project/${p.id}`}
                    className="flex items-center gap-1.5 hover:opacity-80 transition-opacity"
                  >
                    <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: p.color }} />
                    <span className="text-[10px] text-neutral-600">{p.name.split(' ')[0]}</span>
                    <span className="text-[10px] text-neutral-700 tabular-nums">{p.totalProgress}%</span>
                  </Link>
                ))}
              </div>
            </div>
          </motion.div>
        </ScrollReveal>

        {/* Section label */}
        <ScrollReveal className="mb-6">
          <div className="flex items-center gap-4">
            <span className="text-[11px] uppercase tracking-[0.25em] text-neutral-600">
              All Projects
            </span>
            <div className="flex-1 h-px bg-[#1a1a1a]" />
          <span className="text-[11px] text-neutral-700 tabular-nums">{totalProjects}</span>
          </div>
        </ScrollReveal>

        {/* Project grid */}
        {activeProjects.length === 0 ? (
          <div className="rounded-2xl border border-[#1a1a1a] bg-[#0F0F0F] p-10 text-center">
            <p className="text-[#94a3b8] text-sm tracking-[0.1em] uppercase">Let's Make New Projects, Click on New Project to to Start your Journey</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {activeProjects.map((project, i) => (
              <ScrollReveal key={project.id} delay={i * 0.06}>
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setProjectNotifications((prev) => ({ ...prev, [project.id]: false }));
                    navigate(`/project/${project.id}`);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      setProjectNotifications((prev) => ({ ...prev, [project.id]: false }));
                      navigate(`/project/${project.id}`);
                    }
                  }}
                  className="block w-full text-left"
                >
                  <ProjectCard
                    project={project}
                    onTrash={handleMoveProjectToTrash}
                    hasNotifications={projectNotifications[project.id] || false}
                  />
                </div>
              </ScrollReveal>
            ))}
          </div>
        )}
      </div>
      
      {/* Project Creation Modal */}
      <ProjectCreationModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleProjectSubmit}
      />

      {/* Profile Update Modal */}
      <ProfileUpdateModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        onUpdate={handleProfileUpdate}
        totalProjects={totalProjects}
        successScore={avgCompletion}
      />

      {/* Welcome Onboarding Modal */}
      <WelcomeModal
        isOpen={showOnboarding}
        onComplete={handleOnboardingComplete}
      />
    </div>
  );
}
