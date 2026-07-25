import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle, MessageSquare, ShieldAlert, Sparkles, ArrowRight } from 'lucide-react';

interface WelcomeModalProps {
  isOpen: boolean;
  onComplete: () => void;
}

interface Feature {
  id: string;
  label: string;
  icon: typeof CheckCircle;
  headline: string;
  details: string[];
  badge: string;
}

const features: Feature[] = [
  {
    id: 'tasks',
    label: 'Tasks & Milestones',
    icon: CheckCircle,
    headline: 'Dynamic Task Architecture',
    details: [
      'Tasks are organized into operational Categories, each with its own color and position order for visual clarity.',
      'Every task supports weightage tracking — assign percentage values so progress reflects true effort, not just checkbox counts.',
      'Admin controls are granular: toggle client completion permissions per task, enable or disable chat rooms, and reorder items in real time.',
      'All changes sync instantly across the dashboard and client portal — no page refresh required.',
    ],
    badge: 'Core Engine',
  },
  {
    id: 'chat',
    label: 'Task Chat & Collaboration',
    icon: MessageSquare,
    headline: 'Context-Isolated Discussions',
    details: [
      'Each task has its own dedicated, secure live chat room — keeping conversations focused and clutter-free.',
      'Click the chat drawer icon inside any task card to open the discussion panel without leaving the project view.',
      'Upload attachments (images, documents) directly in comments to share progress evidence and design assets.',
      'All messages and attachments are isolated per task, so the main project chat stays clean and high-level.',
    ],
    badge: 'Communication',
  },
  {
    id: 'portal',
    label: 'Ghost Portal',
    icon: ShieldAlert,
    headline: 'Ghost Portal Transparency',
    details: [
      'Every project generates a unique, shareable tracking link (secret_id) that clients can access without logging in.',
      'Clients see real-time completion meters — weighted progress bars update the instant a task is marked done.',
      'Clients can join conversations: send messages via the floating chat bubble and comment on individual tasks with file attachments.',
      'The portal displays the Lead Developer\'s verified stats — total projects completed, success score, and professional bio — building trust at first sight.',
    ],
    badge: 'Client Facing',
  },
];

