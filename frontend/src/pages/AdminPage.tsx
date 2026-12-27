import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Activity, Database, Play, RotateCcw, Shield, SkipForward, Sparkles, Square } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';

export const AdminPage: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);

  const { data: health, refetch: refetchHealth } = useQuery({
    queryKey: ['health'],
    queryFn: api.health,
    refetchInterval: 4000,
  });

  const { data: matchesRes, refetch: refetchMatches } = useQuery({
    queryKey: ['matches'],
    queryFn: api.listMatches,
    refetchInterval: 4000,
  });

  if (!user || user.role !== 'ADMIN') {
    return (
      <div className="card-surface mx-auto max-w-md rounded-3xl p-8 text-center">
        <Shield className="mx-auto h-10 w-10 text-dangerbuzz" />
        <h1 className="mt-3 font-display text-xl font-bold text-white">Admin Access Required</h1>
        <p className="mt-2 text-sm text-slate-400">
          This control console is protected by backend role-based authorization (`ADMIN`).
        </p>
        <Link
          to="/login"
          className="mt-5 inline-flex rounded-xl bg-limebuzz px-5 py-2.5 text-sm font-bold text-navy-950"
        >
          Login as Admin
        </Link>
      </div>
    );
  }

  const runAction = async (
    matchId: string,
    action: 'start' | 'stop' | 'step' | 'reset' | 'new_innings'
  ) => {
    setBusyId(`${matchId}:${action}`);
    try {
      await api.simulate(matchId, action);
      await Promise.all([refetchHealth(), refetchMatches()]);
      toast(`${matchId}: "${action}" succeeded`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Action failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2.5 font-display text-3xl font-bold text-white">
          <Shield className="h-7 w-7 text-cyanbuzz" />
          Admin Control Console
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Monitor backend health, database &amp; pub/sub mode, and control live match simulations.
        </p>
      </div>

      {/* System health cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card-surface rounded-2xl p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Activity className="h-4 w-4 text-limebuzz" /> API Status
          </div>
          <div className="mt-1.5 font-mono text-lg font-bold uppercase text-limebuzz">
            {health?.status || '...'}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">{health?.instanceId}</div>
        </div>

        <div className="card-surface rounded-2xl p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Database className="h-4 w-4 text-cyanbuzz" /> Database Mode
          </div>
          <div className="mt-1.5 font-mono text-sm font-bold text-white">
            {health?.database || '...'}
          </div>
        </div>

        <div className="card-surface rounded-2xl p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Activity className="h-4 w-4 text-amber-300" /> Pub/Sub Layer
          </div>
          <div className="mt-1.5 font-mono text-sm font-bold text-white">
            {health?.pubsub || '...'}
          </div>
        </div>

        <div className="card-surface rounded-2xl p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Sparkles className="h-4 w-4 text-limebuzz" /> AI Engine
          </div>
          <div className="mt-1.5 font-mono text-sm font-bold text-white">
            {health?.ai || '...'}
          </div>
        </div>
      </div>

      {/* Match simulation table */}
      <div className="overflow-hidden rounded-2xl border border-slate-700/50 bg-navy-800/85">
        <div className="border-b border-slate-700/50 bg-navy-900/70 px-5 py-3">
          <h2 className="font-display text-sm font-bold text-white">Match Simulators</h2>
        </div>
        <div className="divide-y divide-slate-800/70">
          {(matchesRes?.matches || []).map((m) => (
            <div key={m.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <Link
                    to={`/matches/${m.id}`}
                    className="font-display text-sm font-bold text-white hover:text-limebuzz"
                  >
                    {m.name}
                  </Link>
                  <span className="rounded bg-navy-900 px-2 py-0.5 font-mono text-[10px] text-slate-400">
                    {m.id}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      m.simulatorRunning
                        ? 'bg-limebuzz/20 text-limebuzz'
                        : 'bg-slate-700/60 text-slate-300'
                    }`}
                  >
                    {m.simulatorRunning ? 'SIM RUNNING' : m.status}
                  </span>
                </div>
                <div className="mt-1 font-mono text-xs text-slate-400">
                  {m.summary
                    ? `${m.summary.battingShort} ${m.summary.runs}/${m.summary.wickets} (${m.summary.oversDisplay}) · seq #${m.summary.latestSeq}`
                    : 'No deliveries yet'}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  disabled={busyId !== null}
                  onClick={() => runAction(m.id, 'start')}
                  className="inline-flex items-center gap-1 rounded-lg bg-limebuzz/20 px-3 py-1.5 text-xs font-semibold text-limebuzz hover:bg-limebuzz/30 disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5" /> Start
                </button>
                <button
                  disabled={busyId !== null}
                  onClick={() => runAction(m.id, 'stop')}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-400/20 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-400/30 disabled:opacity-50"
                >
                  <Square className="h-3.5 w-3.5" /> Pause
                </button>
                <button
                  disabled={busyId !== null}
                  onClick={() => runAction(m.id, 'step')}
                  className="inline-flex items-center gap-1 rounded-lg bg-cyanbuzz/20 px-3 py-1.5 text-xs font-semibold text-cyanbuzz hover:bg-cyanbuzz/30 disabled:opacity-50"
                >
                  <SkipForward className="h-3.5 w-3.5" /> Step Ball
                </button>
                <button
                  disabled={busyId !== null}
                  onClick={() => runAction(m.id, 'reset')}
                  className="inline-flex items-center gap-1 rounded-lg bg-dangerbuzz/20 px-3 py-1.5 text-xs font-semibold text-dangerbuzz hover:bg-dangerbuzz/30 disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
