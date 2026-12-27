import React, { useMemo, useState } from 'react';
import { Eye, ExternalLink, Link2, Play, Radio, Tv2, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../services/api';

interface LiveVideoPlayerProps {
  matchId: string;
  matchName: string;
  serverStreamUrl?: string | null;
  onlineCount: number;
  onStreamSaved?: () => Promise<unknown>;
}

interface ParsedStream {
  kind: 'youtube' | 'video' | 'iframe';
  src: string;
  original: string;
}

function parseStreamUrl(raw: string): ParsedStream | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');

  // YouTube watch / live / shorts / youtu.be / embed
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    const watchId = parsed.searchParams.get('v');
    if (watchId && /^[\w-]{6,20}$/.test(watchId)) {
      return {
        kind: 'youtube',
        src: `https://www.youtube.com/embed/${watchId}?autoplay=1&rel=0`,
        original: trimmed,
      };
    }
    const pathMatch = parsed.pathname.match(/^\/(live|embed|shorts)\/([\w-]{6,20})/);
    if (pathMatch?.[2]) {
      return {
        kind: 'youtube',
        src: `https://www.youtube.com/embed/${pathMatch[2]}?autoplay=1&rel=0`,
        original: trimmed,
      };
    }
  }

  if (host === 'youtu.be') {
    const shortId = parsed.pathname.slice(1).split('/')[0];
    if (shortId && /^[\w-]{6,20}$/.test(shortId)) {
      return {
        kind: 'youtube',
        src: `https://www.youtube.com/embed/${shortId}?autoplay=1&rel=0`,
        original: trimmed,
      };
    }
  }

  // Vimeo
  if (host === 'vimeo.com') {
    const vimeoId = parsed.pathname.slice(1).split('/')[0];
    if (/^\d+$/.test(vimeoId)) {
      return {
        kind: 'iframe',
        src: `https://player.vimeo.com/video/${vimeoId}?autoplay=1`,
        original: trimmed,
      };
    }
  }

  // Direct video / HLS
  if (/\.(mp4|webm|ogg|m3u8)(\?|#|$)/i.test(parsed.pathname + parsed.search)) {
    return {
      kind: 'video',
      src: trimmed,
      original: trimmed,
    };
  }

  // Generic https embed URL
  return {
    kind: 'iframe',
    src: trimmed,
    original: trimmed,
  };
}