export function WelcomeModal({ isOpen, onComplete }: WelcomeModalProps) {
  const [activeTab, setActiveTab] = useState(0);
  const [dismissCountdown, setDismissCountdown] = useState(60);

  const feature = features[activeTab];

  useEffect(() => {
    if (!isOpen) {
      setActiveTab(0);
      setDismissCountdown(60);
      return;
    }
    setDismissCountdown(60);
    const interval = setInterval(() => {
      setDismissCountdown((prev) => Math.max(prev - 1, 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [isOpen]);

  const handleNext = useCallback(() => {
    if (activeTab < features.length - 1) {
      setActiveTab((prev) => prev + 1);
      setDismissCountdown(60);
    }
  }, [activeTab]);

  const handlePrev = useCallback(() => {
    if (activeTab > 0) {
      setActiveTab((prev) => prev - 1);
      setDismissCountdown(60);
    }
  }, [activeTab]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="absolute inset-0 bg-black/80 backdrop-blur-md"
          />

          {/* Modal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 20 }}
            transition={{ duration: 0.4, ease: [0.25, 0.1, 0.25, 1] }}
            className="relative w-full max-w-4xl bg-[#0A0A0A] border border-[#C9A84C]/20 rounded-2xl overflow-hidden shadow-2xl shadow-black/60 flex flex-col max-h-[90vh]"
            style={{ boxShadow: '0 25px 80px rgba(0,0,0,0.7), 0 0 0 1px rgba(201,168,76,0.08)' }}
          >
            {/* Header */}
            <div className="flex-shrink-0 flex items-center justify-between px-6 sm:px-8 pt-6 sm:pt-8 pb-4 border-b border-[#1a1a1a]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#C9A84C]/10 border border-[#C9A84C]/30 flex items-center justify-center">
                  <Sparkles size={18} className="text-[#C9A84C]" />
                </div>
                <div>
                  <h2 className="text-lg font-light text-white tracking-[0.02em]">
                    Welcome to <span className="text-[#C9A84C] font-normal">Meridian</span>
                  </h2>
                  <p className="text-[11px] text-neutral-600 tracking-[0.1em] uppercase">
                    Feature Showcase
                  </p>
                </div>
              </div>

              {/* Step indicator */}
              <div className="hidden sm:flex items-center gap-2">
                {features.map((_, i) => (
                  <div
                    key={i}
                    className={`w-2 h-2 rounded-full transition-all duration-500 ${
                      i === activeTab
                        ? 'bg-[#C9A84C] scale-125'
                        : i < activeTab
                          ? 'bg-[#C9A84C]/40'
                          : 'bg-[#2a2a2a]'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Body */}
            <div className="flex flex-col sm:flex-row flex-1 min-h-0 overflow-hidden">
              {/* Left Sidebar */}
              <div className="flex-shrink-0 sm:w-52 bg-[#080808] border-b sm:border-b-0 sm:border-r border-[#1a1a1a] overflow-y-auto">
                <nav className="p-2 sm:p-3 space-y-1">
                  {features.map((f, i) => {
                    const Icon = f.icon;
                    return (
                      <motion.button
                        key={f.id}
                        onClick={() => {
                          setActiveTab(i);
                          setDismissCountdown(60);
                        }}
                        whileHover={{ x: 2 }}
                        whileTap={{ scale: 0.98 }}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-all duration-300 ${
                          i === activeTab
                            ? 'bg-[#C9A84C]/10 border border-[#C9A84C]/30 text-[#C9A84C]'
                            : 'text-neutral-500 hover:text-neutral-300 hover:bg-[#0F0F0F] border border-transparent'
                        }`}
                      >
                        <Icon size={15} strokeWidth={1.5} />
                        <span className="text-[11px] font-medium tracking-[0.05em]">{f.label}</span>
                      </motion.button>
                    );
                  })}
                </nav>

                {/* Progress in sidebar (mobile) */}
                <div className="sm:hidden px-3 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-px bg-[#1a1a1a]" />
                    <span className="text-[10px] text-neutral-600 tabular-nums">
                      {activeTab + 1} / {features.length}
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Content Panel */}
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 lg:p-8">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={feature.id}
                    initial={{ opacity: 0, x: 24 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -24 }}
                    transition={{ duration: 0.3, ease: [0.25, 0.1, 0.25, 1] }}
                  >
                    {/* Badge & Headline */}
                    <div className="flex items-center gap-3 mb-4">
                      <span className="px-2.5 py-1 rounded-md bg-[#C9A84C]/10 border border-[#C9A84C]/20 text-[10px] uppercase tracking-[0.15em] text-[#C9A84C] font-medium">
                        {feature.badge}
                      </span>
                      <div className="flex-1 h-px bg-gradient-to-r from-[#C9A84C]/20 to-transparent" />
                    </div>

                    <h3 className="text-xl sm:text-2xl font-extralight text-white mb-5 leading-snug tracking-[0.01em]">
                      {feature.headline}
                    </h3>

                    {/* Detail grid */}
                    <div className="space-y-3">
                      {feature.details.map((detail, j) => (
                        <motion.div
                          key={j}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.08 * j, duration: 0.3 }}
                          className="flex items-start gap-3 p-3.5 rounded-xl bg-[#080808] border border-[#1a1a1a] hover:border-[#2a2a2a] transition-colors duration-200"
                        >
                          <div className="flex-shrink-0 w-5 h-5 rounded-full bg-[#C9A84C]/10 border border-[#C9A84C]/30 flex items-center justify-center mt-0.5">
                            <CheckCircle size={10} className="text-[#C9A84C]" />
                          </div>
                          <p className="text-[13px] text-neutral-400 leading-relaxed">
                            {detail}
                          </p>
                        </motion.div>
                      ))}
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>

            {/* Footer */}
            <div className="flex-shrink-0 flex flex-col sm:flex-row items-center justify-between gap-3 px-6 sm:px-8 py-4 border-t border-[#1a1a1a] bg-[#080808]/80">
              {/* Navigation arrows */}
              <div className="flex items-center gap-2">
                {activeTab > 0 && (
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={handlePrev}
                    className="px-4 py-2 rounded-xl border border-[#1a1a1a] text-neutral-500 text-[11px] uppercase tracking-[0.12em] hover:text-neutral-300 hover:border-[#2a2a2a] transition-colors duration-200"
                  >
                    Back
                  </motion.button>
                )}

                {activeTab < features.length - 1 ? (
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={handleNext}
                    className="flex items-center gap-2 px-5 py-2 rounded-xl bg-[#C9A84C]/10 border border-[#C9A84C]/25 text-[#C9A84C] text-[11px] uppercase tracking-[0.12em] hover:bg-[#C9A84C]/15 hover:border-[#C9A84C]/40 transition-colors duration-200"
                  >
                    Next
                    <ArrowRight size={12} strokeWidth={1.5} />
                  </motion.button>
                ) : (
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={onComplete}
                    className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#C9A84C] text-black text-[12px] font-medium uppercase tracking-[0.15em] hover:bg-[#d4b15a] transition-colors duration-200 shadow-lg shadow-[#C9A84C]/20"
                  >
                    Launch My Dashboard
                    <ArrowRight size={13} strokeWidth={1.5} />
                  </motion.button>
                )}
              </div>

              {/* Countdown / Skip */}
              <div className="flex items-center gap-3">
                <span className="text-[10px] text-neutral-600 tabular-nums">
                  Auto-dismiss in {dismissCountdown}s
                </span>
                <button
                  onClick={onComplete}
                  className="text-[10px] uppercase tracking-[0.15em] text-neutral-600 hover:text-neutral-400 transition-colors duration-200"
                >
                  Skip
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
