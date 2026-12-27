import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { LogOut, Menu, Shield, Trophy, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getInitials } from '../utils/format';
import { BrandLogo } from './BrandLogo';

export const Navbar: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `rounded-lg px-3 py-1.5 text-sm font-medium transition ${
      isActive
        ? 'bg-limebuzz/15 text-limebuzz'
        : 'text-slate-300 hover:bg-navy-800 hover:text-white'
    }`;

  const handleLogout = () => {
    logout();
    setMenuOpen(false);
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-50 border-b border-slate-800/80 bg-navy-950/90 backdrop-blur-lg">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="shrink-0" onClick={() => setMenuOpen(false)}>
          <BrandLogo />
        </Link>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
          <NavLink to="/matches/demo" className={navClass}>
            Live Centre
          </NavLink>
          <NavLink to="/matches" end className={navClass}>
            All Matches
          </NavLink>
          <NavLink to="/leaderboard" className={navClass}>
            <span className="inline-flex items-center gap-1.5">
              <Trophy className="h-3.5 w-3.5" />
              Leaderboard
            </span>
          </NavLink>
          {user?.role === 'ADMIN' && (
            <NavLink to="/admin" className={navClass}>
              <span className="inline-flex items-center gap-1.5">
                <Shield className="h-3.5 w-3.5 text-cyanbuzz" />
                Admin
              </span>
            </NavLink>
          )}
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          {user ? (
            <>
              <div className="flex items-center gap-2 rounded-full border border-slate-700/60 bg-navy-900 py-1 pl-1.5 pr-3">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-limebuzz text-xs font-bold text-navy-950">
                  {getInitials(user.name)}
                </span>
                <div className="leading-tight">
                  <div className="text-xs font-semibold text-white">{user.name}</div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-cyanbuzz">
                    {user.role}
                  </div>
                </div>
              </div>
              <button
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/70 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:border-dangerbuzz/50 hover:text-dangerbuzz"
                aria-label="Log out"
              >
                <LogOut className="h-3.5 w-3.5" />
                Logout
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="rounded-lg px-3.5 py-2 text-sm font-semibold text-slate-200 transition hover:bg-navy-800 hover:text-white"
              >
                Login
              </Link>
              <Link
                to="/signup"
                className="rounded-lg bg-limebuzz px-4 py-2 text-sm font-bold text-navy-950 shadow-lime transition hover:bg-[#c8ff5f]"
              >
                Sign Up
              </Link>
            </>
          )}
        </div>

        <button
          onClick={() => setMenuOpen((o) => !o)}
          className="inline-flex items-center justify-center rounded-lg border border-slate-700/60 p-2 text-slate-200 md:hidden"
          aria-label="Toggle navigation menu"
          aria-expanded={menuOpen}
        >
          {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {menuOpen && (
        <div className="border-t border-slate-800 bg-navy-900 px-4 py-3 md:hidden">
          <div className="flex flex-col gap-1">
            <NavLink to="/matches/demo" className={navClass} onClick={() => setMenuOpen(false)}>
              Live Match Centre
            </NavLink>
            <NavLink to="/matches" end className={navClass} onClick={() => setMenuOpen(false)}>
              All Matches
            </NavLink>
            <NavLink to="/leaderboard" className={navClass} onClick={() => setMenuOpen(false)}>
              Leaderboard
            </NavLink>
            {user?.role === 'ADMIN' && (
              <NavLink to="/admin" className={navClass} onClick={() => setMenuOpen(false)}>
                Admin Console
              </NavLink>
            )}
          </div>
          <div className="mt-3 flex items-center gap-2 border-t border-slate-800 pt-3">
            {user ? (
              <button
                onClick={handleLogout}
                className="w-full rounded-lg border border-dangerbuzz/40 py-2 text-sm font-semibold text-dangerbuzz"
              >
                Logout ({user.name})
              </button>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setMenuOpen(false)}
                  className="flex-1 rounded-lg border border-slate-700 py-2 text-center text-sm font-semibold text-slate-200"
                >
                  Login
                </Link>
                <Link
                  to="/signup"
                  onClick={() => setMenuOpen(false)}
                  className="flex-1 rounded-lg bg-limebuzz py-2 text-center text-sm font-bold text-navy-950"
                >
                  Sign Up
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
