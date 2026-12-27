import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { BrandLogo } from '../components/BrandLogo';

export const SignupPage: React.FC = () => {
  const { signup } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const user = await signup(name, email, password);
      toast(`Account created! Welcome, ${user.name}!`, 'success');
      navigate('/matches/demo');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Signup failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-6">
      <div className="rounded-3xl border border-slate-700/50 bg-navy-900/95 p-7 shadow-2xl">
        <div className="mb-6 flex flex-col items-center text-center">
          <BrandLogo />
          <h1 className="mt-5 font-display text-2xl font-bold text-white">Create Your Fan Account</h1>
          <p className="mt-1 text-sm text-slate-400">Join the live stadium chat and over prediction league.</p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-dangerbuzz/40 bg-dangerbuzz/10 px-3.5 py-2.5 text-xs text-red-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label htmlFor="signup-name" className="mb-1.5 block text-xs font-semibold text-slate-300">
              Full Name
            </label>
            <input
              id="signup-name"
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Priya Sharma"
              className="w-full rounded-xl border border-slate-700/70 bg-navy-950 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-limebuzz focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="signup-email" className="mb-1.5 block text-xs font-semibold text-slate-300">
              Email Address
            </label>
            <input
              id="signup-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="priya@example.com"
              className="w-full rounded-xl border border-slate-700/70 bg-navy-950 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-limebuzz focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="signup-password" className="mb-1.5 block text-xs font-semibold text-slate-300">
              Password
            </label>
            <input
              id="signup-password"
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min 6 characters"
              className="w-full rounded-xl border border-slate-700/70 bg-navy-950 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-limebuzz focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="signup-confirm" className="mb-1.5 block text-xs font-semibold text-slate-300">
              Confirm Password
            </label>
            <input
              id="signup-confirm"
              type="password"
              required
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Re-enter password"
              className="w-full rounded-xl border border-slate-700/70 bg-navy-950 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-limebuzz focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-limebuzz py-3 text-sm font-extrabold text-navy-950 shadow-lime transition hover:bg-[#c8ff5f] disabled:opacity-60"
          >
            <UserPlus className="h-4 w-4" />
            {submitting ? 'Creating account...' : 'Sign Up'}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-400">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-limebuzz hover:underline">
            Login here
          </Link>
        </p>
      </div>
    </div>
  );
};
