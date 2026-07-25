import { useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Shield, ArrowRight, RefreshCw } from 'lucide-react';
import { verifyRegistration, verifyLogin, resendOtp } from '../lib/auth';

interface OtpVerificationProps {
  email: string;
  mode: 'registration' | 'login';
  onSuccess: (token: string, user: any) => void;
  onBack: () => void;
}

export function OtpVerification({ email, mode, onSuccess, onBack }: OtpVerificationProps) {
  const [otp, setOtp] = useState<string[]>(Array(6).fill(''));
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [resendTimer, setResendTimer] = useState(60);
  const [resendLoading, setResendLoading] = useState(false);
  const inputRefs = useRef<(HTMLInputElement | null)[]>(Array(6).fill(null));

  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const interval = setInterval(() => {
      setResendTimer((prev) => Math.max(prev - 1, 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [resendTimer]);

  const handleChange = (index: number, value: string) => {
    if (!/^\d?$/.test(value)) return;

    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);

    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    const newOtp = Array(6).fill('');
    for (let i = 0; i < pasted.length; i++) {
      newOtp[i] = pasted[i];
    }
    setOtp(newOtp);
    const nextIndex = Math.min(pasted.length, 5);
    inputRefs.current[nextIndex]?.focus();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = otp.join('');
    if (code.length !== 6) {
      setError('Please enter the complete 6-digit code');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const verifyFn = mode === 'registration' ? verifyRegistration : verifyLogin;
      const response = await verifyFn(email, code);
      onSuccess(response.token, response.user);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Verification failed');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (resendTimer > 0 || resendLoading) return;
    setResendLoading(true);
    setError('');

    try {
      await resendOtp(email);
      setResendTimer(60);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to resend code');
    } finally {
      setResendLoading(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-[#0F0F0F]/60 backdrop-blur-xl rounded-2xl border border-[#1a1a1a] p-8"
    >
      <div className="text-center mb-8">
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#0a0a0a] border border-[#C9A84C]/30 mb-4"
        >
          <Shield className="w-7 h-7 text-[#C9A84C]" />
        </motion.div>
        <h2 className="text-xl font-light text-white mb-2">Verify Your Email</h2>
        <p className="text-[13px] text-neutral-500">
          Enter the 6-digit code sent to<br />
          <span className="text-[#C9A84C]">{email}</span>
        </p>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="flex items-center justify-center gap-2 sm:gap-3 mb-6">
          {otp.map((digit, index) => (
            <input
              key={index}
              ref={(el) => { inputRefs.current[index] = el; }}
              type="text"
              inputMode="numeric"
              maxLength={1}
              value={digit}
              onChange={(e) => handleChange(index, e.target.value)}
              onKeyDown={(e) => handleKeyDown(index, e)}
              onPaste={index === 0 ? handlePaste : undefined}
              className="w-10 h-12 sm:w-12 sm:h-14 text-center text-lg sm:text-xl font-light text-white bg-[#050505] border border-[#1a1a1a] rounded-lg focus:outline-none focus:border-[#C9A84C]/50 focus:ring-1 focus:ring-[#C9A84C]/50 transition-all duration-200"
            />
          ))}
        </div>

        {error && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-[12px] text-center mb-6"
          >
            {error}
          </motion.div>
        )}

        <motion.button
          type="submit"
          disabled={loading}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          className="w-full py-3 px-4 bg-[#C9A84C] text-black font-medium rounded-lg hover:bg-[#C9A84C]/90 focus:outline-none focus:ring-2 focus:ring-[#C9A84C]/50 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {loading ? (
            <>
              <div className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
              Verifying...
            </>
          ) : (
            <>
              Verify Code
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </motion.button>
      </form>

      <div className="mt-6 flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="text-[12px] text-neutral-500 hover:text-neutral-300 transition-colors"
        >
          Back to {mode === 'registration' ? 'Sign Up' : 'Sign In'}
        </button>

        <button
          type="button"
          onClick={handleResend}
          disabled={resendTimer > 0 || resendLoading}
          className="flex items-center gap-1.5 text-[12px] text-[#C9A84C] hover:text-[#C9A84C]/80 transition-colors disabled:text-neutral-600 disabled:cursor-not-allowed"
        >
          <RefreshCw size={12} className={`${resendLoading ? 'animate-spin' : ''}`} />
          {resendTimer > 0 ? `Resend in ${resendTimer}s` : 'Resend Code'}
        </button>
      </div>
    </motion.div>
  );
}
