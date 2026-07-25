import { useParams, useNavigate, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, DollarSign, User, Layers, CheckCircle2, Pencil, Trash2, X, Plus, Copy, Check, MessageSquare, ShieldCheck } from 'lucide-react';
import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import type { Project, Task } from '../types';
import { CircularProgress } from '../components/CircularProgress';
import { LinearProgress } from '../components/LinearProgress';
import { FloatingChat } from '../components/FloatingChat';
import { TaskChatDrawer } from '../components/TaskChatDrawer';
import { fetchMessages, fetchProjectById, sendMessage, updateProject, updateTask, toggleClientCanComplete } from '../lib/api';
import { socket } from '../lib/socket';
import { calculateNestedProgress, normalizeTaskWeightages } from '../lib/projectUtils';

type TaskWithId = Task & { uniqueId: string };
type CategoryState = {
  id: string;
  name: string;
  color: string;
  contributionWeight: number;
  tasks: TaskWithId[];
};

type EditableTask = {
  uniqueId: string;
  taskName: string;
  weightage: number;
};

function mapProjectToCategoryState(project: Project): CategoryState[] {
  if (!project.categories || !Array.isArray(project.categories)) {
    console.warn('Project categories is undefined or not an array:', project);
    return [];
  }
  return project.categories.map((category, categoryIndex) => ({
    id: category.id || `category-${categoryIndex}-${category.name}`,
    name: category.name,
    color: category.color,
    contributionWeight: category.contributionWeight ?? 1,
    tasks: (category.tasks || []).map((task, taskIndex) => ({
      ...task,
      uniqueId: task.id || `${category.name}-${taskIndex}-${task.taskName}`,
    })),
  }));
}

// Animation variants
const fadeIn = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.5, ease: [0.25, 0.1, 0.25, 1] }
};

const staggerContainer = {
  animate: {
    transition: {
      staggerChildren: 0.1
    }
  }
};

interface TaskRowProps {
  task: TaskWithId;
  taskIndex: number;
  categoryId: string;
  accentColor: string;
  onToggle: (categoryId: string, taskIndex: number) => void;
  onViewChat: (taskId: string, taskName: string) => void;
  onToggleClientComplete: (taskId: string) => void;
}

