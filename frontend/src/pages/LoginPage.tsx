import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogIn } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { BrandLogo } from '../components/BrandLogo';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await login(email, password);
      toast(`Welcome back, ${user.name}!`, 'success');
      navigate(user.role === 'ADMIN' ? '/admin' : '/matches/demo');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-8">
      <div className="rounded-3xl border border-slate-700/50 bg-navy-900/95 p-7 shadow-2xl">
        <div className="mb-6 flex flex-col items-center text-center">
          <BrandLogo />
          <h1 className="mt-5 font-display text-2xl font-bold text-white">Welcome Back</h1>
          <p className="mt-1 text-sm text-slate-400">Sign in to predict overs, chat live, and track points.</p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-dangerbuzz/40 bg-dangerbuzz/10 px-3.5 py-2.5 text-xs text-red-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="mb-1.5 block text-xs font-semibold text-slate-300">
              Email Address
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="fan@krikbuzz.live"
              className="w-full rounded-xl border border-slate-700/70 bg-navy-950 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-limebuzz focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="mb-1.5 block text-xs font-semibold text-slate-300">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-slate-700/70 bg-navy-950 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-limebuzz focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-limebuzz py-3 text-sm font-extrabold text-navy-950 shadow-lime transition hover:bg-[#c8ff5f] disabled:opacity-60"
          >
            <LogIn className="h-4 w-4" />
            {submitting ? 'Signing in...' : 'Login'}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-400">
          New to Krikbuzz Live?{' '}
          <Link to="/signup" className="font-semibold text-limebuzz hover:underline">
            Create a Fan Account
          </Link>
        </p>

        <div className="mt-5 rounded-xl border border-slate-800 bg-navy-950/70 p-3 text-[11px] text-slate-400">
          <div className="font-semibold text-slate-300">Demo Seeded Fan Account:</div>
          <div className="mt-0.5 font-mono">arjun@krikbuzz.live / Fan@12345</div>
        </div>
      </div>
    </div>
  );
};
