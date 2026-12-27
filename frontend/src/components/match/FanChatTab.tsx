import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Send, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ApiError, api } from '../../services/api';
import { ChatMessage } from '../../types';
import { formatTime, getInitials } from '../../utils/format';

const EMOJIS = ['🔥', '🏏', '💥', '👏', '🎉', '😱', '🙌', '⚡'];

interface FanChatTabProps {
  matchId: string;
  messages: ChatMessage[];
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  onlineCount: number;
}

export const FanChatTab: React.FC<FanChatTabProps> = ({
  matchId,
  messages,
  setMessages,
  onlineCount,
}) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [modError, setModError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    if (!user) {
      toast('Please log in to post in Fan Chat.', 'warning');
      return;
    }

    setSending(true);
    setModError(null);
    try {
      const res = await api.sendChat(matchId, trimmed);
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
      setText('');
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        setModError(err.message);
        toast(`Moderated (422): ${err.message}`, 'error');
      } else if (err instanceof ApiError && err.status === 429) {
        setModError(err.message);
        toast(err.message, 'warning');
      } else {
        toast(err instanceof Error ? err.message : 'Message could not be sent', 'error');
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex h-[560px] flex-col overflow-hidden rounded-2xl border border-slate-700/50 bg-navy-900/90">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-navy-950/70 px-5 py-3">
        <div className="flex items-center gap-2">
          <span className="font-display text-sm font-bold text-white">Live Fan Chat</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-limebuzz/15 px-2.5 py-0.5 text-[11px] font-semibold text-limebuzz">
            <Users className="h-3 w-3" />
            {onlineCount} online
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
          <ShieldCheck className="h-3.5 w-3.5 text-cyanbuzz" />
          AI moderated · max 5 msgs / 10s
        </span>
      </div>

      {/* Messages */}
      <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center text-sm text-slate-500">
            <p>Stadium chat is quiet so far.</p>
            <p className="mt-1 text-xs">Be the first to react to the match!</p>
          </div>
        ) : (
          messages.map((m) => {
            const mine = user?.id === m.userId;
            return (
              <div key={m.id} className={`flex items-start gap-2.5 ${mine ? 'flex-row-reverse' : ''}`}>
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                    m.userRole === 'ADMIN'
                      ? 'bg-cyanbuzz text-navy-950'
                      : mine
                        ? 'bg-limebuzz text-navy-950'
                        : 'bg-navy-700 text-slate-200'
                  }`}
                >
                  {getInitials(m.userName)}
                </span>
                <div className={`max-w-[78%] ${mine ? 'items-end text-right' : ''}`}>
                  <div className="mb-1 flex items-center gap-2 text-[11px]">
                    <span className="font-semibold text-slate-200">{m.userName}</span>
                    {m.userRole === 'ADMIN' && (
                      <span className="rounded bg-cyanbuzz/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-cyanbuzz">
                        Admin
                      </span>
                    )}
                    <span className="text-slate-500">{formatTime(m.createdAt)}</span>
                  </div>
                  <div
                    className={`inline-block rounded-2xl px-3.5 py-2 text-left text-sm ${
                      mine
                        ? 'rounded-tr-sm bg-limebuzz/15 text-[#F5F7FA] border border-limebuzz/30'
                        : 'rounded-tl-sm bg-navy-800 text-slate-100 border border-slate-700/50'
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Moderation feedback banner */}
      {modError && (
        <div className="border-t border-dangerbuzz/30 bg-dangerbuzz/10 px-4 py-2 text-xs text-red-200">
          {modError}
        </div>
      )}

      {/* Composer */}
      <div className="border-t border-slate-800 bg-navy-950/70 p-3">
        {user ? (
          <>
            <div className="mb-2 flex items-center gap-1 overflow-x-auto pb-0.5">
              {EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setText((t) => `${t}${em}`)}
                  className="rounded-lg bg-navy-800 px-2 py-1 text-sm transition hover:bg-navy-700"
                  aria-label={`Insert ${em}`}
                >
                  {em}
                </button>
              ))}
            </div>
            <form onSubmit={handleSend} className="flex items-center gap-2">
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={280}
                placeholder="React to the match..."
                className="flex-1 rounded-xl border border-slate-700/70 bg-navy-900 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-limebuzz focus:outline-none"
                aria-label="Chat message input"
              />
              <button
                type="submit"
                disabled={sending || !text.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-limebuzz px-4 py-2.5 text-sm font-bold text-navy-950 transition hover:bg-[#c8ff5f] disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                Send
              </button>
            </form>
          </>
        ) : (
          <div className="flex items-center justify-between gap-3 px-2 py-1 text-xs text-slate-300">
            <span>Sign in to join the live fan conversation.</span>
            <Link to="/login" className="rounded-lg bg-limebuzz px-3.5 py-1.5 font-bold text-navy-950">
              Login to Chat
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};
