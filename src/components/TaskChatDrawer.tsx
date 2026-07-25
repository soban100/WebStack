import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, MessageSquare, Paperclip, Download, Image as ImageIcon, File as FileIcon } from 'lucide-react';
import { fetchTaskComments, addTaskComment } from '../lib/api';

interface TaskComment {
  id: string;
  task_id: string;
  sender_id: string;
  sender_type: 'admin' | 'client';
  sender_name?: string;
  message: string;
  attachment_url: string | null;
  created_at: string;
}

interface TaskChatDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  taskId: string;
  taskName: string;
  clientName?: string;
}

export function TaskChatDrawer({ isOpen, onClose, taskId, taskName, clientName }: TaskChatDrawerProps) {
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [attachment, setAttachment] = useState<string | null>(null);
  const [attachmentName, setAttachmentName] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen && taskId) {
      loadComments();
    }
  }, [isOpen, taskId]);

  useEffect(() => {
    scrollToBottom();
  }, [comments]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const loadComments = async () => {
    try {
      const data = await fetchTaskComments(taskId);
      setComments(data);
    } catch (error) {
      console.error('Failed to load comments:', error);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Check file size (5MB limit)
    if (file.size > 5 * 1024 * 1024) {
      alert('File size must be less than 5MB');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      setAttachment(base64);
      setAttachmentName(file.name);
    };
    reader.readAsDataURL(file);
  };

  const handleSendMessage = async () => {
    if (!newMessage.trim() && !attachment) return;

    setIsLoading(true);
    try {
      const newComment = await addTaskComment(taskId, newMessage, attachment || undefined, 'admin');
      // Optimistically update the comments list
      setComments((prev) => [...prev, newComment]);
      setNewMessage('');
      setAttachment(null);
      setAttachmentName('');
    } catch (error) {
      console.error('Failed to send message:', error);
      // Reload comments on error to ensure consistency
      await loadComments();
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const getAttachmentIcon = (url: string) => {
    if (url.startsWith('data:image')) {
      return <ImageIcon size={16} className="text-[#C9A84C]" />;
    }
    return <FileIcon size={16} className="text-[#C9A84C]" />;
  };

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
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50"
          />
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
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
                  <p className="text-[11px] text-neutral-500">Task Chat</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="w-8 h-8 rounded-lg bg-[#0F0F0F] border border-[#1a1a1a] flex items-center justify-center hover:border-[#2a2a2a] transition-colors"
              >
                <X size={16} className="text-neutral-400" />
              </button>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {comments.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center">
                  <MessageSquare size={48} className="text-neutral-700 mb-4" />
                  <p className="text-sm text-neutral-500">No messages yet</p>
                  <p className="text-[11px] text-neutral-600 mt-1">Start the conversation</p>
                </div>
              ) : (
                comments.map((comment) => (
                  <motion.div
                    key={comment.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`flex ${comment.sender_type === 'admin' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[80%] rounded-2xl px-4 py-3 ${
                        comment.sender_type === 'admin'
                          ? 'bg-[#C9A84C]/10 border border-[#C9A84C]/20'
                          : 'bg-[#0F0F0F] border border-[#1a1a1a]'
                      }`}
                    >
                      <p className="text-[11px] uppercase tracking-wider mb-1" style={{ color: comment.sender_type === 'admin' ? '#C9A84C' : '#666' }}>
                        {comment.sender_type === 'admin'
                          ? 'Admin'
                          : (clientName || 'Client')}
                      </p>
                      <p className="text-sm text-white mb-2">{comment.message}</p>
                      {comment.attachment_url && (
                        <div className="flex items-center gap-2 mt-2 pt-2 border-t border-[#1a1a1a]/50">
                          {getAttachmentIcon(comment.attachment_url)}
                          <span className="text-[11px] text-neutral-400 flex-1 truncate">Attachment</span>
                          <button
                            onClick={() => downloadAttachment(comment.attachment_url!, 'attachment')}
                            className="text-[11px] text-[#C9A84C] hover:text-[#C9A84C]/80 transition-colors flex items-center gap-1"
                          >
                            <Download size={12} />
                            Download
                          </button>
                        </div>
                      )}
                      <p className="text-[10px] text-neutral-600 mt-1">
                        {new Date(comment.created_at).toLocaleString()}
                      </p>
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
                  <button
                    onClick={() => {
                      setAttachment(null);
                      setAttachmentName('');
                    }}
                    className="text-neutral-500 hover:text-neutral-300"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}
              <div className="flex gap-2">
                <div className="flex-1 relative">
                  <textarea
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    onKeyPress={handleKeyPress}
                    placeholder="Type a message..."
                    rows={1}
                    className="w-full bg-[#0F0F0F] border border-[#1a1a1a] rounded-lg px-4 py-3 text-sm text-white placeholder-neutral-600 focus:outline-none focus:border-[#C9A84C]/50 resize-none"
                    style={{ minHeight: '44px', maxHeight: '120px' }}
                  />
                </div>
                <div className="flex gap-2">
                  <label className="w-11 h-11 rounded-lg bg-[#0F0F0F] border border-[#1a1a1a] flex items-center justify-center hover:border-[#2a2a2a] transition-colors cursor-pointer">
                    <Paperclip size={18} className="text-neutral-400" />
                    <input type="file" className="hidden" onChange={handleFileUpload} />
                  </label>
                  <button
                    onClick={handleSendMessage}
                    disabled={isLoading || (!newMessage.trim() && !attachment)}
                    className="w-11 h-11 rounded-lg bg-[#C9A84C] text-black flex items-center justify-center hover:bg-[#C9A84C]/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <MessageSquare size={18} />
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
