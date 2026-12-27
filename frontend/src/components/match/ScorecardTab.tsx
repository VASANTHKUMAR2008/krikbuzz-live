import React, { useState } from 'react';
import { MatchSnapshot } from '../../types';
import { PlayerAvatar } from '../PlayerAvatar';

export const ScorecardTab: React.FC<{ snapshot: MatchSnapshot }> = ({ snapshot }) => {
  const [selectedInnings, setSelectedInnings] = useState<1 | 2>(
    snapshot.innings2 ? (snapshot.match.currentInnings === 2 ? 2 : 1) : 1
  );

  const innings = selectedInnings === 2 && snapshot.innings2 ? snapshot.innings2 : snapshot.innings1;

  return (
    <div className="space-y-5">
      {/* Innings selector */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => setSelectedInnings(1)}
          className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
            selectedInnings === 1
              ? 'bg-limebuzz text-navy-950'
              : 'border border-slate-700/60 bg-navy-800 text-slate-300 hover:text-white'
          }`}
        >
          1st Inn · {snapshot.innings1.battingShort} ({snapshot.innings1.runs}/{snapshot.innings1.wickets})
        </button>
        {snapshot.innings2 && (
          <button
            onClick={() => setSelectedInnings(2)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
              selectedInnings === 2
                ? 'bg-limebuzz text-navy-950'
                : 'border border-slate-700/60 bg-navy-800 text-slate-300 hover:text-white'
            }`}
          >
            2nd Inn · {snapshot.innings2.battingShort} ({snapshot.innings2.runs}/{snapshot.innings2.wickets})
          </button>
        )}
      </div>

      {/* Batting Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-700/40 bg-navy-800/80">
        <div className="flex items-center justify-between border-b border-slate-700/50 bg-navy-900/70 px-5 py-3">
          <h3 className="font-display text-sm font-bold text-white">
            {innings.battingTeam} — Batting
          </h3>
          <span className="font-mono text-xs font-bold text-limebuzz tabular-nums">
            {innings.runs}/{innings.wickets} ({innings.oversDisplay} ov · RR {innings.runRate.toFixed(2)})
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-700/40 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="px-5 py-3">Batter</th>
                <th className="px-3 py-3 text-right">R</th>
                <th className="px-3 py-3 text-right">B</th>
                <th className="px-3 py-3 text-right">4s</th>
                <th className="px-3 py-3 text-right">6s</th>
                <th className="px-5 py-3 text-right">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {innings.batters.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-6 text-center text-slate-500">
                    Waiting for first delivery...
                  </td>
                </tr>
              ) : (
                innings.batters.map((b) => (
                  <tr key={b.name} className="hover:bg-navy-700/30">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2.5">
                        <PlayerAvatar
                          name={b.name}
                          teamShort={innings.battingShort}
                          role="batter"
                          size="xs"
                          active={!b.out}
                        />
                        <div>
                          <div className="font-semibold text-white">
                            {b.name} {!b.out && <span className="text-limebuzz">*</span>}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {b.out ? b.dismissal : 'not out'}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-bold text-white tabular-nums">{b.runs}</td>
                    <td className="px-3 py-3 text-right font-mono text-slate-300 tabular-nums">{b.balls}</td>
                    <td className="px-3 py-3 text-right font-mono text-cyanbuzz tabular-nums">{b.fours}</td>
                    <td className="px-3 py-3 text-right font-mono text-limebuzz tabular-nums">{b.sixes}</td>
                    <td className="px-5 py-3 text-right font-mono text-slate-300 tabular-nums">{b.strikeRate.toFixed(1)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-700/50 bg-navy-900/50 px-5 py-3 text-xs text-slate-300">
          <span>
            Extras: <strong className="font-mono text-amber-300">{innings.extras.total}</strong>{' '}
            <span className="text-slate-400">
              (wd {innings.extras.wides}, nb {innings.extras.noBalls}, b {innings.extras.byes}, lb {innings.extras.legByes})
            </span>
          </span>
          <span className="font-mono font-bold text-white">
            Total: {innings.runs}/{innings.wickets} ({innings.oversDisplay} ov)
          </span>
        </div>
      </div>

      {/* Bowling Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-700/40 bg-navy-800/80">
        <div className="border-b border-slate-700/50 bg-navy-900/70 px-5 py-3">
          <h3 className="font-display text-sm font-bold text-white">
            {innings.bowlingTeam} — Bowling
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-700/40 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="px-5 py-3">Bowler</th>
                <th className="px-3 py-3 text-right">O</th>
                <th className="px-3 py-3 text-right">M</th>
                <th className="px-3 py-3 text-right">R</th>
                <th className="px-3 py-3 text-right">W</th>
                <th className="px-5 py-3 text-right">Econ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {innings.bowlers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-6 text-center text-slate-500">
                    No bowling spells yet.
                  </td>
                </tr>
              ) : (
                innings.bowlers.map((bw) => (
                  <tr key={bw.name} className="hover:bg-navy-700/30">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2.5">
                        <PlayerAvatar
                          name={bw.name}
                          teamShort={innings.bowlingShort}
                          role="bowler"
                          size="xs"
                        />
                        <span className="font-semibold text-white">{bw.name}</span>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-slate-300 tabular-nums">{bw.overs}</td>
                    <td className="px-3 py-3 text-right font-mono text-slate-300 tabular-nums">{bw.maidens}</td>
                    <td className="px-3 py-3 text-right font-mono text-slate-300 tabular-nums">{bw.runs}</td>
                    <td className="px-3 py-3 text-right font-mono font-bold text-cyanbuzz tabular-nums">{bw.wickets}</td>
                    <td className="px-5 py-3 text-right font-mono text-slate-300 tabular-nums">{bw.economy.toFixed(2)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Fall of wickets */}
      {innings.fallOfWickets.length > 0 && (
        <div className="card-surface rounded-2xl p-4">
          <h3 className="mb-3 font-display text-xs font-bold uppercase tracking-wider text-slate-400">
            Fall of Wickets
          </h3>
          <div className="flex flex-wrap gap-2">
            {innings.fallOfWickets.map((fow) => (
              <span
                key={fow.wicket}
                className="rounded-lg border border-dangerbuzz/30 bg-dangerbuzz/10 px-2.5 py-1 text-xs text-slate-200"
              >
                <strong className="font-mono text-dangerbuzz">
                  {fow.wicket}-{fow.score}
                </strong>{' '}
                {fow.batter} <span className="font-mono text-slate-400">({fow.over})</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
