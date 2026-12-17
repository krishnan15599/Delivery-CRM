import React, { useMemo, useState } from 'react';
import { Lock, Eye, EyeOff, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { authService } from '../../services/authService';
import { useToast } from '../../components/common';

const extractAccessToken = (): string => {
  const hash = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : window.location.hash;
  const hashParams = new URLSearchParams(hash);
  const queryParams = new URLSearchParams(window.location.search);
  return hashParams.get('access_token') || queryParams.get('access_token') || queryParams.get('token') || '';
};

export const ResetPassword: React.FC = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const accessToken = useMemo(() => extractAccessToken(), []);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) {
      toast.error('Reset link is missing or expired. Please request a new one.');
      return;
    }
    if (password.length < 8) {
      toast.error('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      toast.error('Passwords do not match.');
      return;
    }

    try {
      setSubmitting(true);
      const message = await authService.resetPassword(accessToken, password);
      toast.success(message);
      setDone(true);
      setTimeout(() => navigate('/login', { replace: true }), 1800);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full bg-[#f3f0ff] flex items-center justify-center p-4 font-sans antialiased">
      <div className="w-full max-w-[430px] bg-white rounded-[24px] shadow-[0_15px_45px_rgba(29,104,242,0.08)] border border-slate-100 p-6 sm:p-9">
        {done ? (
          <div className="text-center space-y-4 py-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-extrabold text-slate-900">Password Updated</h2>
            <p className="text-xs text-slate-500">
              Your password has been reset. Redirecting you to sign in...
            </p>
            <Link
              to="/login"
              className="inline-flex items-center justify-center gap-1.5 text-xs font-bold text-[#6e4fe0] hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Go to Sign in
            </Link>
          </div>
        ) : (
          <>
            <div className="mb-5">
              <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">Set new password</h2>
              <p className="text-xs text-slate-500 mt-1">
                Enter a new password (minimum 8 characters) for your Delivery CRM account.
              </p>
            </div>

            {!accessToken ? (
              <div className="space-y-4">
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  This password reset link is invalid or has expired. Please return to sign in and request a new reset link.
                </div>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6e4fe0] hover:underline"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign in
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">New Password</label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      minLength={8}
                      required
                      placeholder="Minimum 8 characters"
                      className="block w-full pl-10 pr-10 py-2.5 bg-[#faf9ff] border border-slate-200/90 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#6e4fe0]/30 focus:border-[#6e4fe0] focus:bg-white transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 pr-3 flex items-center cursor-pointer text-slate-400 hover:text-slate-600"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">Confirm Password</label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      minLength={8}
                      required
                      placeholder="Re-enter your new password"
                      className="block w-full pl-10 pr-3.5 py-2.5 bg-[#faf9ff] border border-slate-200/90 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#6e4fe0]/30 focus:border-[#6e4fe0] focus:bg-white transition-all"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 px-4 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-[#6e4fe0] to-[#8466ec] hover:from-[#5b3cc6] hover:to-[#6e4fe0] transition-all shadow-md shadow-brand-500/25 cursor-pointer disabled:opacity-60"
                >
                  {submitting ? 'Updating password...' : 'Reset Password'}
                </button>

                <div className="text-center pt-1">
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#6e4fe0]"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign in
                  </Link>
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default ResetPassword;