export const LiveVideoPlayer: React.FC<LiveVideoPlayerProps> = ({
  matchId,
  matchName,
  serverStreamUrl,
  onlineCount,
  onStreamSaved,
}) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === 'ADMIN';

  const [localUrl, setLocalUrl] = useState<string | null>(null);
  const [inputUrl, setInputUrl] = useState<string>(serverStreamUrl || '');
  const [editing, setEditing] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);

  const activeRawUrl = localUrl !== null ? localUrl : serverStreamUrl || '';
  const stream = useMemo(() => parseStreamUrl(activeRawUrl), [activeRawUrl]);

  const handleLoad = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inputUrl.trim();
    const parsed = parseStreamUrl(cleaned);
    if (!parsed) {
      toast('Please enter a valid YouTube, .mp4/.webm/.m3u8, or https:// stream URL.', 'error');
      return;
    }

    if (isAdmin) {
      setSaving(true);
      try {
        await api.setStreamUrl(matchId, cleaned);
        setLocalUrl(cleaned);
        setEditing(false);
        await onStreamSaved?.();
        toast('Live stream saved and pushed to all viewers!', 'success');
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Unable to save stream URL.', 'error');
      } finally {
        setSaving(false);
      }
    } else {
      setLocalUrl(cleaned);
      setEditing(false);
      toast('Stream loaded in your player.', 'success');
    }
  };

  const handleClear = async () => {
    if (isAdmin && serverStreamUrl) {
      setSaving(true);
      try {
        await api.setStreamUrl(matchId, null);
        setLocalUrl(null);
        setInputUrl('');
        await onStreamSaved?.();
        toast('Live stream cleared for all viewers.', 'info');
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Unable to clear stream.', 'error');
      } finally {
        setSaving(false);
      }
    } else {
      setLocalUrl('');
      setInputUrl('');
    }
    setEditing(false);
  };

  return (
    <section className="overflow-hidden rounded-3xl border border-slate-700/60 bg-[#050912] shadow-2xl">
      {/* Slim header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 bg-navy-950/90 px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          {stream ? (
            <span className="inline-flex items-center gap-1.5 rounded-md bg-dangerbuzz px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
              <Radio className="h-3 w-3 live-dot" />
              Live Video
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-md bg-navy-800 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-300 border border-slate-700">
              <Tv2 className="h-3 w-3 text-limebuzz" />
              Match Stream Player
            </span>
          )}
          <span className="hidden text-xs font-semibold text-slate-300 sm:inline">{matchName}</span>
          <span className="inline-flex items-center gap-1 rounded-full border border-limebuzz/30 bg-limebuzz/10 px-2.5 py-0.5 font-mono text-[10px] font-bold text-limebuzz">
            <Eye className="h-3 w-3" />
            {onlineCount} watching
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {stream && (
            <>
              <a
                href={stream.original}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700/70 bg-navy-900 px-2.5 py-1 text-[11px] font-semibold text-slate-300 transition hover:border-cyanbuzz/50 hover:text-cyanbuzz"
              >
                <ExternalLink className="h-3 w-3" />
                Source
              </a>
              <button
                onClick={() => {
                  setInputUrl(activeRawUrl);
                  setEditing((v) => !v);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700/70 bg-navy-900 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-limebuzz/50 hover:text-limebuzz"
              >
                <Link2 className="h-3 w-3" />
                Change Stream
              </button>
              <button
                disabled={saving}
                onClick={() => void handleClear()}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700/70 bg-navy-900 text-slate-400 transition hover:border-dangerbuzz/50 hover:text-dangerbuzz"
                title="Remove stream"
                aria-label="Clear stream URL"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Inline stream URL editor when changing an active stream */}
      {stream && editing && (
        <form
          onSubmit={(e) => void handleLoad(e)}
          className="flex flex-wrap items-center gap-2 border-b border-slate-800 bg-navy-900 px-4 py-2.5"
        >
          <input
            type="url"
            value={inputUrl}
            onChange={(e) => setInputUrl(e.target.value)}
            placeholder="Paste YouTube Live, .mp4/.webm/.m3u8, or https:// embed URL"
            className="min-w-[240px] flex-1 rounded-xl border border-slate-700 bg-navy-950 px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-limebuzz focus:outline-none"
          />
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-limebuzz px-4 py-2 text-xs font-extrabold text-navy-950 transition hover:bg-[#c8ff5f] disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {isAdmin ? 'Save for All Viewers' : 'Load Stream'}
          </button>
        </form>
      )}

      {/* 16:9 Video Stage */}
      {stream ? (
        <div className="relative aspect-video w-full bg-black">
          {stream.kind === 'video' ? (
            <video
              key={stream.src}
              src={stream.src}
              controls
              autoPlay
              playsInline
              className="h-full w-full object-contain"
            >
              Your browser cannot play this video stream directly. Open the Source link above.
            </video>
          ) : (
            <iframe
              key={stream.src}
              src={stream.src}
              title={matchName}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
              className="h-full w-full border-0"
            />
          )}
        </div>
      ) : (
        <div className="relative flex aspect-[16/7] min-h-[240px] w-full items-center justify-center overflow-hidden bg-navy-950 px-5 py-8">
          <img
            src="/images/stadium-banner.jpg"
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-25"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050912] via-[#050912]/75 to-[#050912]/65" />

          <div className="relative z-10 w-full max-w-xl text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-limebuzz/40 bg-limebuzz/15 text-limebuzz shadow-lime">
              <Play className="h-5 w-5" />
            </div>
            <h2 className="mt-3 font-display text-lg font-bold text-white sm:text-xl">
              Add a Live Cricket Stream URL
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              Paste a <strong>YouTube Live</strong> link, direct <strong>.mp4 / .webm / .m3u8</strong> video URL, or embed URL to watch inside the Match Centre.
              {isAdmin && ' As Admin, your URL is saved and broadcast live to all viewers.'}
            </p>

            <form
              onSubmit={(e) => void handleLoad(e)}
              className="mt-4 flex flex-col gap-2 sm:flex-row"
            >
              <input
                type="url"
                required
                value={inputUrl}
                onChange={(e) => setInputUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=... or .mp4 stream URL"
                className="flex-1 rounded-xl border border-slate-600/80 bg-navy-900/90 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-limebuzz focus:outline-none"
                aria-label="Live match stream URL"
              />
              <button
                type="submit"
                disabled={saving}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-limebuzz px-5 py-2.5 text-sm font-extrabold text-navy-950 shadow-lime transition hover:bg-[#c8ff5f] disabled:opacity-50"
              >
                <Play className="h-4 w-4" />
                {isAdmin ? 'Go Live for All' : 'Watch Stream'}
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};
