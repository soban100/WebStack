import { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, User, Lock, Upload, ArrowLeft, ChevronRight, BarChart3, FileText } from 'lucide-react';
import { updateProfile, verifyPassword } from '../lib/api';
import { getUser, setUser } from '../lib/auth';

type PasswordStep = 'profile' | 'verify' | 'update';

interface ProfileUpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUpdate: () => void;
  totalProjects?: number;
  successScore?: number;
}

export function ProfileUpdateModal({ isOpen, onClose, onUpdate, totalProjects: propTotalProjects, successScore: propSuccessScore }: ProfileUpdateModalProps) {
  const user = getUser();
  const [name, setName] = useState(user?.name || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
  const [bio, setBio] = useState(user?.bio || '');
  const totalProjects = propTotalProjects ?? user?.totalProjects ?? 0;
  const successScore = propSuccessScore ?? user?.successScore ?? 100;
  const [passwordStep, setPasswordStep] = useState<PasswordStep>('profile');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Reset form when modal opens
  const resetForm = () => {
    setName(user?.name || '');
    setAvatarUrl(user?.avatarUrl || '');
    setBio(user?.bio || '');
    setPasswordStep('profile');
    setError('');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
  };

  // Function to compress and convert image to Base64
  const compressAndConvertToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target?.result as string;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;

          // Resize to max 400px width
          if (width > 400) {
            height = (height * 400) / width;
            width = 400;
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, width, height);
            const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.8);
            resolve(compressedDataUrl);
          } else {
            reject(new Error('Failed to get canvas context'));
          }
        };
        img.onerror = () => reject(new Error('Failed to load image'));
      };
      reader.onerror = () => reject(new Error('Failed to read file'));
    });
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        setError('Please select an image file');
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        setError('Image size must be less than 5MB');
        return;
      }

      try {
        const base64 = await compressAndConvertToBase64(file);
        setAvatarUrl(base64);
        setError('');
      } catch (err) {
        setError('Failed to process image');
      }
    }
  };

  const handleRemoveAvatar = () => {
    setAvatarUrl('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleVerifyPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const result = await verifyPassword(currentPassword);
      if (result.valid) {
        setPasswordStep('update');
        setError('');
      } else {
        setError('Incorrect password');
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to verify password');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }

    setLoading(true);
    try {
      const updateData: { name?: string; avatarUrl?: string; bio?: string; totalProjects?: number; successScore?: number; password?: string } = {};
      
      if (name !== user?.name) {
        updateData.name = name || undefined;
      }
      if (avatarUrl !== user?.avatarUrl) {
        updateData.avatarUrl = avatarUrl || undefined;
      }
      if (bio !== user?.bio) {
        updateData.bio = bio || undefined;
      }
      updateData.totalProjects = totalProjects;
      updateData.successScore = successScore;
      updateData.password = newPassword;

      const response = await updateProfile(updateData);
      
      setUser(response.user);
      onUpdate();
      
      // Reset and close
      resetForm();
      onClose();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to update password');
    } finally {
      setLoading(false);
    }
  };

  const handleProfileUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const updateData: { name?: string; avatarUrl?: string; bio?: string; totalProjects?: number; successScore?: number } = {};
      
      if (name !== user?.name) {
        updateData.name = name || undefined;
      }
      if (avatarUrl !== user?.avatarUrl) {
        updateData.avatarUrl = avatarUrl || undefined;
      }
      if (bio !== user?.bio) {
        updateData.bio = bio || undefined;
      }
      updateData.totalProjects = totalProjects;
      updateData.successScore = successScore;

      const response = await updateProfile(updateData);
      
      setUser(response.user);
      onUpdate();
      onClose();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to update profile');
    } finally {
      setLoading(false);
    }
  };

  const slideVariants = {
    enter: (direction: number) => ({
      x: direction > 0 ? 300 : -300,
      opacity: 0,
    }),
    center: {
      x: 0,
      opacity: 1,
    },
    exit: (direction: number) => ({
      x: direction < 0 ? 300 : -300,
      opacity: 0,
    }),
  };

  const goToVerify = () => {
    setPasswordStep('verify');
    setError('');
  };

  const goBackToProfile = () => {
    setPasswordStep('profile');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setError('');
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
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 flex items-center justify-center z-50 p-4"
          >
            <div className="bg-[#0F0F0F] border border-[#1a1a1a] rounded-2xl w-full max-w-lg overflow-hidden">
              {/* Header */}
              <div className="border-b border-[#1a1a1a] px-6 py-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-[#C9A84C]/10 border border-[#C9A84C]/20 flex items-center justify-center">
                    <User size={16} className="text-[#C9A84C]" />
                  </div>
                  <h2 className="text-sm font-light tracking-[0.15em] uppercase text-neutral-200">
                    {passwordStep === 'profile' && 'Update Profile'}
                    {passwordStep === 'verify' && 'Verify Password'}
                    {passwordStep === 'update' && 'Change Password'}
                  </h2>
                </div>
                <button
                  onClick={() => {
                    resetForm();
                    onClose();
                  }}
                  className="p-2 rounded-lg text-neutral-600 hover:text-white hover:bg-[#1a1a1a] transition-colors duration-200"
                >
                  <X size={16} strokeWidth={1.5} />
                </button>
              </div>

              {/* Content with sliding animation */}
              <div className="relative overflow-hidden">
                <AnimatePresence mode="wait" custom={passwordStep === 'profile' ? -1 : 1}>
                  {/* Profile Form */}
                  {passwordStep === 'profile' && (
                    <motion.form
                      key="profile"
                      custom={-1}
                      variants={slideVariants}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={{ duration: 0.3, ease: 'easeInOut' }}
                      onSubmit={handleProfileUpdate}
                      className="p-6 space-y-5 max-h-[70vh] overflow-y-auto"
                    >
                      {error && (
                        <div className="px-4 py-3 rounded-lg bg-red-400/10 border border-red-400/20 text-red-400 text-xs">
                          {error}
                        </div>
                      )}

                      {/* Name Field */}
                      <div>
                        <label className="block text-[11px] uppercase tracking-[0.18em] text-neutral-600 mb-2">
                          Name
                        </label>
                        <input
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Enter your name"
                          className="w-full px-4 py-3 bg-[#050505] border border-[#1a1a1a] rounded-lg text-sm text-neutral-300 placeholder-neutral-700 focus:outline-none focus:border-[#C9A84C]/50 transition-colors duration-200"
                        />
                      </div>

                      {/* Avatar Upload Field */}
                      <div>
                        <label className="block text-[11px] uppercase tracking-[0.18em] text-neutral-600 mb-2">
                          Profile Image
                        </label>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleFileSelect}
                          className="hidden"
                        />
                        <div className="flex items-center gap-4">
                          <div className="relative">
                            {avatarUrl ? (
                              <img
                                src={avatarUrl}
                                alt="Avatar preview"
                                className="w-16 h-16 rounded-full object-cover border-2 border-[#C9A84C]"
                              />
                            ) : (
                              <div className="w-16 h-16 rounded-full bg-[#C9A84C]/10 border-2 border-[#C9A84C]/30 flex items-center justify-center">
                                <User size={24} className="text-[#C9A84C]" />
                              </div>
                            )}
                          </div>
                          
                          <div className="flex flex-col gap-2">
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#050505] border border-[#1a1a1a] text-[11px] text-neutral-300 hover:border-[#C9A84C]/50 transition-colors duration-200"
                            >
                              <Upload size={14} strokeWidth={1.5} />
                              <span>Upload Image</span>
                            </button>
                            {avatarUrl && (
                              <button
                                type="button"
                                onClick={handleRemoveAvatar}
                                className="text-[10px] text-red-400 hover:text-red-300 transition-colors duration-200"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        </div>
                        <p className="mt-2 text-[10px] text-neutral-600">
                          Max file size: 5MB. Images will be compressed to 400px width.
                        </p>
                      </div>

                      {/* Bio Field */}
                      <div>
                        <label className="block text-[11px] uppercase tracking-[0.18em] text-neutral-600 mb-2">
                          Bio
                        </label>
                        <textarea
                          value={bio}
                          onChange={(e) => setBio(e.target.value)}
                          placeholder="Tell clients about your expertise..."
                          rows={3}
                          className="w-full px-4 py-3 bg-[#050505] border border-[#1a1a1a] rounded-lg text-sm text-neutral-300 placeholder-neutral-700 focus:outline-none focus:border-[#C9A84C]/50 transition-colors duration-200 resize-none"
                        />
                      </div>

                      {/* Metrics Row — Auto-calculated, read-only */}
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[11px] uppercase tracking-[0.18em] text-neutral-600 mb-2">
                            <span className="flex items-center gap-1.5">
                              <BarChart3 size={12} />
                              Total Projects
                            </span>
                          </label>
                          <input
                            type="number"
                            readOnly
                            value={totalProjects}
                            className="w-full px-4 py-3 bg-[#050505] border border-[#1a1a1a] rounded-lg text-sm text-neutral-400 cursor-not-allowed"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] uppercase tracking-[0.18em] text-neutral-600 mb-2">
                            <span className="flex items-center gap-1.5">
                              <FileText size={12} />
                              Success Score
                            </span>
                          </label>
                          <input
                            type="number"
                            readOnly
                            value={successScore}
                            className="w-full px-4 py-3 bg-[#050505] border border-[#1a1a1a] rounded-lg text-sm text-neutral-400 cursor-not-allowed"
                          />
                        </div>
                      </div>

                      {/* Change Password Button */}
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={goToVerify}
                          className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-[#050505] border border-[#1a1a1a] text-[12px] uppercase tracking-[0.18em] text-neutral-400 hover:text-[#C9A84C] hover:border-[#C9A84C]/30 transition-colors duration-200"
                        >
                          <Lock size={14} strokeWidth={1.5} />
                          Change Password
                          <ChevronRight size={14} strokeWidth={1.5} />
                        </button>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-3 pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            resetForm();
                            onClose();
                          }}
                          className="flex-1 px-4 py-3 rounded-lg border border-[#1a1a1a] text-[12px] uppercase tracking-[0.18em] text-neutral-400 hover:text-white hover:border-[#2a2a2a] transition-colors duration-200"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={loading}
                          className="flex-1 px-4 py-3 rounded-lg bg-[#C9A84C]/10 border border-[#C9A84C]/25 text-[#C9A84C] text-[12px] uppercase tracking-[0.18em] hover:bg-[#C9A84C]/15 hover:border-[#C9A84C]/40 transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {loading ? 'Updating...' : 'Update'}
                        </button>
                      </div>
                    </motion.form>
                  )}

                  {/* Verify Password Step */}
                  {passwordStep === 'verify' && (
                    <motion.form
                      key="verify"
                      custom={1}
                      variants={slideVariants}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={{ duration: 0.3, ease: 'easeInOut' }}
                      onSubmit={handleVerifyPassword}
                      className="p-6 space-y-5"
                    >
                      {error && (
                        <div className="px-4 py-3 rounded-lg bg-red-400/10 border border-red-400/20 text-red-400 text-xs">
                          {error}
                        </div>
                      )}

                      <div className="text-center mb-6">
                        <div className="w-12 h-12 rounded-full bg-[#C9A84C]/10 border border-[#C9A84C]/20 flex items-center justify-center mx-auto mb-3">
                          <Lock size={20} className="text-[#C9A84C]" />
                        </div>
                        <p className="text-sm text-neutral-400">
                          Please enter your current password to continue
                        </p>
                      </div>

                      <div>
                        <label className="block text-[11px] uppercase tracking-[0.18em] text-neutral-600 mb-2">
                          Current Password
                        </label>
                        <div className="relative">
                          <Lock size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-600" />
                          <input
                            type="password"
                            value={currentPassword}
                            onChange={(e) => setCurrentPassword(e.target.value)}
                            placeholder="Enter current password"
                            className="w-full pl-11 pr-4 py-3 bg-[#050505] border border-[#1a1a1a] rounded-lg text-sm text-neutral-300 placeholder-neutral-700 focus:outline-none focus:border-[#C9A84C]/50 transition-colors duration-200"
                            autoFocus
                          />
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-3 pt-2">
                        <button
                          type="button"
                          onClick={goBackToProfile}
                          className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-[#1a1a1a] text-[12px] uppercase tracking-[0.18em] text-neutral-400 hover:text-white hover:border-[#2a2a2a] transition-colors duration-200"
                        >
                          <ArrowLeft size={14} strokeWidth={1.5} />
                          Back
                        </button>
                        <button
                          type="submit"
                          disabled={loading || !currentPassword}
                          className="flex-1 px-4 py-3 rounded-lg bg-[#C9A84C]/10 border border-[#C9A84C]/25 text-[#C9A84C] text-[12px] uppercase tracking-[0.18em] hover:bg-[#C9A84C]/15 hover:border-[#C9A84C]/40 transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {loading ? 'Verifying...' : 'Verify'}
                        </button>
                      </div>
                    </motion.form>
                  )}

                  {/* Update Password Step */}
                  {passwordStep === 'update' && (
                    <motion.form
                      key="update"
                      custom={1}
                      variants={slideVariants}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={{ duration: 0.3, ease: 'easeInOut' }}
                      onSubmit={handleUpdatePassword}
                      className="p-6 space-y-5"
                    >
                      {error && (
                        <div className="px-4 py-3 rounded-lg bg-red-400/10 border border-red-400/20 text-red-400 text-xs">
                          {error}
                        </div>
                      )}

                      <div className="text-center mb-6">
                        <div className="w-12 h-12 rounded-full bg-green-500/10 border border-green-500/20 flex items-center justify-center mx-auto mb-3">
                          <Lock size={20} className="text-green-400" />
                        </div>
                        <p className="text-sm text-neutral-400">
                          Password verified. Enter your new password below.
                        </p>
                      </div>

                      <div>
                        <label className="block text-[11px] uppercase tracking-[0.18em] text-neutral-600 mb-2">
                          New Password
                        </label>
                        <div className="relative">
                          <Lock size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-600" />
                          <input
                            type="password"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            placeholder="Enter new password (min 6 chars)"
                            className="w-full pl-11 pr-4 py-3 bg-[#050505] border border-[#1a1a1a] rounded-lg text-sm text-neutral-300 placeholder-neutral-700 focus:outline-none focus:border-[#C9A84C]/50 transition-colors duration-200"
                            autoFocus
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] uppercase tracking-[0.18em] text-neutral-600 mb-2">
                          Confirm Password
                        </label>
                        <div className="relative">
                          <Lock size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-600" />
                          <input
                            type="password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="Confirm new password"
                            className="w-full pl-11 pr-4 py-3 bg-[#050505] border border-[#1a1a1a] rounded-lg text-sm text-neutral-300 placeholder-neutral-700 focus:outline-none focus:border-[#C9A84C]/50 transition-colors duration-200"
                          />
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-3 pt-2">
                        <button
                          type="button"
                          onClick={goBackToProfile}
                          className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-[#1a1a1a] text-[12px] uppercase tracking-[0.18em] text-neutral-400 hover:text-white hover:border-[#2a2a2a] transition-colors duration-200"
                        >
                          <ArrowLeft size={14} strokeWidth={1.5} />
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={loading || !newPassword || !confirmPassword}
                          className="flex-1 px-4 py-3 rounded-lg bg-[#C9A84C]/10 border border-[#C9A84C]/25 text-[#C9A84C] text-[12px] uppercase tracking-[0.18em] hover:bg-[#C9A84C]/15 hover:border-[#C9A84C]/40 transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {loading ? 'Saving...' : 'Save Password'}
                        </button>
                      </div>
                    </motion.form>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
