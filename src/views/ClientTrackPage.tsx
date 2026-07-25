import { useMemo, useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ShieldAlert, User, DollarSign, Layers, CheckCircle2, Circle, MessageSquare, X, Send, Paperclip, Image as ImageIcon, File as FileIcon, Download, BarChart3, Trophy } from 'lucide-react';
import confetti from 'canvas-confetti';
import type { Project, Developer } from '../types';
import { FloatingChat } from '../components/FloatingChat';
import { CircularProgress } from '../components/CircularProgress';
import { LinearProgress } from '../components/LinearProgress';
import { fetchProjectBySecretId, sendMessagePublic, addTaskCommentPublic, markTaskCompletePublic, fetchTaskComments } from '../lib/api';
import { socket } from '../lib/socket';

function useCountUp(target: number, duration = 800, startAnimation = true) {
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!startAnimation) {
      setValue(target);
      return;
    }

    let start: number | null = null;
    const animate = (timestamp: number) => {
      if (start === null) start = timestamp;
      const progress = Math.min((timestamp - start) / duration, 1);
      // easeOut
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(eased * target);
      setValue(next);
      if (progress < 1) requestAnimationFrame(animate);
    };
    requestAnimationFrame(animate);
  }, [target, duration, startAnimation]);

  return value;
}

interface TaskChatDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  taskId: string;
  taskName: string;
  clientCanComplete: boolean;
  onMarkComplete: (taskId: string) => void;
  onOpen: (taskId: string) => void;
}

