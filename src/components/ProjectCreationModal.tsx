import { useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Plus, Trash2 } from 'lucide-react';

interface Task {
  id: string;
  name: string;
  weightage: number;
}

interface Category {
  id: string;
  name: string;
  tasks: Task[];
}

interface ProjectData {
  name: string;
  description: string;
  clientName: string;
  budget: string;
  deadline: string;
  accentColor: string;
  categories: Category[];
}

interface ProjectCreationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (projectData: ProjectData) => void;
}

export function ProjectCreationModal({ isOpen, onClose, onSubmit }: ProjectCreationModalProps) {
  const idCounterRef = useRef(0);
  const nextId = (prefix: string) => {
    idCounterRef.current += 1;
    return `${prefix}-${idCounterRef.current}`;
  };

  const [projectData, setProjectData] = useState<ProjectData>({
    name: '',
    description: '',
    clientName: '',
    budget: '',
    deadline: '',
    accentColor: '#C9A84C',
    categories: [
      {
        id: 'cat-1',
        name: '',
        tasks: [
          { id: 'task-1-1', name: '', weightage: 0 }
        ]
      }
    ]
  });

  const addCategory = () => {
    const newCategory: Category = {
      id: nextId('cat'),
      name: '',
      tasks: [
        { id: nextId('task'), name: '', weightage: 0 }
      ]
    };
    setProjectData(prev => ({
      ...prev,
      categories: [...prev.categories, newCategory]
    }));
  };

  const removeCategory = (categoryId: string) => {
    if (projectData.categories.length > 1) {
      setProjectData(prev => ({
        ...prev,
        categories: prev.categories.filter(cat => cat.id !== categoryId)
      }));
    }
  };

  const updateCategory = (categoryId: string, field: 'name', value: string) => {
    setProjectData(prev => ({
      ...prev,
      categories: prev.categories.map(cat =>
        cat.id === categoryId ? { ...cat, [field]: value } : cat
      )
    }));
  };

  const addTask = (categoryId: string) => {
    const newTask: Task = {
      id: nextId('task'),
      name: '',
      weightage: 0
    };
    setProjectData(prev => ({
      ...prev,
      categories: prev.categories.map(cat =>
        cat.id === categoryId
          ? { ...cat, tasks: [...cat.tasks, newTask] }
          : cat
      )
    }));
  };

  const updateTask = (categoryId: string, taskId: string, field: 'name' | 'weightage', value: string | number) => {
    setProjectData(prev => ({
      ...prev,
      categories: prev.categories.map(cat => {
        if (cat.id === categoryId) {
          const updatedTasks = cat.tasks.map(task =>
            task.id === taskId ? { ...task, [field]: value } : task
          );
          return { ...cat, tasks: updatedTasks };
        }
        return cat;
      })
    }));
  };

  const removeTask = (categoryId: string, taskId: string) => {
    setProjectData(prev => ({
      ...prev,
      categories: prev.categories.map(cat => {
        if (cat.id === categoryId && cat.tasks.length > 1) {
          return { ...cat, tasks: cat.tasks.filter(task => task.id !== taskId) };
        }
        return cat;
      })
    }));
  };

  const handleTaskInputChange = (categoryId: string, taskId: string, field: 'name' | 'weightage', value: string | number) => {
    updateTask(categoryId, taskId, field, value);
    
    // Infinite task logic: if user is typing in the last task, add a new empty one
    const category = projectData.categories.find(cat => cat.id === categoryId);
    if (category && field === 'name' && typeof value === 'string' && value.trim() !== '') {
      const lastTask = category.tasks[category.tasks.length - 1];
      if (lastTask.id === taskId && lastTask.name.trim() !== '') {
        addTask(categoryId);
      }
    }
  };

  const calculateCategoryWeightage = (category: Category) => {
    return category.tasks.reduce((sum, task) => sum + (task.weightage || 0), 0);
  };

  const normalizeTaskWeights = (tasks: Task[]): Task[] => {
    const total = tasks.reduce((sum, task) => sum + (task.weightage || 0), 0);
    if (total <= 0) return tasks.map((task) => ({ ...task, weightage: 0 }));

    return tasks.map((task) => ({
      ...task,
      weightage: Number((((task.weightage || 0) / total) * 100).toFixed(2)),
    }));
  };

  // Validation helper
  const hasMinimumRequirements = () => {
    if (projectData.categories.length === 0) return false;
    return projectData.categories.every(cat => cat.tasks.length >= 2);
  };

  const isFormValid = () => {
    return (
      projectData.name.trim() !== '' &&
      projectData.clientName.trim() !== '' &&
      projectData.description.trim() !== '' &&
      projectData.budget !== '' &&
      projectData.deadline !== '' &&
      hasMinimumRequirements()
    );
  };

  const getValidationError = () => {
    if (projectData.categories.length === 0) {
      return 'Add at least 1 Category';
    }
    const categoriesWithFewTasks = projectData.categories.filter(cat => cat.tasks.length < 2);
    if (categoriesWithFewTasks.length > 0) {
      return `Each category must have at least 2 tasks (${categoriesWithFewTasks.length} category${categoriesWithFewTasks.length > 1 ? 's need' : ' needs'} more tasks)`;
    }
    return '';
  };

  const handleSubmit = () => {
    const normalizedProjectData: ProjectData = {
      ...projectData,
      categories: projectData.categories.map((category) => ({
        ...category,
        tasks: normalizeTaskWeights(category.tasks),
      })),
    };

    onSubmit(normalizedProjectData);
    // Reset form
    setProjectData({
      name: '',
      description: '',
      clientName: '',
      budget: '',
      deadline: '',
      accentColor: '#C9A84C',
      categories: [
        {
          id: 'cat-1',
          name: '',
          tasks: [
            { id: 'task-1-1', name: '', weightage: 0 }
          ]
        }
      ]
    });
    onClose();
  };

  const modalVariants = {
    hidden: { opacity: 0, scale: 0.9 },
    visible: { opacity: 1, scale: 1 },
    exit: { opacity: 0, scale: 0.9 }
  };

  const backdropVariants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1 },
    exit: { opacity: 0 }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            variants={backdropVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="fixed inset-0 bg-black/60 backdrop-blur-lg z-50"
            onClick={onClose}
          />
          <motion.div
            variants={modalVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none"
          >
            <div
              className="bg-[#0F0F0F]/85 backdrop-blur-lg border border-[#C9A84C]/50 rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden pointer-events-auto"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between p-6 border-b border-[#1a1a1a]">
                <h2 className="text-xl font-extralight text-white">Create New Project</h2>
                <motion.button
                  onClick={onClose}
                  className="text-neutral-500 hover:text-white transition-colors"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <X size={20} strokeWidth={1.5} />
                </motion.button>
              </div>

              {/* Content */}
              <div className="p-6 overflow-y-auto max-h-[calc(90vh-140px)]">
                {/* Project Details */}
                <div className="mb-8">
                  <h3 className="text-sm font-light text-[#C9A84C] mb-4 tracking-[0.15em] uppercase">
                    Project Details
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-neutral-500 mb-2">Project Name *</label>
                      <input
                        type="text"
                        required
                        value={projectData.name}
                        onChange={(e) => setProjectData(prev => ({ ...prev, name: e.target.value }))}
                        className="w-full px-4 py-3 bg-[#050505] border border-[#1a1a1a] rounded-lg text-white text-sm focus:border-[#C9A84C] focus:outline-none transition-colors"
                        placeholder="Enter project name"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-neutral-500 mb-2">Client Name *</label>
                      <input
                        type="text"
                        required
                        value={projectData.clientName}
                        onChange={(e) => setProjectData(prev => ({ ...prev, clientName: e.target.value }))}
                        className="w-full px-4 py-3 bg-[#050505] border border-[#1a1a1a] rounded-lg text-white text-sm focus:border-[#C9A84C] focus:outline-none transition-colors"
                        placeholder="Enter client name"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs text-neutral-500 mb-2">Project Description *</label>
                      <textarea
                        required
                        value={projectData.description}
                        onChange={(e) => setProjectData(prev => ({ ...prev, description: e.target.value }))}
                        className="w-full px-4 py-3 bg-[#050505] border border-[#1a1a1a] rounded-lg text-white text-sm focus:border-[#C9A84C] focus:outline-none transition-colors resize-none"
                        rows={3}
                        placeholder="Describe the project scope and objectives"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-neutral-500 mb-2">Budget ($) *</label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={projectData.budget}
                        onChange={(e) => setProjectData(prev => ({ ...prev, budget: e.target.value }))}
                        className="w-full px-4 py-3 bg-[#050505] border border-[#1a1a1a] rounded-lg text-white text-sm focus:border-[#C9A84C] focus:outline-none transition-colors"
                        placeholder="Enter budget in USD"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-neutral-500 mb-2">Deadline *</label>
                      <input
                        type="datetime-local"
                        required
                        value={projectData.deadline}
                        onChange={(e) => setProjectData(prev => ({ ...prev, deadline: e.target.value }))}
                        className="w-full px-4 py-3 bg-[#050505] border border-[#1a1a1a] rounded-lg text-white text-sm focus:border-[#C9A84C] focus:outline-none transition-colors"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-neutral-500 mb-2">Accent Color *</label>
                      <div className="flex items-center gap-3">
                        <input
                          type="color"
                          required
                          value={projectData.accentColor}
                          onChange={(e) => setProjectData(prev => ({ ...prev, accentColor: e.target.value }))}
                          className="w-12 h-10 bg-[#050505] border border-[#1a1a1a] rounded-lg cursor-pointer"
                        />
                        <input
                          type="text"
                          required
                          value={projectData.accentColor}
                          onChange={(e) => setProjectData(prev => ({ ...prev, accentColor: e.target.value }))}
                          className="flex-1 px-4 py-3 bg-[#050505] border border-[#1a1a1a] rounded-lg text-white text-sm focus:border-[#C9A84C] focus:outline-none transition-colors"
                          placeholder="#C9A84C"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Categories and Tasks */}
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-light text-[#C9A84C] tracking-[0.15em] uppercase">
                      Categories & Tasks
                    </h3>
                    <motion.button
                      onClick={addCategory}
                      className="flex items-center gap-2 px-4 py-2 bg-[#C9A84C]/10 border border-[#C9A84C]/25 rounded-lg text-[#C9A84C] text-xs hover:bg-[#C9A84C]/15 transition-colors"
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                    >
                      <Plus size={14} strokeWidth={1.5} />
                      Add Category
                    </motion.button>
                  </div>

                  <div className="space-y-6">
                    {projectData.categories.map((category) => {
                      const totalWeightage = calculateCategoryWeightage(category);
                      const normalizedPreview = totalWeightage > 0 ? 100 : 0;
                      
                      return (
                        <div key={category.id} className="bg-[#050505] border border-[#1a1a1a] rounded-xl p-4">
                          <div className="flex items-center gap-3 mb-4">
                            <input
                              type="text"
                              required
                              value={category.name}
                              onChange={(e) => updateCategory(category.id, 'name', e.target.value)}
                              className="flex-1 px-3 py-2 bg-[#0F0F0F] border border-[#2a2a2a] rounded-lg text-white text-sm focus:border-[#C9A84C] focus:outline-none transition-colors"
                              placeholder="Category name *"
                            />
                            <div className="flex items-center gap-2">
                              {totalWeightage > 0 && (
                                <span className="text-xs text-[#4CC9A0]">Auto 100%</span>
                              )}
                              {projectData.categories.length > 1 && (
                                <motion.button
                                  onClick={() => removeCategory(category.id)}
                                  className="text-neutral-500 hover:text-red-400 transition-colors"
                                  whileHover={{ scale: 1.02 }}
                                  whileTap={{ scale: 0.98 }}
                                >
                                  <Trash2 size={14} strokeWidth={1.5} />
                                </motion.button>
                              )}
                            </div>
                          </div>

                          <div className="space-y-2">
                            {category.tasks.map((task, taskIndex) => (
                              <div key={task.id} className="flex items-center gap-2">
                                <span className="text-xs text-neutral-600 w-4">{taskIndex + 1}.</span>
                                <input
                                  type="text"
                                  required
                                  value={task.name}
                                  onChange={(e) => handleTaskInputChange(category.id, task.id, 'name', e.target.value)}
                                  className="flex-1 px-3 py-2 bg-[#0F0F0F] border border-[#2a2a2a] rounded-lg text-white text-sm focus:border-[#C9A84C] focus:outline-none transition-colors"
                                  placeholder="Task name *"
                                />
                                <div className="flex items-center gap-1">
                                  <input
                                    type="number"
                                    value={task.weightage || ''}
                                    onChange={(e) => handleTaskInputChange(category.id, task.id, 'weightage', parseInt(e.target.value) || 0)}
                                    className="w-16 px-2 py-2 bg-[#0F0F0F] border border-[#2a2a2a] rounded-lg text-white text-sm text-center focus:border-[#C9A84C] focus:outline-none transition-colors"
                                    placeholder="0"
                                    min="0"
                                    max="100"
                                  />
                                  <span className="text-xs text-neutral-500">%</span>
                                </div>
                                {category.tasks.length > 1 && (
                                  <motion.button
                                    onClick={() => removeTask(category.id, task.id)}
                                    className="text-neutral-500 hover:text-red-400 transition-colors"
                                    whileHover={{ scale: 1.02 }}
                                    whileTap={{ scale: 0.98 }}
                                  >
                                    <Trash2 size={12} strokeWidth={1.5} />
                                  </motion.button>
                                )}
                              </div>
                            ))}
                          </div>

                          <div className="mt-3 pt-3 border-t border-[#1a1a1a] flex items-center justify-between">
                            <span className="text-xs text-neutral-500">
                              Entered: {totalWeightage}%
                            </span>
                            {totalWeightage > 0 && (
                              <span className="text-xs text-neutral-600">
                                Normalized to {normalizedPreview}% on save
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between gap-3 p-6 border-t border-[#1a1a1a]">
                <div className="flex-1">
                  {!isFormValid() && (
                    <span className="text-xs text-red-400">
                      {getValidationError() || 'Please fill in all required fields'}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <motion.button
                    onClick={onClose}
                    className="px-6 py-3 border border-[#2a2a2a] rounded-lg text-neutral-400 text-sm hover:text-white hover:border-[#3a3a3a] transition-colors"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    Cancel
                  </motion.button>
                  <motion.button
                    onClick={handleSubmit}
                    disabled={!isFormValid()}
                    className="px-6 py-3 bg-[#C9A84C] text-black rounded-lg text-sm font-medium hover:bg-[#B8943F] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    whileHover={{ scale: isFormValid() ? 1.02 : 1 }}
                    whileTap={{ scale: isFormValid() ? 0.98 : 1 }}
                  >
                    Create Project
                  </motion.button>
                </div>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
