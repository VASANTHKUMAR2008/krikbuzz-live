import { BallEvent } from '../types';

export function formatBallLabel(ball: BallEvent): string {
  if (ball.wicket) return 'W';
  if (ball.extraType === 'WIDE') return ball.extras > 1 ? `${ball.extras}Wd` : 'Wd';
  if (ball.extraType === 'NO_BALL') return ball.runs > 0 ? `${ball.runs}Nb` : 'Nb';
  if (ball.extraType === 'BYE') return `${ball.extras}B`;
  if (ball.extraType === 'LEG_BYE') return `${ball.extras}Lb`;
  return String(ball.runs);
}

export function formatOverNotation(over: number, ball: number): string {
  return `${Math.max(0, over - 1)}.${ball}`;
}

export function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function formatRelativeStart(iso: string | null): string {
  if (!iso) return 'Scheduled';
  const diffMs = new Date(iso).getTime() - Date.now();
  if (diffMs <= 0) return 'Starting soon';
  const hrs = Math.floor(diffMs / 3600000);
  const mins = Math.floor((diffMs % 3600000) / 60000);
  if (hrs >= 24) return `In ${Math.floor(hrs / 24)}d`;
  if (hrs > 0) return `In ${hrs}h ${mins}m`;
  return `In ${mins}m`;
}

export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');
}

export const TEAM_STYLES: Record<string, { bg: string; text: string; ring: string; flag: string }> = {
  IND: { bg: 'from-blue-600 to-sky-500', text: 'text-white', ring: 'border-sky-400/50', flag: 'IN' },
  AUS: { bg: 'from-amber-400 to-yellow-500', text: 'text-slate-950', ring: 'border-amber-300/60', flag: 'AU' },
  ENG: { bg: 'from-rose-600 to-blue-700', text: 'text-white', ring: 'border-rose-400/50', flag: 'EN' },
  RSA: { bg: 'from-emerald-600 to-lime-500', text: 'text-white', ring: 'border-emerald-400/50', flag: 'ZA' },
  NZ: { bg: 'from-slate-700 to-slate-900', text: 'text-white', ring: 'border-slate-400/40', flag: 'NZ' },
  PAK: { bg: 'from-green-700 to-emerald-500', text: 'text-white', ring: 'border-green-400/50', flag: 'PK' },
};
