import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { WebSocket, WebSocketServer } from 'ws';
import { env } from '../config/env';
import { DatabaseRepository } from '../database/repository';
import { BallRecord, BallWsEvent } from '../types/domain';
import { EventBus } from './pubsub';

export function ballToWsEvent(ball: BallRecord): BallWsEvent {
  return {
    type: 'ball',
    matchId: ball.matchId,
    seq: ball.seq,
    innings: ball.innings,
    over: ball.over,
    ball: ball.ball,
    isLegal: ball.isLegal,
    batter: ball.batter,
    nonStriker: ball.nonStriker,
    bowler: ball.bowler,
    runs: ball.runs,
    wicket: ball.wicket,
    wicketType: ball.wicketType,
    dismissed: ball.dismissed,
    extras: ball.extras,
    extraType: ball.extraType,
    totalRuns: ball.totalRuns,
    commentary: ball.commentary,
    createdAt: ball.createdAt,
  };
}

interface RawWsClientState {
  ws: WebSocket;
  matchId: string;
  replaying: boolean;
  lastSentSeq: number;
  buffer: Array<Record<string, unknown>>;
}

export class RealtimeGateway {
  readonly io: SocketIOServer;
  readonly wss: WebSocketServer;
  private readonly rawClients = new Map<string, Set<RawWsClientState>>();
  private readonly ioPresence = new Map<string, Set<string>>();
  private readonly unsubscribeBus: () => void;

  constructor(
    httpServer: HttpServer,
    private readonly db: DatabaseRepository,
    private readonly bus: EventBus
  ) {
    this.io = new SocketIOServer(httpServer, {
      cors: {
        origin: true,
        credentials: true,
      },
      transports: ['websocket', 'polling'],
    });

    this.wss = new WebSocketServer({
      server: httpServer,
      path: '/ws',
    });

    this.setupSocketIO();
    this.setupRawWebSocket();

    this.unsubscribeBus = this.bus.subscribe((matchId, event) => {
      this.fanOutLocal(matchId, event);
    });
  }

  getOnlineCount(matchId: string): number {
    const rawCount = this.rawClients.get(matchId)?.size ?? 0;
    const ioCount = this.ioPresence.get(matchId)?.size ?? 0;
    return rawCount + ioCount;
  }

  async broadcast(matchId: string, event: Record<string, unknown>): Promise<void> {
    await this.bus.publish(matchId, event);
  }

  private fanOutLocal(matchId: string, event: Record<string, unknown>): void {
    const type = String(event.type || 'event');
    const seq = typeof event.seq === 'number' ? event.seq : null;

    // 1. Native WebSocket (/ws?matchId=demo&since=100)
    const rawSet = this.rawClients.get(matchId);
    if (rawSet) {
      for (const client of rawSet) {
        if (client.ws.readyState !== WebSocket.OPEN) continue;
        if (client.replaying) {
          client.buffer.push(event);
          continue;
        }
        if (type === 'ball' && seq !== null) {
          if (seq <= client.lastSentSeq) continue; // Deduplicate strictly
          client.lastSentSeq = seq;
        }
        try {
          client.ws.send(JSON.stringify(event));
        } catch {
          // Ignore write errors for closing sockets
        }
      }
    }

    // 2. Socket.IO clients
    const room = `match:${matchId}`;
    this.io.to(room).emit(type, event);
    if (type === 'ball') {
      this.io.to(room).emit('match:event', event);
    }
  }

  private broadcastPresence(matchId: string): void {
    const payload = {
      type: 'presence',
      matchId,
      onlineCount: this.getOnlineCount(matchId),
    };
    this.fanOutLocal(matchId, payload);
  }

