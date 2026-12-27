import React, { useState } from 'react';
import { Bot, Database, Mic, Send, ShieldAlert, Sparkles } from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';

interface QaMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  grounded?: boolean;
  refusal?: boolean;
  sources?: string[];
  poweredBy?: string;
}

const SUGGESTIONS = [
  'Who is the top scorer?',
  'How many wickets have fallen?',
  'What is the current run rate?',
  'What is the partnership score?',
  'How many overs are remaining?',
  'Who is the current bowler?',
];

export const AskAITab: React.FC<{ matchId: string }> = ({ matchId }) => {
  const { toast } = useToast();
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [messages, setMessages] = useState<QaMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Ask me anything about this live match — runs, wickets, run rate, current batter, partnership, or overs left. Every answer is verified strictly against stored database match data.',
      grounded: true,
      sources: ['live_database'],
    },
  ]);

  const ask = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || loading) return;

    const userMsg: QaMessage = { id: `u-${Date.now()}`, role: 'user', text: trimmed };
    setMessages((prev) => [...prev, userMsg]);
    setQuestion('');
    setLoading(true);

    try {
      const res = await api.askMatch(matchId, trimmed);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.answer,
          grounded: res.grounded,
          refusal: res.refusal,
          sources: res.sources,
          poweredBy: res.poweredBy,
        },
      ]);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to ask Krikbuzz AI right now.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleVoice = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; onerror: () => void; start: () => void }; webkitSpeechRecognition?: new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; onerror: () => void; start: () => void } }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; onerror: () => void; start: () => void } }).webkitSpeechRecognition;

    if (!SpeechRec) {
      toast('Voice input is not supported in this browser.', 'info');
      return;
    }
    const recognition = new SpeechRec();
    recognition.lang = 'en-US';
    setListening(true);
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript || '';
      if (transcript) {
        setQuestion(transcript);
        void ask(transcript);
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  return (
    <div className="flex h-[560px] flex-col overflow-hidden rounded-2xl border border-cyanbuzz/30 bg-navy-900/90">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-navy-950/80 px-5 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyanbuzz/15 text-cyanbuzz">
            <Bot className="h-4 w-4" />
          </div>
          <div>
            <div className="font-display text-sm font-bold text-white">Ask the Match</div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-limebuzz">
              Powered by Krikbuzz AI
            </div>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-limebuzz/30 bg-limebuzz/10 px-2.5 py-0.5 text-[10px] font-semibold text-limebuzz">
          <Database className="h-3 w-3" />
          Zero-Hallucination Guardrail
        </span>
      </div>

      {/* Messages */}
      <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                m.role === 'user'
                  ? 'rounded-tr-sm bg-cyanbuzz/20 text-white border border-cyanbuzz/35'
                  : m.refusal
                    ? 'rounded-tl-sm bg-amber-400/10 text-amber-100 border border-amber-400/30'
                    : 'rounded-tl-sm bg-navy-800 text-slate-100 border border-slate-700/50'
              }`}
            >
              <p className="leading-relaxed">{m.text}</p>
              {m.role === 'assistant' && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px]">
                  {m.refusal ? (
                    <span className="inline-flex items-center gap-1 text-amber-300">
                      <ShieldAlert className="h-3 w-3" /> Refused (not in verified match data)
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-limebuzz">
                      <Sparkles className="h-3 w-3" /> Verified · {m.sources?.join(', ') || 'match_data'}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="rounded-2xl border border-slate-700/50 bg-navy-800 px-4 py-2.5 text-xs text-slate-400">
              Querying verified match statistics...
            </div>
          </div>
        )}
      </div>

      {/* Quick prompts */}
      <div className="border-t border-slate-800/80 bg-navy-950/60 px-4 pt-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-2">
          {SUGGESTIONS.map((q) => (
            <button
              key={q}
              onClick={() => void ask(q)}
              disabled={loading}
              className="shrink-0 rounded-full border border-slate-700/60 bg-navy-800 px-3 py-1 text-[11px] font-medium text-slate-300 transition hover:border-cyanbuzz/50 hover:text-cyanbuzz disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(question);
        }}
        className="flex items-center gap-2 border-t border-slate-800 bg-navy-950/80 p-3"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about score, striker, wickets, run rate..."
          className="flex-1 rounded-xl border border-slate-700/70 bg-navy-900 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyanbuzz focus:outline-none"
          aria-label="Ask the match input"
        />
        <button
          type="button"
          onClick={handleVoice}
          className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border transition ${
            listening
              ? 'border-dangerbuzz bg-dangerbuzz/20 text-dangerbuzz animate-pulse'
              : 'border-slate-700/70 bg-navy-900 text-slate-300 hover:border-cyanbuzz hover:text-cyanbuzz'
          }`}
          title="Voice Ask the Match"
          aria-label="Voice input"
        >
          <Mic className="h-4 w-4" />
        </button>
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-cyanbuzz px-4 py-2.5 text-sm font-bold text-navy-950 transition hover:bg-cyan-300 disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          Ask
        </button>
      </form>
    </div>
  );
};