function TaskChatDrawer({ isOpen, onClose, taskId, taskName, clientCanComplete, onMarkComplete, onOpen }: TaskChatDrawerProps) {
  const [messages, setMessages] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [attachment, setAttachment] = useState<string | null>(null);
  const [attachmentName, setAttachmentName] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen && taskId) {
      fetchTaskComments(taskId)
        .then((data) => {
          setMessages(data);
          onOpen(taskId);
        })
        .catch((error) => console.error('Failed to load task comments:', error));
    }
  }, [isOpen, taskId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { alert('File size must be less than 5MB'); return; }
    const reader = new FileReader();
    reader.onload = (event) => {
      setAttachment(event.target?.result as string);
      setAttachmentName(file.name);
    };
    reader.readAsDataURL(file);
  };

  const handleSendMessage = async () => {
    if (!newMessage.trim() && !attachment) return;
    setIsLoading(true);
    try {
      await addTaskCommentPublic(taskId, newMessage, attachment || undefined);
      setNewMessage('');
      setAttachment(null);
      setAttachmentName('');
      const data = await fetchTaskComments(taskId);
      setMessages(data);
    } catch (error) {
      console.error('Failed to send message:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const getAttachmentIcon = (url: string) => url.startsWith('data:image')
    ? <ImageIcon size={16} className="text-[#C9A84C]" />
    : <FileIcon size={16} className="text-[#C9A84C]" />;

  const downloadAttachment = (url: string, filename: string) => {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename || 'attachment';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50"
          />
          <motion.div
            initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed right-0 top-0 h-full w-full max-w-md bg-[#050505] border-l border-[#1a1a1a] z-50 flex flex-col"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-[#1a1a1a] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-[#C9A84C]/10 flex items-center justify-center">
                  <MessageSquare size={18} className="text-[#C9A84C]" />
                </div>
                <div>
                  <h3 className="text-sm font-medium text-white">{taskName}</h3>
                  <p className="text-[11px] text-neutral-500">Task Discussion</p>
                </div>
              </div>
              <button onClick={onClose} className="w-8 h-8 rounded-lg bg-[#0F0F0F] border border-[#1a1a1a] flex items-center justify-center hover:border-[#2a2a2a] transition-colors">
                <X size={16} className="text-neutral-400" />
              </button>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center">
                  <MessageSquare size={48} className="text-neutral-700 mb-4" />
                  <p className="text-sm text-neutral-500">No messages yet</p>
                  <p className="text-[11px] text-neutral-600 mt-1">Start the conversation</p>
                </div>
              ) : (
                messages.map((msg) => (
                  <motion.div key={msg.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                    className={`flex ${msg.sender_type === 'client' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[80%] rounded-2xl px-4 py-3 ${
                      msg.sender_type === 'client'
                        ? 'bg-[#C9A84C]/10 border border-[#C9A84C]/20'
                        : 'bg-[#0F0F0F] border border-[#1a1a1a]'
                    }`}>
                      <p className="text-[11px] uppercase tracking-wider mb-1" style={{ color: msg.sender_type === 'client' ? '#C9A84C' : '#666' }}>
                        {msg.sender_type === 'client' ? 'Client' : 'Admin'}
                      </p>
                      <p className="text-sm text-white mb-2">{msg.message}</p>
                      {msg.attachment_url && (
                        <div className="flex items-center gap-2 mt-2 pt-2 border-t border-[#1a1a1a]/50">
                          {getAttachmentIcon(msg.attachment_url)}
                          <span className="text-[11px] text-neutral-400 flex-1 truncate">Attachment</span>
                          <button onClick={() => downloadAttachment(msg.attachment_url!, 'attachment')}
                            className="text-[11px] text-[#C9A84C] hover:text-[#C9A84C]/80 transition-colors flex items-center gap-1">
                            <Download size={12} /> Download
                          </button>
                        </div>
                      )}
                      <p className="text-[10px] text-neutral-600 mt-1">{new Date(msg.created_at).toLocaleString()}</p>
                    </div>
                  </motion.div>
                ))
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input */}
            <div className="p-4 border-t border-[#1a1a1a]">
              {attachment && (
                <div className="flex items-center gap-2 mb-3 px-3 py-2 bg-[#0F0F0F] border border-[#1a1a1a] rounded-lg">
                  {getAttachmentIcon(attachment)}
                  <span className="text-[11px] text-neutral-400 flex-1 truncate">{attachmentName}</span>
                  <button onClick={() => { setAttachment(null); setAttachmentName(''); }} className="text-neutral-500 hover:text-neutral-300"><X size={14} /></button>
                </div>
              )}
              <div className="flex gap-2">
                {clientCanComplete && (
                  <button onClick={() => { onMarkComplete(taskId); onClose(); }}
                    className="px-3 h-11 rounded-lg bg-[#C9A84C]/20 border border-[#C9A84C]/40 text-[#C9A84C] text-[10px] uppercase tracking-wider hover:bg-[#C9A84C]/30 transition-colors whitespace-nowrap">
                    Mark Complete
                  </button>
                )}
                <div className="flex-1 relative">
                  <textarea value={newMessage} onChange={(e) => setNewMessage(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendMessage(); } }}
                    placeholder="Type a message..." rows={1}
                    className="w-full bg-[#0F0F0F] border border-[#1a1a1a] rounded-lg px-4 py-3 text-sm text-white placeholder-neutral-600 focus:outline-none focus:border-[#C9A84C]/50 resize-none"
                    style={{ minHeight: '44px', maxHeight: '120px' }} />
                </div>
                <div className="flex gap-2">
                  <label className="w-11 h-11 rounded-lg bg-[#0F0F0F] border border-[#1a1a1a] flex items-center justify-center hover:border-[#2a2a2a] transition-colors cursor-pointer">
                    <Paperclip size={18} className="text-neutral-400" />
                    <input type="file" className="hidden" onChange={handleFileUpload} />
                  </label>
                  <button onClick={handleSendMessage} disabled={isLoading || (!newMessage.trim() && !attachment)}
                    className="w-11 h-11 rounded-lg bg-[#C9A84C] text-black flex items-center justify-center hover:bg-[#C9A84C]/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
                    <Send size={18} />
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

export function ClientTrackPage() {
  const { id } = useParams<{ id: string }>();
  const [projects, setProjects] = useState<Project[]>([]);
  const [dataLoaded, setDataLoaded] = useState(false);
  const [showCompletionBar, setShowCompletionBar] = useState(false);
  const [chatDrawerOpen, setChatDrawerOpen] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [selectedTaskName, setSelectedTaskName] = useState('');
  const [selectedTaskCanComplete, setSelectedTaskCanComplete] = useState(false);
  const [taskUnreadCounts, setTaskUnreadCounts] = useState<Record<string, number>>({});
  const celebrationTriggered = useRef(false);
  const lastSeenCommentCounts = useRef<Record<string, number>>({});
  const initializedProjectId = useRef<string | null>(null);
  const chatDrawerOpenRef = useRef(chatDrawerOpen);
  const selectedTaskIdRef = useRef(selectedTaskId);

  useEffect(() => {
    chatDrawerOpenRef.current = chatDrawerOpen;
    selectedTaskIdRef.current = selectedTaskId;
  }, [chatDrawerOpen, selectedTaskId]);

  useEffect(() => {
    let mounted = true;
    const fetchData = async () => {
      try {
        if (!id) return;
        const data = await fetchProjectBySecretId(id);
        if (mounted) {
          setProjects([data]);
          setDataLoaded(true);
        }
      } catch (error) {
        console.error('Failed to fetch tracking project', error);
      }
    };

    fetchData();
    const interval = setInterval(fetchData, 30000);

    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, [id]);

  const project = useMemo(
    () => projects.find((item) => item.project_secret_id === id && item.status === 'active'),
    [id, projects]
  );

  // Poll task comments for notifications
  useEffect(() => {
    if (!project?.id || !project?.categories) return;
    if (initializedProjectId.current === project.id) return;

    let mounted = true;
    initializedProjectId.current = project.id;
    lastSeenCommentCounts.current = {};

    const allTaskIds = project.categories.flatMap((cat) =>
      cat.tasks.map((t) => t.id!).filter(Boolean)
    );

    if (allTaskIds.length === 0) return;

    // Initialize seen counts
    const initSeenCounts = async () => {
      for (const taskId of allTaskIds) {
        try {
          const comments = await fetchTaskComments(taskId);
          if (!mounted) return;
          lastSeenCommentCounts.current[taskId] = comments.length;
        } catch (error) {
          console.error('Failed to init task comments:', error);
        }
      }
    };

    // Check for new comments
    const checkTaskComments = async () => {
      for (const taskId of allTaskIds) {
        if (chatDrawerOpenRef.current && taskId === selectedTaskIdRef.current) continue;

        try {
          const comments = await fetchTaskComments(taskId);
          if (!mounted) return;

          const totalComments = comments.length;
          const seenCount = lastSeenCommentCounts.current[taskId] ?? totalComments;

          if (totalComments > seenCount) {
            setTaskUnreadCounts((prev) => ({
              ...prev,
              [taskId]: 1,
            }));
          }
        } catch (error) {
          console.error('Failed to check task comments:', error);
        }
      }
    };

    initSeenCounts().then(() => {
      if (mounted) {
        checkTaskComments();
      }
    });

    const interval = setInterval(checkTaskComments, 5000);

    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, [project?.id]);

  const handleClientSend = (payload: { sender: 'admin' | 'client'; text: string }) => {
    if (!id) return;
    void sendMessagePublic(id, payload.text).catch((error) =>
      console.error('Failed to send client message', error)
    );
  };

  useEffect(() => {
    if (!project?.id) return;
    let mounted = true;
    const currentProjectId = project.id;
    const currentSecretId = project.project_secret_id;

    socket.connect();
    socket.emit('project:join', currentProjectId);
    const onMessage = (message: { id: string; sender: 'admin' | 'client'; text: string; timestamp: string }) => {
      if (!mounted) return;
      setProjects((prev) =>
        prev.map((entry) =>
          entry.id === currentProjectId
            ? { ...entry, messages: [...(entry.messages ?? []), message] }
            : entry
        )
      );
    };

    socket.on('message:new', onMessage);
    (async () => {
      try {
        if (!currentSecretId) return;
        const data = await fetchProjectBySecretId(currentSecretId);
        if (!mounted) return;
        setProjects((prev) =>
          prev.map((entry) => (entry.id === currentProjectId ? { ...entry, messages: data.messages } : entry))
        );
      } catch (error) {
        console.error('Failed to fetch project messages', error);
      }
    })();

    return () => {
      mounted = false;
      socket.off('message:new', onMessage);
      socket.emit('project:leave', currentProjectId);
    };
  }, [project?.id, project?.project_secret_id]);

  // Calculate overall progress based on total task weightage across all categories
  const progress = project?.categories?.length
    ? (() => {
        const totalWeight = project.categories.reduce((sum, category) =>
          sum + category.tasks.reduce((s, task) => s + task.weightage, 0), 0
        );
        const completedWeight = project.categories.reduce((sum, category) =>
          sum + category.tasks.filter((task) => task.isCompleted).reduce((s, task) => s + task.weightage, 0), 0
        );
        return totalWeight > 0 ? Math.round((completedWeight / totalWeight) * 100) : 0;
      })()
    : 0;
  const animatedProgress = useCountUp(progress, 800, dataLoaded);

  // Trigger celebration when progress hits 100%
  useEffect(() => {
    if (progress === 100 && dataLoaded && !celebrationTriggered.current) {
      celebrationTriggered.current = true;
      setShowCompletionBar(true);

      // Trigger confetti burst with luxury gold colors
      const duration = 3000;
      const end = Date.now() + duration;

      const colors = ['#C9A84C', '#ffffff', '#000000'];

      (function frame() {
        confetti({
          particleCount: 3,
          angle: 60,
          spread: 55,
          origin: { x: 0 },
          colors: colors,
          gravity: 0.8,
          drift: 0,
          scalar: 1.2,
        });
        confetti({
          particleCount: 3,
          angle: 120,
          spread: 55,
          origin: { x: 1 },
          colors: colors,
          gravity: 0.8,
          drift: 0,
          scalar: 1.2,
        });

        if (Date.now() < end) {
          requestAnimationFrame(frame);
        }
      }());
    }
  }, [progress, dataLoaded]);

  if (!project) {
    return (
      <div className="min-h-screen bg-[#050505] text-white flex items-center justify-center px-6">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full border border-red-400/40 bg-[#0F0F0F]/85 backdrop-blur-lg rounded-2xl p-8 text-center"
        >
          <ShieldAlert size={28} className="text-red-400 mx-auto mb-4" />
          <h1 className="text-lg font-light tracking-[0.16em] uppercase text-red-400 mb-2">Access Denied</h1>
          <p className="text-sm text-neutral-400">This tracking link is invalid or no longer available.</p>
        </motion.div>
      </div>
    );
  }

  const totalTasks = project.categories.reduce((count, category) => count + category.tasks.length, 0);
  const completedTasks = project.categories.reduce(
    (count, category) => count + category.tasks.filter((task) => task.isCompleted).length,
    0
  );

  return (
    <div className="min-h-screen bg-[#050505] text-white">
      {/* Completion Celebration Bar */}
      {showCompletionBar && (
        <motion.div
          initial={{ y: -100 }}
          animate={{ y: 0 }}
          transition={{ duration: 0.6, ease: [0.25, 0.1, 0.25, 1] }}
          className="fixed top-0 left-0 right-0 z-50 bg-[#050505] border-b-2 border-[#C9A84C]"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-center">
            <span className="text-sm font-light text-[#C9A84C] tracking-wide">
              🎉 Congratulations! Your project has been completed successfully.
            </span>
          </div>
        </motion.div>
      )}

      <div className={`border-b border-[#1a1a1a] sticky top-0 z-10 backdrop-blur-xl bg-[#050505]/90 ${showCompletionBar ? 'pt-16' : ''}`}>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-0.5">
              <div className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: project.color }} />
              <span className="text-[10px] uppercase tracking-[0.2em] text-neutral-600">Client Portal</span>
            </div>
            <h1 className="text-[15px] font-light text-neutral-200 truncate">{project.name}</h1>
          </div>
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0F0F0F] border border-[#1a1a1a]">
            <DollarSign size={12} className="text-[#C9A84C]" />
            <span className="text-[11px] text-[#C9A84C]">{project.totalBudget}</span>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1, ease: [0.25, 0.1, 0.25, 1] }}
          className="mb-12"
        >
          <div
            className="relative rounded-2xl border p-5 sm:p-8 overflow-hidden"
            style={{
              borderColor: `${project.color}20`,
              background: `linear-gradient(135deg, ${project.color}08 0%, transparent 50%)`,
            }}
          >
            <div className="absolute -top-20 -right-20 w-64 h-64 rounded-full opacity-5 pointer-events-none" style={{ border: `1px solid ${project.color}` }} />
            <div className="absolute -top-10 -right-10 w-40 h-40 rounded-full opacity-3 pointer-events-none" style={{ border: `1px solid ${project.color}` }} />

            <div className="flex flex-col sm:flex-row sm:items-center gap-6 sm:gap-8">
              <div className="w-full sm:w-auto sm:flex-shrink-0">
                <div className="sm:hidden w-full mb-4">
                  <LinearProgress percentage={animatedProgress} color={project.color} heightClassName="h-2.5" animate={dataLoaded} />
                </div>
                <div className="hidden sm:flex flex-col items-center gap-3">
                  <div className="relative">
                    <CircularProgress percentage={progress} size={160} strokeWidth={4} color={project.color} showLabel={false} animate={dataLoaded} />
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span 
                        className={`text-4xl sm:text-5xl font-extralight tabular-nums whitespace-nowrap ${progress === 100 ? 'drop-shadow-[0_0_15px_rgba(201,168,76,0.8)]' : ''}`} 
                        style={{ color: project.color }}
                      >
                        {animatedProgress}
                      </span>
                      <span className="text-[10px] uppercase tracking-[0.25em] text-neutral-600 mt-1 whitespace-nowrap">Complete</span>
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex-1">
                <p className="text-[12px] tracking-[0.16em] uppercase text-[#C9A84C] mb-2">
                  Hello {project.clientName}, How are you?
                </p>
                <h2 className="text-2xl sm:text-3xl font-extralight text-white mb-3 leading-tight">{project.name}</h2>
                <p className="text-[13px] text-neutral-500 leading-relaxed mb-6 max-w-2xl">{project.description}</p>
                <p className="text-[12px] text-neutral-400 leading-relaxed mb-6">
                  Below are the details about your project.
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-[#0F0F0F] border border-[#1a1a1a] rounded-lg p-3">
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <User size={11} className="text-neutral-600" />
                      <span className="text-[9px] uppercase tracking-[0.18em] text-neutral-600">Client</span>
                    </div>
                    <span className="text-[12px] font-light text-neutral-300">{project.clientName}</span>
                  </div>
                  <div className="bg-[#0F0F0F] border border-[#1a1a1a] rounded-lg p-3">
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <DollarSign size={11} className="text-[#C9A84C]" />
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
                    <span className="text-[12px] font-light text-neutral-300">{project.categories.length}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </motion.div>

        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-4">
            <span className="text-[11px] uppercase tracking-[0.25em] text-neutral-500">Work Categories</span>
            <div className="h-px w-16 bg-[#1a1a1a]" />
          </div>
          <span className="text-[11px] text-neutral-700">{totalTasks} total tasks</span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
          {project.categories.map((category) => {
            const completedCount = category.tasks.filter((task) => task.isCompleted).length;
            const totalWeight = category.tasks.reduce((sum, task) => sum + task.weightage, 0);
            const completedWeight = category.tasks
              .filter((task) => task.isCompleted)
              .reduce((sum, task) => sum + task.weightage, 0);
            const categoryProgress = totalWeight > 0 ? Math.round((completedWeight / totalWeight) * 100) : 0;

            return (
              <motion.div
                key={category.id || category.name}
                className="bg-[#0F0F0F] rounded-xl overflow-hidden border border-[#1a1a1a] hover:border-[#2a2a2a] transition-colors duration-300"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <div className="px-5 py-4 border-b border-[#1a1a1a] flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-2 h-2 rounded-full" style={{ backgroundColor: category.color }} />
                    <span className="text-[12px] uppercase tracking-[0.18em] text-neutral-400">{category.name}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] text-neutral-600">
                      {completedCount}/{category.tasks.length} tasks
                    </span>
                    <span className="text-[11px] tabular-nums" style={{ color: category.color }}>
                      {categoryProgress}%
                    </span>
                  </div>
                </div>

                <div className="px-1">
                  {category.tasks.map((task) => (
                    <div
                      key={task.id || `${category.name}-${task.taskName}`}
                      className="flex items-center gap-4 py-3 px-4 border-b border-[#1a1a1a] last:border-b-0 group"
                    >
                      <div className="w-5 h-5 rounded-full border flex items-center justify-center flex-shrink-0 border-[#2a2a2a]">
                        {task.isCompleted ? (
                          <CheckCircle2 size={13} strokeWidth={1.6} className="text-[#C9A84C]" />
                        ) : (
                          <Circle size={11} strokeWidth={1.5} className="text-neutral-700" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <span
                          className="text-[13px]"
                          style={{ color: task.isCompleted ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.85)' }}
                        >
                          {task.taskName}
                        </span>
                      </div>
                      <span className="text-[10px] text-neutral-600 tabular-nums flex-shrink-0">{task.weightage}%</span>
                      <button
                        onClick={() => {
                          setSelectedTaskId(task.id!);
                          setSelectedTaskName(task.taskName);
                          setSelectedTaskCanComplete((task as any).clientCanComplete || false);
                          setChatDrawerOpen(true);
                        }}
                        className="relative flex-shrink-0 p-1.5 rounded-lg bg-[#C9A84C]/10 border border-[#C9A84C]/30 text-[#C9A84C] hover:bg-[#C9A84C]/20 transition-colors"
                        title="Task Discussion"
                      >
                        <MessageSquare size={14} />
                        {(taskUnreadCounts[task.id!] || 0) > 0 && (
                          <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-red-500" />
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              </motion.div>
            );
          })}
        </div>

        <motion.div
          className="mt-10 pt-8 border-t border-[#1a1a1a]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
        >
          <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-[#0F0F0F] border border-[#1a1a1a]">
            <div className="w-1.5 h-1.5 rounded-full bg-[#C9A84C] mt-1.5 flex-shrink-0" />
            <p className="text-[11px] text-neutral-600 leading-relaxed">
              This is a read-only portal. Task status and progress are maintained by the development team.
            </p>
          </div>
        </motion.div>
      </div>

      <FloatingChat
        projectName={project.name}
        currentSender="client"
        messages={project.messages ?? []}
        onSend={handleClientSend}
      />

      <TaskChatDrawer
        isOpen={chatDrawerOpen}
        onClose={() => setChatDrawerOpen(false)}
        taskId={selectedTaskId}
        taskName={selectedTaskName}
        clientCanComplete={selectedTaskCanComplete}
        onMarkComplete={async (taskId) => {
          try {
            await markTaskCompletePublic(taskId);
            if (!id) return;
            const data = await fetchProjectBySecretId(id);
            setProjects([data]);
          } catch (error) {
            console.error('Failed to mark task as complete:', error);
          }
        }}
        onOpen={(taskId) => {
          setTaskUnreadCounts((prev) => ({ ...prev, [taskId]: 0 }));
          fetchTaskComments(taskId).then((data) => {
            lastSeenCommentCounts.current[taskId] = data.length;
          });
        }}
      />

      {/* Dev Credit Widget */}
      {project?.developer && (
        <DevCreditWidget developer={project.developer} />
      )}
    </div>
  );
}

interface DevCreditWidgetProps {
  developer: Developer;
}

function DevCreditWidget({ developer }: DevCreditWidgetProps) {
  const [isHovered, setIsHovered] = useState(false);
  const devName = developer.name || 'Developer';
  const devBio = developer.bio;
  const devAvatar = developer.avatarUrl;
  const totalProjects = developer.totalProjects;
  const successScore = developer.successScore;

  return (
    <div
      className="fixed bottom-6 left-6 z-40"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Avatar Trigger */}
      <div className="flex items-center gap-2 cursor-pointer">
        <div className="relative">
          <div className="w-10 h-10 rounded-full overflow-hidden ring-2 ring-[#C9A84C]/40 ring-offset-2 ring-offset-[#050505] transition-all duration-300 hover:ring-[#C9A84C]">
            {devAvatar ? (
              <img src={devAvatar} alt={devName} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full bg-[#1a1a1a] flex items-center justify-center">
                <User size={18} className="text-[#C9A84C]" />
              </div>
            )}
          </div>
        </div>
        <span className="text-[11px] font-light tracking-wide text-[#C9A84C] hidden sm:block">
          Crafted by {devName}
        </span>
      </div>

      {/* Popover */}
      <AnimatePresence>
        {isHovered && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.2, ease: [0.25, 0.1, 0.25, 1] }}
            className="absolute bottom-14 left-0 w-72 bg-[#0a0a0a] border border-[#1a1a1a] rounded-xl shadow-2xl shadow-black/50 overflow-hidden"
          >
            {/* Header */}
            <div className="p-4 border-b border-[#1a1a1a]">
              <div className="flex items-center gap-3 mb-2">
                <div className="w-10 h-10 rounded-full overflow-hidden ring-1 ring-[#C9A84C]/30">
                  {devAvatar ? (
                    <img src={devAvatar} alt={devName} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full bg-[#1a1a1a] flex items-center justify-center">
                      <User size={18} className="text-[#C9A84C]" />
                    </div>
                  )}
                </div>
                <div>
                  <h3 className="text-sm font-medium text-white">{devName}</h3>
                  {devBio && (
                    <p className="text-[11px] text-neutral-500 truncate max-w-[160px]">{devBio}</p>
                  )}
                </div>
              </div>
            </div>

            {/* Stats Grid */}
            <div className="p-4 grid grid-cols-2 gap-3">
              <div className="bg-[#0F0F0F] border border-[#1a1a1a] rounded-lg p-3">
                <div className="flex items-center gap-1.5 mb-2">
                  <BarChart3 size={12} className="text-neutral-600" />
                  <span className="text-[9px] uppercase tracking-[0.18em] text-neutral-600">Projects</span>
                </div>
                <span className="text-xl font-light text-[#C9A84C] tabular-nums">{totalProjects}</span>
              </div>
              <div className="bg-[#0F0F0F] border border-[#1a1a1a] rounded-lg p-3">
                <div className="flex items-center gap-1.5 mb-2">
                  <Trophy size={12} className="text-neutral-600" />
                  <span className="text-[9px] uppercase tracking-[0.18em] text-neutral-600">Success</span>
                </div>
                <span className="text-xl font-light text-[#C9A84C] tabular-nums">{successScore}%</span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