  private setupRawWebSocket(): void {
    this.wss.on('connection', async (ws, req) => {
      const host = req.headers.host || `localhost:${env.port}`;
      const url = new URL(req.url || '/ws', `http://${host}`);
      const matchId = url.searchParams.get('matchId') || 'demo';
      const sinceParam = url.searchParams.get('since');
      const since = sinceParam !== null ? Math.max(0, Number.parseInt(sinceParam, 10) || 0) : null;

      const state: RawWsClientState = {
        ws,
        matchId,
        replaying: true,
        lastSentSeq: since ?? 0,
        buffer: [],
      };

      let set = this.rawClients.get(matchId);
      if (!set) {
        set = new Set();
        this.rawClients.set(matchId, set);
      }
      set.add(state);
      this.broadcastPresence(matchId);

      ws.on('close', () => {
        const s = this.rawClients.get(matchId);
        if (s) {
          s.delete(state);
          if (s.size === 0) this.rawClients.delete(matchId);
        }
        this.broadcastPresence(matchId);
      });

      ws.on('error', () => {
        ws.close();
      });

      ws.on('message', (data) => {
        try {
          const msg = JSON.parse(data.toString()) as { type?: string };
          if (msg.type === 'ping' && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
          }
        } catch {
          // Ignore malformed client messages
        }
      });

      try {
        // Replay missed balls in ascending seq order BEFORE releasing buffered live events
        if (since !== null) {
          const missed = await this.db.getBallsSince(matchId, since);
          for (const ball of missed) {
            if (ws.readyState !== WebSocket.OPEN) break;
            if (ball.seq <= state.lastSentSeq) continue;
            state.lastSentSeq = ball.seq;
            ws.send(JSON.stringify(ballToWsEvent(ball)));
          }
        } else {
          // If no `since` parameter was given, establish baseline at current latestSeq
          // so subsequent live events flow cleanly without replaying ancient history
          state.lastSentSeq = await this.db.getLatestSeq(matchId);
        }

        // Flush buffered live events in order, deduplicating by seq
        state.replaying = false;
        const buffered = state.buffer.splice(0, state.buffer.length);
        buffered.sort((a, b) => {
          const sa = typeof a.seq === 'number' ? a.seq : Number.MAX_SAFE_INTEGER;
          const sb = typeof b.seq === 'number' ? b.seq : Number.MAX_SAFE_INTEGER;
          return sa - sb;
        });

        for (const ev of buffered) {
          if (ws.readyState !== WebSocket.OPEN) break;
          if (ev.type === 'ball' && typeof ev.seq === 'number') {
            if (ev.seq <= state.lastSentSeq) continue;
            state.lastSentSeq = ev.seq;
          }
          ws.send(JSON.stringify(ev));
        }

        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: 'connected',
              matchId,
              lastSeq: state.lastSentSeq,
              onlineCount: this.getOnlineCount(matchId),
            })
          );
        }
      } catch (err) {
        console.error('[ws] replay error:', err);
        state.replaying = false;
      }
    });
  }

  private setupSocketIO(): void {
    this.io.on('connection', async (socket: Socket) => {
      const joinMatch = async (matchId: string, sinceRaw?: number | string | null) => {
        const room = `match:${matchId}`;
        socket.join(room);

        let presenceSet = this.ioPresence.get(matchId);
        if (!presenceSet) {
          presenceSet = new Set();
          this.ioPresence.set(matchId, presenceSet);
        }
        presenceSet.add(socket.id);

        const since =
          sinceRaw !== undefined && sinceRaw !== null && sinceRaw !== ''
            ? Math.max(0, Number(sinceRaw) || 0)
            : null;

        let lastSentSeq = since ?? 0;
        if (since !== null) {
          try {
            const missed = await this.db.getBallsSince(matchId, since);
            for (const ball of missed) {
              if (ball.seq <= lastSentSeq) continue;
              lastSentSeq = ball.seq;
              socket.emit('ball', ballToWsEvent(ball));
            }
          } catch (err) {
            console.error('[socket.io] replay error:', err);
          }
        } else {
          lastSentSeq = await this.db.getLatestSeq(matchId);
        }

        socket.emit('connected', {
          type: 'connected',
          matchId,
          lastSeq: lastSentSeq,
          onlineCount: this.getOnlineCount(matchId),
        });
        this.broadcastPresence(matchId);
      };

      const initialMatchId = typeof socket.handshake.query.matchId === 'string'
        ? socket.handshake.query.matchId
        : null;
      const initialSince = typeof socket.handshake.query.since === 'string'
        ? socket.handshake.query.since
        : null;

      if (initialMatchId) {
        await joinMatch(initialMatchId, initialSince);
      }

      socket.on('join', async (payload: { matchId?: string; since?: number }) => {
        if (!payload?.matchId) return;
        await joinMatch(payload.matchId, payload.since ?? null);
      });

      socket.on('disconnect', () => {
        for (const [matchId, set] of this.ioPresence.entries()) {
          if (set.delete(socket.id)) {
            if (set.size === 0) this.ioPresence.delete(matchId);
            this.broadcastPresence(matchId);
          }
        }
      });
    });
  }

  async close(): Promise<void> {
    this.unsubscribeBus();
    await new Promise<void>((resolve) => this.wss.close(() => resolve()));
    await new Promise<void>((resolve) => this.io.close(() => resolve()));
  }
}