function TaskRow({ task, taskIndex, categoryId, accentColor, onToggle, onViewChat, onToggleClientComplete }: TaskRowProps) {
  const handleClick = () => {
    onToggle(categoryId, taskIndex);
  };

  const handleViewChat = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (task.id && !task.id.startsWith('task-')) onViewChat(task.id, task.taskName);
  };

  const handleClientCompleteToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (task.id && !task.id.startsWith('task-')) onToggleClientComplete(task.id);
  };

  return (
    <div 
      onClick={handleClick}
      className="flex flex-wrap items-center gap-2 sm:gap-4 py-3 px-4 border-b border-[#1a1a1a] last:border-b-0 group hover:bg-[#0a0a0a] transition-colors duration-200 cursor-pointer"
    >
      {/* Interactive Checkbox */}
      <motion.div 
        className="w-5 h-5 rounded-full border flex items-center justify-center flex-shrink-0 transition-all duration-300"
        style={{ 
          borderColor: task.isCompleted ? accentColor : 'rgba(255,255,255,0.15)',
          backgroundColor: task.isCompleted ? `${accentColor}20` : 'transparent'
        }}
        whileTap={{ scale: 0.9 }}
      >
        <AnimatePresence>
          {task.isCompleted && (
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
      </motion.div>

      {/* Task name */}
      <div className="flex-1 min-w-[120px] flex items-center gap-2">
        <motion.span
          className="text-[13px] transition-colors duration-300"
          style={{
            color: task.isCompleted ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.85)',
          }}
          animate={{
            textDecoration: task.isCompleted ? 'line-through' : 'none'
          }}
        >
          {task.taskName}
        </motion.span>
        {task.clientCanComplete && (
          <span className="px-2 py-0.5 rounded-full text-[9px] uppercase tracking-wider flex-shrink-0"
            style={{ backgroundColor: `${accentColor}33`, borderColor: `${accentColor}66`, color: accentColor }}>
            Client
          </span>
        )}
      </div>

      {/* Weightage indicator */}
      <div className="flex items-center gap-1.5 flex-shrink-0">
        <div className="flex gap-0.5">
          {Array.from({ length: 10 }, (_, i) => (
            <motion.div
              key={i}
              className="w-1 h-1 rounded-full"
              style={{
                backgroundColor: i < Math.ceil(task.weightage / 10)
                  ? task.isCompleted
                    ? `${accentColor}40`
                    : accentColor
                  : 'rgba(255,255,255,0.08)'
              }}
              initial={false}
              animate={{
                scale: task.isCompleted && i < Math.ceil(task.weightage / 10) ? [1, 1.2, 1] : 1,
              }}
              transition={{ duration: 0.3 }}
            />
          ))}
        </div>
        <span className="text-[10px] text-neutral-600 tabular-nums ml-1">{task.weightage}%</span>
      </div>

      {/* Chat controls */}
      <div className="flex items-center gap-2 flex-shrink-0">
        <button
          onClick={handleClientCompleteToggle}
          className="p-1.5 rounded-lg hover:bg-[#0F0F0F] transition-colors group/toggle"
          title="Allow Client to Complete Task"
        >
          {task.clientCanComplete ? (
            <ShieldCheck size={16} style={{ color: accentColor }} />
          ) : (
            <ShieldCheck size={16} className="text-neutral-600 group-hover/toggle:text-neutral-400" />
          )}
        </button>
        <button
          onClick={handleViewChat}
          className="p-1.5 rounded-lg hover:bg-[#0F0F0F] transition-colors"
          title="View chat"
        >
          <MessageSquare size={16} className="text-neutral-600 hover:accent-txt" />
        </button>
      </div>

      {/* Status indicator */}
      <div className="flex-shrink-0">
        <AnimatePresence mode="wait">
          {task.isCompleted ? (
            <motion.div
              key="completed"
              initial={{ scale: 0, rotate: -180 }}
              animate={{ scale: 1, rotate: 0 }}
              exit={{ scale: 0, rotate: 180 }}
              transition={{ type: 'spring', stiffness: 300, damping: 20 }}
            >
              <CheckCircle2 size={14} strokeWidth={1.5} style={{ color: accentColor }} />
            </motion.div>
          ) : (
            <motion.div 
              key="pending"
              className="w-3.5 h-3.5 rounded-full border border-neutral-700"
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0 }}
            />
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

interface CategoryCardProps {
  category: CategoryState;
  onToggleTask: (categoryId: string, taskIndex: number) => void;
  onEdit: (category: CategoryState) => void;
  onViewChat: (taskId: string, taskName: string) => void;
  onToggleClientComplete: (taskId: string) => void;
}

function CategoryCard({ category, onToggleTask, onEdit, onViewChat, onToggleClientComplete }: CategoryCardProps) {
  const completedTasks = category.tasks.filter(t => t.isCompleted).length;
  const totalTasks = category.tasks.length;
  
  // Calculate weighted progress for this category
  const totalWeight = category.tasks.reduce((sum, t) => sum + t.weightage, 0);
  const completedWeight = category.tasks.filter(t => t.isCompleted).reduce((sum, t) => sum + t.weightage, 0);
  const categoryProgress = totalWeight > 0 ? Math.round((completedWeight / totalWeight) * 100) : 0;

  return (
    <motion.div 
      className="bg-[#0F0F0F] rounded-xl overflow-hidden border border-[#1a1a1a] hover:border-[#2a2a2a] transition-colors duration-300"
      variants={fadeIn}
      layout
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
    >
      {/* Category Header */}
      <div className="px-5 py-4 border-b border-[#1a1a1a] flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div 
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: category.color }}
          />
          <span className="text-[12px] uppercase tracking-[0.18em] text-neutral-400">
            {category.name}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onEdit(category)}
            className="p-1 rounded text-neutral-600 hover:accent-txt hover:accent-bg transition-colors"
            aria-label={`Edit ${category.name}`}
          >
            <Pencil size={12} strokeWidth={1.5} />
          </button>
          <span className="text-[10px] text-neutral-600">
            {completedTasks}/{totalTasks} tasks
          </span>
          <motion.span 
            className="text-[11px] tabular-nums"
            style={{ color: category.color }}
            key={categoryProgress}
            initial={{ scale: 1.2, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 400, damping: 25 }}
          >
            {categoryProgress}%
          </motion.span>
        </div>
      </div>

      {/* Tasks List */}
      <div className="px-1">
        <AnimatePresence mode="popLayout">
          {category.tasks.map((task, index) => (
            <motion.div
              key={task.uniqueId}
              layout
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2, delay: index * 0.03 }}
            >
              <TaskRow
                task={task}
                taskIndex={index}
                categoryId={category.id}
                accentColor={category.color}
                onToggle={onToggleTask}
                onViewChat={onViewChat}
                onToggleClientComplete={onToggleClientComplete}
              />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

export function ProjectDetailPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();

  const [project, setProject] = useState<Project | undefined>();
  const [categoryStates, setCategoryStates] = useState<CategoryState[]>([]);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editCategoryName, setEditCategoryName] = useState('');
  const [editCategoryWeight, setEditCategoryWeight] = useState(1);
  const [editTasks, setEditTasks] = useState<EditableTask[]>([]);
  const [isLinkCopied, setIsLinkCopied] = useState(false);
  const [isHydrating, setIsHydrating] = useState(true);
  const [chatDrawerOpen, setChatDrawerOpen] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string>('');
  const [selectedTaskName, setSelectedTaskName] = useState<string>('');
  const debounceTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const hasLoadedInitialData = useRef(false);

  useEffect(() => {
    if (!projectId) return;
    console.log('ProjectDetailPage useEffect - projectId from URL:', projectId);
    console.log('projectId type:', typeof projectId);
    console.log('projectId trimmed:', projectId.trim());
    console.log('projectId length:', projectId.length);
    let mounted = true;
    (async () => {
      try {
        const current = await fetchProjectById(projectId);
        console.log('Project fetched from API:', current);
        console.log('Project categories:', current?.categories);
        if (!mounted) return;
        if (!current || (current.status ?? 'active') === 'deleted') {
          setProject(undefined);
          return;
        }
        setProject(current);
        setCategoryStates(mapProjectToCategoryState(current));
        hasLoadedInitialData.current = true;
      } catch (error) {
        console.error('Failed to load project details', error);
        if (mounted) setProject(undefined);
      } finally {
        if (mounted) setIsHydrating(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [projectId]);

  useEffect(() => {
    return () => {
      Object.values(debounceTimers.current).forEach(clearTimeout);
    };
  }, []);

  useEffect(() => {
    if (!projectId || categoryStates.length === 0 || isHydrating) return;

    if (hasLoadedInitialData.current) {
      hasLoadedInitialData.current = false;
      return;
    }

    const updatedCategories = categoryStates.map((category) => ({
      id: category.id,
      name: category.name,
      color: category.color,
      contributionWeight: category.contributionWeight,
      tasks: category.tasks.map((task) => ({
        id: task.id,
        taskName: task.taskName,
        weightage: task.weightage,
        isCompleted: task.isCompleted,
      })),
    }));

    const persistProject = async () => {
      setProject((prev) =>
        prev
          ? {
              ...prev,
              categories: updatedCategories.map((category) => ({
                ...category,
                tasks: normalizeTaskWeightages(category.tasks),
              })),
              totalProgress: calculateNestedProgress({ ...prev, categories: updatedCategories }),
            }
          : prev
      );

      try {
        await updateProject(projectId, { categories: updatedCategories });
      } catch (error) {
        console.error('Failed to persist project updates', error);
      }
    };

    void persistProject();
  }, [categoryStates, projectId, isHydrating]);

  useEffect(() => {
    if (!projectId) return;
    let mounted = true;

    socket.connect();
    socket.emit('project:join', projectId);

    const onMessage = (message: { id: string; sender: 'admin' | 'client'; text: string; timestamp: string }) => {
      if (!mounted) return;
      setProject((prev) =>
        prev
          ? {
              ...prev,
              messages: [...(prev.messages ?? []), message],
            }
          : prev
      );
    };

    socket.on('message:new', onMessage);

    (async () => {
      try {
        const messages = await fetchMessages(projectId);
        if (!mounted) return;
        setProject((prev) => (prev ? { ...prev, messages } : prev));
      } catch (error) {
        console.error('Failed to load messages', error);
      }
    })();

    return () => {
      mounted = false;
      socket.off('message:new', onMessage);
      socket.emit('project:leave', projectId);
    };
  }, [projectId]);

  const calculatedProgress = useMemo(() => {
    if (!project || categoryStates.length === 0) return 0;
    return calculateNestedProgress({
      ...project,
      categories: categoryStates.map((category) => ({
        name: category.name,
        color: category.color,
        contributionWeight: category.contributionWeight,
        tasks: category.tasks.map((task) => ({
          taskName: task.taskName,
          weightage: task.weightage,
          isCompleted: task.isCompleted,
        })),
      })),
    });
  }, [categoryStates, project]);

  // Count total and completed tasks
  const { totalTasks, completedTasks } = useMemo(() => {
    let total = 0;
    let completed = 0;
    categoryStates.forEach((category) => {
      total += category.tasks.length;
      completed += category.tasks.filter((task) => task.isCompleted).length;
    });
    return { totalTasks: total, completedTasks: completed };
  }, [categoryStates]);

  const handleToggleTask = useCallback(async (categoryId: string, taskIndex: number) => {
    let taskId: string | undefined;
    let newIsCompleted: boolean | undefined;

    setCategoryStates((prev) => {
      const nextCategories = prev.map((category) =>
        category.id === categoryId
          ? {
              ...category,
              tasks: category.tasks.map((task, index) => {
                if (index === taskIndex) {
                  taskId = task.id;
                  newIsCompleted = !task.isCompleted;
                  return { ...task, isCompleted: !task.isCompleted };
                }
                return task;
              }),
            }
          : category
      );
      return [...nextCategories];
    });

    if (taskId && newIsCompleted !== undefined && !taskId.startsWith('task-')) {
      try {
        await updateTask(taskId, { isCompleted: newIsCompleted });
      } catch (error) {
        console.error('Failed to update task:', error);
      }
    }
  }, []);

  const handleToggleClientComplete = async (taskId: string) => {
    if (taskId.startsWith('task-')) return;
    try {
      const result = await toggleClientCanComplete(taskId);
      // Update local state
      setCategoryStates((prev) =>
        prev.map((category) => ({
          ...category,
          tasks: category.tasks.map((task) =>
            task.id === taskId ? { ...task, clientCanComplete: result.client_can_complete } : task
          ),
        }))
      );
    } catch (error) {
      console.error('Failed to toggle client complete:', error);
    }
  };

  const handleViewChat = (taskId: string, taskName: string) => {
    setSelectedTaskId(taskId);
    setSelectedTaskName(taskName);
    setChatDrawerOpen(true);
  };

  const openCategoryEditor = (category: CategoryState) => {
    setEditingCategoryId(category.id);
    setEditCategoryName(category.name);
    setEditCategoryWeight(category.contributionWeight);
    setEditTasks(
      category.tasks.map((task) => ({
        uniqueId: task.uniqueId,
        taskName: task.taskName,
        weightage: task.weightage,
      }))
    );
  };

  const handleUpdateCategory = () => {
    if (!editingCategoryId) return;
    setEditingCategoryId(null);
  };

  const handleDeleteCategory = () => {
    if (!editingCategoryId) return;
    setCategoryStates((prev) => [...prev.filter((category) => category.id !== editingCategoryId)]);
    setEditingCategoryId(null);
  };

  const applyEditToCategoryState = (updater: (category: CategoryState) => CategoryState) => {
    if (!editingCategoryId) return;
    setCategoryStates((prev) =>
      prev.map((category) => (category.id === editingCategoryId ? updater({ ...category }) : category))
    );
  };

  const handleEditCategoryNameChange = (value: string) => {
    setEditCategoryName(value);
    applyEditToCategoryState((category) => ({
      ...category,
      name: value.trim() || category.name,
    }));
  };

  const handleEditCategoryWeightChange = (value: number) => {
    const normalized = Math.max(0, value || 0);
    setEditCategoryWeight(normalized);
    applyEditToCategoryState((category) => ({
      ...category,
      contributionWeight: normalized,
    }));
  };

  const handleEditTaskChange = (taskId: string, field: 'taskName' | 'weightage', value: string | number) => {
    const parsedValue = field === 'weightage' ? Number(value) || 0 : value;
    setEditTasks((prev) => prev.map((task) => (task.uniqueId === taskId ? { ...task, [field]: parsedValue } : task)));
    applyEditToCategoryState((category) => ({
      ...category,
      tasks: category.tasks.map((task) =>
        task.uniqueId === taskId ? { ...task, [field]: parsedValue } : task
      ),
    }));

    // Update task in database with debounce
    const task = categoryStates.find(c => c.id === editingCategoryId)?.tasks.find(t => t.uniqueId === taskId);
    if (task && task.id && typeof task.id === 'string' && !task.id.startsWith('task-')) {
      const debounceKey = `${task.id}-${field}`;
      
      // Clear previous timeout for this field
      if (debounceTimers.current[debounceKey]) {
        clearTimeout(debounceTimers.current[debounceKey]);
      }
      
      // Set new timeout
      debounceTimers.current[debounceKey] = setTimeout(async () => {
        try {
          if (task.id) await updateTask(task.id, { [field]: parsedValue });
        } catch (error) {
          console.error('Failed to update task:', error);
        }
      }, 500);
    }
  };

  const handleDeleteTaskFromEdit = (taskId: string) => {
    setEditTasks((prev) => [...prev.filter((task) => task.uniqueId !== taskId)]);
    applyEditToCategoryState((category) => ({
      ...category,
      tasks: category.tasks.filter((task) => task.uniqueId !== taskId),
    }));
  };

  const handleAddTaskFromEdit = () => {
    const timestamp = Date.now();
    const newTask = {
      id: `task-${timestamp}`,
      uniqueId: `task-${timestamp}`,
      taskName: '',
      weightage: 0,
    };
    setEditTasks((prev) => [
      ...prev,
      newTask,
    ]);
    applyEditToCategoryState((category) => ({
      ...category,
      tasks: [...category.tasks, { ...newTask, isCompleted: false }],
    }));
  };

  const handleSoftDeleteProject = () => {
    if (!project) return;
    void (async () => {
      try {
        await updateProject(project.id, { status: 'deleted' });
        navigate('/');
      } catch (error) {
        console.error('Failed to delete project', error);
      }
    })();
  };

  const handleAdminSendMessage = (payload: { sender: 'admin' | 'client'; text: string }) => {
    if (!projectId) return;
    void sendMessage(projectId, payload.sender, payload.text).catch((error) =>
      console.error('Failed to send admin message', error)
    );
  };

  const ghostUrl = useMemo(() => {
    const origin = window.location.origin || 'https://yourdomain.com';
    const secretId = project?.project_secret_id ?? '';
    return `${origin}/track/${secretId}`;
  }, [project?.project_secret_id]);

  const handleCopyGhostUrl = async () => {
    if (!project?.project_secret_id) return;
    try {
      await navigator.clipboard.writeText(ghostUrl);
      setIsLinkCopied(true);
      window.setTimeout(() => setIsLinkCopied(false), 1400);
    } catch {
      setIsLinkCopied(false);
    }
  };

  if (!project) {
    return (
      <div className="min-h-screen bg-[#050505] flex items-center justify-center">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center"
        >
          <div className="w-16 h-16 rounded-full bg-[#0F0F0F] border border-[#1a1a1a] flex items-center justify-center mx-auto mb-4">
            <Layers size={24} className="text-neutral-600" />
          </div>
          <h2 className="text-lg font-light text-neutral-300 mb-2">Project Not Found</h2>
          <p className="text-[12px] text-neutral-600 mb-6">The project you're looking for doesn't exist.</p>
          <button
            onClick={() => navigate('/')}
            className="px-5 py-2.5 rounded-lg bg-[#C9A84C]/10 border border-[#C9A84C]/30 text-[#C9A84C] text-[12px] uppercase tracking-[0.15em] hover:bg-[#C9A84C]/20 transition-colors duration-300"
          >
            Return to Dashboard
          </button>
        </motion.div>
      </div>
    );
  }

  const accent = project?.color || '#C9A84C';
  const r = parseInt(accent.slice(1, 3), 16);
  const g = parseInt(accent.slice(3, 5), 16);
  const b = parseInt(accent.slice(5, 7), 16);

  return (
    <motion.div 
      className="min-h-screen bg-[#050505]"
      style={{ '--accent': accent, '--accent-rgb': `${r} ${g} ${b}` } as React.CSSProperties}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5, ease: [0.25, 0.1, 0.25, 1] }}
    >
      <style>{`
        .hover\\:accent-txt:hover { color: ${accent} !important; }
        .hover\\:accent-border:hover { border-color: ${accent}66 !important; }
        .hover\\:accent-bg:hover { background-color: ${accent}1A !important; }
        .focus\\:accent-border:focus { border-color: ${accent} !important; outline: none !important; }
      `}</style>
      {/* Header */}
      <div className="border-b border-[#1a1a1a] sticky top-0 z-10 backdrop-blur-xl bg-[#050505]/90">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-3 sm:py-4 flex items-center gap-2 sm:gap-4">
          <motion.div
            className="w-8 sm:w-9 h-8 sm:h-9 rounded-lg border border-[#1a1a1a] flex items-center justify-center text-neutral-500 hover:accent-txt hover:accent-border transition-all duration-200 flex-shrink-0"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <Link to="/" aria-label="Back to home" className="w-full h-full flex items-center justify-center">
              <ArrowLeft size={14} strokeWidth={1.5} />
            </Link>
          </motion.div>
          
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 mb-0.5">
              <div 
                className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                style={{ backgroundColor: project.color }}
              />
              <span className="text-[9px] sm:text-[10px] uppercase tracking-[0.2em] text-neutral-600 truncate">
                {project.clientName}
              </span>
            </div>
            <h1 className="text-[13px] sm:text-[15px] font-light text-neutral-200 truncate">
              {project.name}
            </h1>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3 flex-shrink-0">
            <div className="flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-3 py-1 sm:py-1.5 rounded-lg bg-[#0F0F0F] border border-[#1a1a1a]">
              <DollarSign size={10} className="text-[var(--accent)]" />
              <span className="text-[9px] sm:text-[11px] text-[var(--accent)] truncate max-w-[50px] sm:max-w-none">{project.totalBudget}</span>
            </div>

            <motion.div
              className="hidden sm:flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg bg-[#0F0F0F]/55 relative transition-all"
              style={{ borderColor: `${accent}99` }}
              whileHover={{ boxShadow: `0 0 12px ${project.color}55` }}
            >
              <span className="text-[9px] sm:text-[10px] text-[#9ca3af] max-w-[80px] sm:max-w-[200px] truncate">{ghostUrl}</span>
              <motion.button
                type="button"
                onClick={handleCopyGhostUrl}
                className="p-0.5 sm:p-1 rounded hover:accent-bg transition-colors relative"
                style={{ color: accent, boxShadow: `0 0 0 rgba(0,0,0,0)` }}
                whileHover={{
                  scale: 1.02,
                  boxShadow: `0 0 10px ${accent}55`,
                }}
                whileTap={{ scale: 0.98 }}
                aria-label="Copy ghost tracking URL"
              >
                {isLinkCopied ? <Check size={12} strokeWidth={1.8} /> : <Copy size={12} strokeWidth={1.8} />}
                <AnimatePresence>
                  {isLinkCopied && (
                    <motion.span
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 6 }}
                      className="absolute -top-7 right-0 whitespace-nowrap text-[9px] px-1.5 py-0.5 rounded-md bg-[#0F0F0F]/95"
                      style={{ borderColor: `${accent}66`, color: accent }}
                    >
                      Copied!
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.button>
            </motion.div>

            <motion.button
              type="button"
              onClick={handleSoftDeleteProject}
              className="flex items-center gap-1 px-1.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-[9px] sm:text-[11px] uppercase tracking-[0.15em] text-[#ef4444] border border-[#ef4444] hover:bg-[#ef4444]/10 hover:shadow-[0_0_14px_rgba(239,68,68,0.3)] transition-all"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              <Trash2 size={10} className="sm:hidden" strokeWidth={1.5} />
              <span className="hidden sm:inline">Delete Project</span>
            </motion.button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
        {/* Hero Section */}
        <motion.div 
          className="mb-12"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1, ease: [0.25, 0.1, 0.25, 1] }}
        >
          <div 
            className="relative rounded-2xl border p-5 sm:p-8 overflow-hidden"
            style={{
              borderColor: `${project.color}20`,
              background: `linear-gradient(135deg, ${project.color}08 0%, transparent 50%)`,
            }}
          >
            {/* Decorative Elements */}
            <div 
              className="absolute -top-20 -right-20 w-64 h-64 rounded-full opacity-5 pointer-events-none"
              style={{ border: `1px solid ${project.color}` }}
            />
            <div 
              className="absolute -top-10 -right-10 w-40 h-40 rounded-full opacity-3 pointer-events-none"
              style={{ border: `1px solid ${project.color}` }}
            />

            <div className="flex flex-col md:flex-row md:items-center gap-6 md:gap-8">
              {/* Linear progress for mobile only */}
              <div className="sm:hidden w-full">
                <LinearProgress percentage={calculatedProgress} color={project.color} heightClassName="h-2.5" />
              </div>
              {/* Circular progress for tablet+ */}
              <div className="hidden sm:flex flex-shrink-0 relative">
                <div className="md:hidden">
                  <CircularProgress
                    percentage={calculatedProgress}
                    size={110}
                    strokeWidth={4}
                    color={project.color}
                    showLabel={false}
                  />
                </div>
                <div className="hidden md:block">
                  <CircularProgress
                    percentage={calculatedProgress}
                    size={160}
                    strokeWidth={4}
                    color={project.color}
                    showLabel={false}
                  />
                </div>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <motion.span 
                    className="text-5xl font-extralight tabular-nums"
                    style={{ color: project.color }}
                    key={calculatedProgress}
                    initial={{ scale: 1.1, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                  >
                    {calculatedProgress}
                  </motion.span>
                  <span className="text-[10px] uppercase tracking-[0.25em] text-neutral-600 mt-1">
                    Complete
                  </span>
                </div>
              </div>
              {/* Project Info */}
              <div className="flex-1">
                <h2 className="text-2xl sm:text-3xl font-extralight text-white mb-3 leading-tight">
                  {project.name}
                </h2>
                <p className="text-[13px] text-neutral-500 leading-relaxed mb-6 max-w-2xl">
                  {project.description}
                </p>

                {/* Stats Grid */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="bg-[#0F0F0F] border border-[#1a1a1a] rounded-lg p-3">
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <User size={11} className="text-neutral-600" />
                      <span className="text-[9px] uppercase tracking-[0.18em] text-neutral-600">Client</span>
                    </div>
                    <span className="text-[12px] font-light text-neutral-300">{project.clientName}</span>
                  </div>
                  <div className="bg-[#0F0F0F] border border-[#1a1a1a] rounded-lg p-3">
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <DollarSign size={11} style={{ color: accent }} />
                      <span className="text-[9px] uppercase tracking-[0.18em] text-neutral-600">Budget</span>
                    </div>
                    <span className="text-[12px] font-light text-neutral-300">{project.totalBudget}</span>
                  </div>
                  <div className="bg-[#0F0F0F] border border-[#1a1a1a] rounded-lg p-3">
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <Layers size={11} className="text-neutral-600" />
                      <span className="text-[9px] uppercase tracking-[0.18em] text-neutral-600">Tasks</span>
                    </div>
                    <span className="text-[12px] font-light text-neutral-300">{completedTasks}/{totalTasks}</span>
                  </div>
                  <div className="bg-[#0F0F0F] border border-[#1a1a1a] rounded-lg p-3">
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <CheckCircle2 size={11} style={{ color: project.color }} />
                      <span className="text-[9px] uppercase tracking-[0.18em] text-neutral-600">Categories</span>
                    </div>
                    <span className="text-[12px] font-light text-neutral-300">{project.categories?.length ?? 0}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Categories Section */}
        <motion.div
          variants={staggerContainer}
          initial="initial"
          animate="animate"
        >
          {/* Section Header */}
          <motion.div 
            className="flex items-center justify-between mb-6 gap-3"
            variants={fadeIn}
          >
            <div className="flex items-center gap-4">
              <span className="text-[11px] uppercase tracking-[0.25em] text-neutral-500">
                Work Categories
              </span>
              <div className="h-px w-16 bg-[#1a1a1a]" />
            </div>
            <span className="text-[11px] text-neutral-700 shrink-0">
              {totalTasks} total tasks
            </span>
          </motion.div>

          {/* Categories Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
            {categoryStates.map((category) => (
              <CategoryCard
                key={category.id}
                category={category}
                onToggleTask={handleToggleTask}
                onEdit={openCategoryEditor}
                onViewChat={handleViewChat}
                onToggleClientComplete={handleToggleClientComplete}
              />
            ))}
          </div>
        </motion.div>

        {/* Footer Note */}
        <motion.div 
          className="mt-10 pt-8 border-t border-[#1a1a1a]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.6 }}
        >
          <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-[#0F0F0F] border border-[#1a1a1a]">
            <div className="w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0" style={{ backgroundColor: accent }} />
            <p className="text-[11px] text-neutral-600 leading-relaxed">
              Progress is calculated based on task weightage. Each task contributes to the overall 
              completion percentage according to its assigned weight value.
            </p>
          </div>
        </motion.div>

        <motion.div
          className="mt-6 rounded-xl bg-[#0F0F0F] border border-[#1a1a1a] p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.7 }}
        >
          <div className="flex items-center justify-between gap-3 mb-2">
            <span className="text-[11px] uppercase tracking-[0.2em] text-[var(--accent)]">Client Messages</span>
            <span className="text-[11px] text-neutral-600">
              Share link: <span className="text-neutral-400">/track/{project.project_secret_id}</span>
            </span>
          </div>
          <p className="text-[12px] text-neutral-500">
            Live chat is available via the floating bubble for developer replies and client updates.
          </p>
        </motion.div>
      </div>

      <AnimatePresence>
        {editingCategoryId && (
          <>
            <motion.div
              className="fixed inset-0 z-40 bg-black/70 backdrop-blur-lg"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setEditingCategoryId(null)}
            />
            <motion.div
              className="fixed inset-0 z-50 flex items-center justify-center p-4"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
            >
              <div
                className="w-full max-w-xl rounded-2xl bg-[#0F0F0F]/85 backdrop-blur-lg p-6"
                style={{ borderColor: `${accent}4D` }}
                onClick={(event) => event.stopPropagation()}
              >
                <div className="flex items-center justify-between mb-5">
                  <h3 className="text-sm uppercase tracking-[0.18em]" style={{ color: accent }}>Edit Category</h3>
                  <motion.button
                    type="button"
                    className="text-neutral-500 hover:text-white transition-colors"
                    onClick={() => setEditingCategoryId(null)}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    <X size={16} strokeWidth={1.5} />
                  </motion.button>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs text-neutral-500 mb-2">Category Name</label>
                      <input
                        type="text"
                        value={editCategoryName}
                        onChange={(event) => handleEditCategoryNameChange(event.target.value)}
                        className="w-full px-3 py-2 bg-[#050505] border border-[#1a1a1a] rounded-lg text-sm text-white focus:accent-border"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-neutral-500 mb-2">Contribution Weight</label>
                      <input
                        type="number"
                        min="0"
                        value={editCategoryWeight}
                        onChange={(event) => handleEditCategoryWeightChange(Number(event.target.value))}
                        className="w-full px-3 py-2 bg-[#050505] border border-[#1a1a1a] rounded-lg text-sm text-white focus:accent-border"
                    />
                    <p className="mt-2 text-[11px] text-neutral-600">
                      Values auto-normalize across categories when calculating overall project progress.
                    </p>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="block text-xs text-neutral-500">Tasks</label>
                      <motion.button
                        type="button"
                        onClick={handleAddTaskFromEdit}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-md transition-colors"
                        style={{ color: accent, borderColor: `${accent}4D` }}
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                      >
                        <Plus size={11} strokeWidth={1.5} />
                        Add Task
                      </motion.button>
                    </div>
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {editTasks.map((task, index) => (
                        <div key={task.uniqueId} className="grid grid-cols-[1fr_84px_30px] gap-2 items-center">
                          <input
                            type="text"
                            value={task.taskName}
                            onChange={(event) => handleEditTaskChange(task.uniqueId, 'taskName', event.target.value)}
                            placeholder={`Task ${index + 1}`}
                            className="px-3 py-2 bg-[#050505] border border-[#1a1a1a] rounded-lg text-sm text-white focus:accent-border"
                          />
                          <input
                            type="number"
                            min="0"
                            value={task.weightage}
                            onChange={(event) => handleEditTaskChange(task.uniqueId, 'weightage', event.target.value)}
                            className="px-2 py-2 bg-[#050505] border border-[#1a1a1a] rounded-lg text-sm text-white text-center focus:accent-border"
                          />
                          <motion.button
                            type="button"
                            onClick={() => handleDeleteTaskFromEdit(task.uniqueId)}
                            className="text-neutral-500 hover:text-red-400 transition-colors"
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                          >
                            <Trash2 size={13} strokeWidth={1.5} />
                          </motion.button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="mt-6 flex items-center justify-between">
                  <motion.button
                    type="button"
                    onClick={handleDeleteCategory}
                    className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.15em] text-red-400 hover:text-red-300 transition-colors"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    <Trash2 size={13} strokeWidth={1.5} />
                    Delete Category
                  </motion.button>
                  <motion.button
                    type="button"
                    onClick={handleUpdateCategory}
                    className="px-4 py-2 rounded-lg text-black text-xs uppercase tracking-[0.15em] transition-colors"
                    style={{ backgroundColor: accent }}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    Save
                  </motion.button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <FloatingChat
        projectName={project.name}
        currentSender="admin"
        messages={project.messages ?? []}
        onSend={handleAdminSendMessage}
      />

      <TaskChatDrawer
        isOpen={chatDrawerOpen}
        onClose={() => setChatDrawerOpen(false)}
        taskId={selectedTaskId}
        taskName={selectedTaskName}
        clientName={project?.clientName}
      />
    </motion.div>
  );
}

export default ProjectDetailPage;
