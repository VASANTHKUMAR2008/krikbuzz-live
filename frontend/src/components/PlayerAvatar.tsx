import React, { useState } from 'react';
import { getInitials } from '../utils/format';

interface PlayerAvatarProps {
  name: string;
  teamShort?: string;
  role?: 'batter' | 'bowler';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  active?: boolean;
}

const IND_BATTERS = ['rohit', 'virat', 'suryakumar', 'hardik', 'rishabh', 'ravindra', 'axar'];
const IND_BOWLERS = ['jasprit', 'bumrah', 'arshdeep', 'siraj', 'kuldeep'];
const AUS_BATTERS = ['travis', 'mitchell marsh', 'steve', 'glenn', 'josh inglis', 'tim'];
const AUS_BOWLERS = ['mitchell starc', 'starc', 'pat', 'cummins', 'hazlewood', 'zampa', 'stoinis'];

function resolvePlayerPhoto(name: string, teamShort?: string, role?: 'batter' | 'bowler'): string | null {
  const n = name.toLowerCase();
  const t = (teamShort || '').toUpperCase();

  // India players
  if (IND_BOWLERS.some((k) => n.includes(k)) || (t === 'IND' && role === 'bowler')) {
    return '/images/ind-bowler-1.jpg';
  }
  if (IND_BATTERS.some((k) => n.includes(k)) || t === 'IND') {
    if (n.includes('virat') || n.includes('hardik') || n.includes('axar')) {
      return '/images/ind-batter-2.jpg';
    }
    return '/images/ind-batter-1.jpg';
  }

  // Australia players
  if (AUS_BOWLERS.some((k) => n.includes(k)) || (t === 'AUS' && role === 'bowler')) {
    return '/images/aus-bowler-1.jpg';
  }
  if (AUS_BATTERS.some((k) => n.includes(k)) || t === 'AUS') {
    if (n.includes('marsh') || n.includes('maxwell') || n.includes('stoinis') || n.includes('david')) {
      return '/images/aus-allrounder-1.jpg';
    }
    return '/images/aus-batter-1.jpg';
  }

  return null;
}

export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({
  name,
  teamShort,
  role = 'batter',
  size = 'md',
  active = false,
}) => {
  const [imgError, setImgError] = useState(false);
  const src = resolvePlayerPhoto(name, teamShort, role);

  const dims =
    size === 'xs'
      ? 'h-7 w-7 text-[10px]'
      : size === 'sm'
        ? 'h-9 w-9 text-[11px]'
        : size === 'lg'
          ? 'h-14 w-14 text-sm'
          : 'h-11 w-11 text-xs';

  const ringClass = active
    ? 'ring-2 ring-limebuzz shadow-lime'
    : role === 'bowler'
      ? 'ring-1 ring-cyanbuzz/50'
      : 'ring-1 ring-slate-600/60';

  const isAus = (teamShort || '').toUpperCase() === 'AUS';
  const fallbackBg = isAus
    ? 'bg-gradient-to-br from-amber-400 to-emerald-600 text-navy-950'
    : 'bg-gradient-to-br from-sky-500 to-blue-700 text-white';

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-navy-900 ${dims} ${ringClass}`}
    >
      {src && !imgError ? (
        <img
          src={src}
          alt={name}
          onError={() => setImgError(true)}
          className="h-full w-full object-cover object-top"
          loading="lazy"
        />
      ) : (
        <span className={`flex h-full w-full items-center justify-center font-bold ${fallbackBg}`}>
          {getInitials(name)}
        </span>
      )}
    </div>
  );
};
