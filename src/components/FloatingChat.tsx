import { useMemo, useRef, useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageCircle, Send, X } from 'lucide-react';
import type { ChatMessage } from '../types';

interface FloatingChatProps {
  projectName: string;
  currentSender: 'admin' | 'client';
  messages: ChatMessage[];
  onSend: (payload: Omit<ChatMessage, 'id' | 'timestamp'>) => void;
}

function formatTimestamp(timestamp: string): string {
  const date = new Date(timestamp);
  return date.toLocaleString([], { hour: '2-digit', minute: '2-digit', month: 'short', day: 'numeric' });
}

export function FloatingChat({ projectName, currentSender, messages, onSend }: FloatingChatProps) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [hasUnread, setHasUnread] = useState(false);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const lastSeenMessageCount = useRef(0);

  const welcomeMessage = useMemo(
    () => `Hello! Feel free to leave a message regarding ${projectName}.`,
    [projectName]
  );

  const handleSend = () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    onSend({ sender: currentSender, text: trimmed });
    setText('');
  };

  useEffect(() => {
    if (!open || !messagesContainerRef.current) return;
    messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
  }, [messages, open]);

  useEffect(() => {
    if (open) {
      setHasUnread(false);
      lastSeenMessageCount.current = messages.length;
      return;
    }

    const adminMessages = messages.filter((m) => m.sender === 'admin');
    const newAdminMessages = adminMessages.slice(lastSeenMessageCount.current);

    if (newAdminMessages.length > 0) {
      setHasUnread(true);
    }
  }, [messages, open]);

  return (
    <div className="fixed right-5 bottom-5 z-50 flex flex-col items-center">
      {/* Label */}
      {!open && (
        <motion.div
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-2 px-3 py-1.5 rounded-full bg-[#0F0F0F]/85 backdrop-blur-lg border border-[#1a1a1a]"
        >
          <span className="text-[10px] uppercase tracking-[0.16em] text-neutral-400">Chat with Dev</span>
        </motion.div>
      )}

      <AnimatePresence mode="wait">
        {open ? (
          <motion.div
            key="chat-window"
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            className="w-[380px] sm:w-[420px] rounded-2xl border border-[#C9A84C]/50 bg-[#0F0F0F]/90 backdrop-blur-lg shadow-[0_12px_40px_rgba(0,0,0,0.45)]"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#1a1a1a]">
              <p className="text-[11px] uppercase tracking-[0.16em] text-[#C9A84C]">Client Chat</p>
              <button
                type="button"
                className="text-[#C9A84C] hover:text-[#edc15d] transition-colors"
                onClick={() => setOpen(false)}
              >
                <X size={15} strokeWidth={1.5} />
              </button>
            </div>

            <div ref={messagesContainerRef} className="p-4 space-y-3 max-h-[420px] overflow-y-auto">
              <div className="rounded-lg border border-[#2a2a2a] bg-[#111111]/80 px-3 py-2">
                <p className="text-[11px] text-neutral-300">{welcomeMessage}</p>
              </div>

              {messages.map((message) => (
                <div key={message.id} className="rounded-lg border border-[#2a2a2a] bg-[#0b0b0b]/80 px-3 py-2">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] uppercase tracking-[0.12em] text-[#C9A84C]">
                      {message.sender === 'admin' ? 'Developer' : 'Client'}
                    </span>
                    <span className="text-[10px] text-neutral-500">{formatTimestamp(message.timestamp)}</span>
                  </div>
                  <p className="text-[12px] text-neutral-200 leading-relaxed">{message.text}</p>
                </div>
              ))}
            </div>

            <div className="p-4 border-t border-[#1a1a1a] flex items-center gap-2">
              <input
                value={text}
                onChange={(event) => setText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') handleSend();
                }}
                placeholder="Write a message..."
                className="flex-1 px-3 py-2.5 rounded-lg bg-[#090909] border border-[#2a2a2a] text-[13px] text-neutral-200 focus:outline-none focus:border-[#C9A84C]/70"
              />
              <button
                type="button"
                onClick={handleSend}
                className="p-2 rounded-lg border border-[#C9A84C]/50 text-[#C9A84C] hover:bg-[#C9A84C]/10 transition-colors"
              >
                <Send size={14} strokeWidth={1.5} />
              </button>
            </div>
          </motion.div>
        ) : (
          <motion.button
            key="chat-bubble"
            type="button"
            onClick={() => setOpen(true)}
            className="relative w-12 h-12 rounded-full bg-[#0F0F0F]/85 backdrop-blur-lg border border-[#C9A84C]/60 text-[#C9A84C] shadow-[0_8px_30px_rgba(0,0,0,0.5)] flex items-center justify-center"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
          >
            <MessageCircle size={18} strokeWidth={1.6} />
            {hasUnread && (
              <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-red-500" />
            )}
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}

