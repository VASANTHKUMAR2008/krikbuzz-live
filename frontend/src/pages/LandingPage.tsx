import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Activity, ArrowRight, Bot, Flame, Radio, ShieldCheck, Trophy, Zap } from 'lucide-react';
import { api } from '../services/api';
import { MatchCard } from '../components/MatchCard';
import { TeamCrest } from '../components/TeamCrest';

const TOURNAMENTS = [
  { name: 'Krikbuzz Champions T20', teams: '8 Teams', stage: 'Live Group Stage' },
  { name: 'Champions Trophy 2026', teams: '8 Teams', stage: 'Finals Completed' },
  { name: 'Pacific Tri-Nation Cup', teams: '3 Teams', stage: 'Starting Tomorrow' },
];

export const LandingPage: React.FC = () => {
  const { data: matchesRes, isLoading } = useQuery({
    queryKey: ['matches'],
    queryFn: api.listMatches,
    refetchInterval: 4000,
  });

  const { data: health } = useQuery({
    queryKey: ['health'],
    queryFn: api.health,
    refetchInterval: 8000,
  });

  const matches = matchesRes?.matches || [];
  const liveMatches = matches.filter((m) => m.status === 'LIVE');
  const upcomingMatches = matches.filter((m) => m.status === 'UPCOMING');
  const completedMatches = matches.filter((m) => m.status === 'COMPLETED');
  const featured = liveMatches[0] || matches[0];

  return (
    <div className="space-y-12 pb-8">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-700/50 bg-navy-900 p-6 sm:p-10 lg:p-14">
        <img
          src="/images/stadium-banner.jpg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-35"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#080D18] via-[#080D18]/85 to-[#080D18]/45" />
        <div className="pointer-events-none absolute -right-20 -top-20 h-96 w-96 rounded-full bg-limebuzz/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-10 h-80 w-80 rounded-full bg-cyanbuzz/12 blur-3xl" />

        <div className="relative grid gap-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
            >
              <span className="inline-flex items-center gap-2 rounded-full border border-limebuzz/35 bg-limebuzz/10 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-limebuzz">
                <Radio className="h-3.5 w-3.5 live-dot" />
                Live Ball-by-Ball · Sub-Second WebSockets
              </span>

              <h1 className="mt-5 font-display text-4xl font-bold leading-[1.06] tracking-tight text-white sm:text-5xl lg:text-6xl">
                EVERY BALL.
                <br />
                EVERY MOMENT.
                <br />
                <span className="bg-gradient-to-r from-limebuzz via-[#d9ff8f] to-cyanbuzz bg-clip-text text-transparent">
                  LIVE.
                </span>
              </h1>

              <p className="mt-4 max-w-xl text-base text-slate-300 sm:text-lg">
                Your cricket universe, powered by real-time data and AI. Predict overs, compete on the live leaderboard, chat with fans, and ask Krikbuzz AI verified match stats.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link
                  to="/matches/demo"
                  className="inline-flex items-center gap-2 rounded-xl bg-limebuzz px-6 py-3.5 text-sm font-extrabold text-navy-950 shadow-lime transition hover:bg-[#c8ff5f]"
                >
                  <Flame className="h-4 w-4" />
                  Watch Live
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/matches"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-600/70 bg-navy-800/80 px-6 py-3.5 text-sm font-bold text-white transition hover:border-cyanbuzz/60 hover:text-cyanbuzz"
                >
                  Explore Matches
                </Link>
              </div>
            </motion.div>
          </div>

          {/* Live spotlight scoreboard card */}
          <div className="lg:col-span-5">
            {featured ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.45, delay: 0.08 }}
                className="glass-panel rounded-3xl p-6 shadow-2xl"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {featured.series}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-dangerbuzz/20 px-2.5 py-0.5 text-[10px] font-bold uppercase text-dangerbuzz">
                    <span className="h-1.5 w-1.5 rounded-full bg-dangerbuzz live-dot" />
                    {featured.status}
                  </span>
                </div>

                <div className="mt-5 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <TeamCrest short={featured.summary?.battingShort || featured.teamAShort} size="md" />
                    <div>
                      <div className="font-display text-lg font-bold text-white">
                        {featured.summary?.battingShort || featured.teamAShort}
                      </div>
                      <div className="text-xs text-slate-400">
                        vs {featured.summary?.bowlingShort || featured.teamBShort}
                      </div>
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-3xl font-extrabold text-limebuzz">
                      {featured.summary ? `${featured.summary.runs}/${featured.summary.wickets}` : '0/0'}
                    </div>
                    <div className="text-xs text-slate-300">
                      Overs {featured.summary?.oversDisplay || '0.0'} · CRR{' '}
                      {featured.summary?.runRate.toFixed(2) || '0.00'}
                    </div>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-3 gap-2 border-t border-slate-700/50 pt-4 text-center text-xs">
                  <div className="rounded-xl bg-navy-900/80 p-2.5">
                    <div className="font-mono font-bold text-white">
                      #{featured.summary?.latestSeq ?? 0}
                    </div>
                    <div className="text-[10px] text-slate-400">Seq Cursor</div>
                  </div>
                  <div className="rounded-xl bg-navy-900/80 p-2.5">
                    <div className="font-mono font-bold text-cyanbuzz">
                      {health?.onlineDemoFans ?? 1}
                    </div>
                    <div className="text-[10px] text-slate-400">Fans Live</div>
                  </div>
                  <div className="rounded-xl bg-navy-900/80 p-2.5">
                    <div className="font-mono font-bold text-limebuzz">&lt;20ms</div>
                    <div className="text-[10px] text-slate-400">WS Latency</div>
                  </div>
                </div>

                <Link
                  to={`/matches/${featured.id}`}
                  className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-navy-700/90 py-2.5 text-sm font-bold text-white transition hover:bg-limebuzz hover:text-navy-950"
                >
                  Enter Live Match Centre
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </motion.div>
            ) : (
              <div className="glass-panel h-64 animate-pulse rounded-3xl" />
            )}
          </div>
        </div>
      </section>

      {/* Feature pillars */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: <Zap className="h-5 w-5 text-limebuzz" />, title: 'Real-Time Replay', desc: 'Gap-free WebSocket sequence replay on every reconnect.' },
          { icon: <Bot className="h-5 w-5 text-cyanbuzz" />, title: 'Grounded Ask AI', desc: 'Answers strictly from database facts with zero hallucinations.' },
          { icon: <Trophy className="h-5 w-5 text-amber-300" />, title: 'Over Predictions', desc: 'Score 10 pts exact, 3 pts adjacent on a live leaderboard.' },
          { icon: <ShieldCheck className="h-5 w-5 text-emerald-400" />, title: 'Moderated Chat', desc: 'Server-side rate limiting & HTTP 422 AI abuse filtering.' },
        ].map((f) => (
          <div key={f.title} className="card-surface rounded-2xl p-5">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-navy-900">
              {f.icon}
            </div>
            <h3 className="mt-3 font-display text-sm font-bold text-white">{f.title}</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">{f.desc}</p>
          </div>
        ))}
      </section>

      {/* Matchday action highlights */}
      <section className="grid gap-4 md:grid-cols-3">
        {[
          { img: '/images/batter-action.jpg', tag: 'Batting', title: 'Live Shot Tracking & Strike Rate' },
          { img: '/images/bowler-action.jpg', tag: 'Bowling', title: 'Spell Economy & Over Transitions' },
          { img: '/images/wicket-moment.jpg', tag: 'Alerts', title: 'Instant Wicket Push Notifications' },
        ].map((item) => (
          <Link
            key={item.title}
            to="/matches/demo"
            className="group relative h-44 overflow-hidden rounded-2xl border border-slate-700/50 bg-navy-900"
          >
            <img
              src={item.img}
              alt={item.title}
              className="h-full w-full object-cover object-center transition duration-500 group-hover:scale-105"
              loading="lazy"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#080D18] via-[#080D18]/45 to-transparent" />
            <div className="absolute bottom-3.5 left-4 right-4">
              <span className="inline-block rounded-full bg-limebuzz/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-limebuzz border border-limebuzz/30">
                {item.tag}
              </span>
              <div className="mt-1 font-display text-sm font-bold text-white">{item.title}</div>
            </div>
          </Link>
        ))}
      </section>

      {/* Live Matches */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-display text-xl font-bold text-white">
            <Activity className="h-5 w-5 text-dangerbuzz" />
            Live Matches
          </h2>
          <Link to="/matches" className="text-xs font-semibold text-limebuzz hover:underline">
            View all matches
          </Link>
        </div>
        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2].map((n) => (
              <div key={n} className="h-52 animate-pulse rounded-2xl bg-navy-800/70" />
            ))}
          </div>
        ) : liveMatches.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {liveMatches.map((m) => (
              <MatchCard key={m.id} match={m} />
            ))}
          </div>
        ) : (
          <div className="card-surface rounded-2xl p-8 text-center text-sm text-slate-400">
            No live matches right now. Check upcoming fixtures below.
          </div>
        )}
      </section>

      {/* Upcoming & Results */}
      <section className="grid gap-8 lg:grid-cols-2">
        <div className="space-y-4">
          <h2 className="font-display text-xl font-bold text-white">Upcoming Matches</h2>
          <div className="space-y-4">
            {upcomingMatches.map((m) => (
              <MatchCard key={m.id} match={m} />
            ))}
          </div>
        </div>
        <div className="space-y-4">
          <h2 className="font-display text-xl font-bold text-white">Recent Results</h2>
          <div className="space-y-4">
            {completedMatches.map((m) => (
              <MatchCard key={m.id} match={m} />
            ))}
          </div>
          <div className="card-surface rounded-2xl p-5">
            <h3 className="font-display text-sm font-bold text-white">Featured Tournaments</h3>
            <div className="mt-3 space-y-2.5">
              {TOURNAMENTS.map((t) => (
                <div
                  key={t.name}
                  className="flex items-center justify-between rounded-xl border border-slate-700/40 bg-navy-900/70 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-100">{t.name}</div>
                    <div className="text-[11px] text-slate-400">{t.teams}</div>
                  </div>
                  <span className="rounded-full bg-cyanbuzz/10 px-2.5 py-0.5 text-[10px] font-semibold text-cyanbuzz">
                    {t.stage}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
