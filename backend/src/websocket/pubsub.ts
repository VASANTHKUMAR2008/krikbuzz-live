import { EventEmitter } from 'events';
import Redis from 'ioredis';
import { env } from '../config/env';

export interface PubSubMessage {
  channel: string;
  event: Record<string, unknown>;
  origin: string;
}

export interface EventBus {
  readonly mode: 'redis' | 'in-memory';
  publish(matchId: string, event: Record<string, unknown>): Promise<void>;
  subscribe(handler: (matchId: string, event: Record<string, unknown>) => void): () => void;
  close(): Promise<void>;
}

const CHANNEL_PREFIX = 'krikbuzz:match:';

export async function createEventBus(): Promise<EventBus> {
  const localEmitter = new EventEmitter();
  localEmitter.setMaxListeners(500);

  if (env.redisUrl) {
    let pub: Redis | null = null;
    let sub: Redis | null = null;
    try {
      pub = new Redis(env.redisUrl, {
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        connectTimeout: 2500,
        retryStrategy: () => null,
      });
      sub = new Redis(env.redisUrl, {
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        connectTimeout: 2500,
        retryStrategy: () => null,
      });

      pub.on('error', () => {});
      sub.on('error', () => {});

      await Promise.all([pub.connect(), sub.connect()]);
      await pub.ping();
      await sub.psubscribe(`${CHANNEL_PREFIX}*`);

      sub.on('pmessage', (_pattern, channel, message) => {
        try {
          const matchId = channel.slice(CHANNEL_PREFIX.length);
          const parsed = JSON.parse(message) as Record<string, unknown>;
          localEmitter.emit('message', matchId, parsed);
        } catch (err) {
          console.error('[pubsub] invalid redis payload:', err);
        }
      });

      console.log(`[pubsub] Connected to Redis Pub/Sub at ${env.redisUrl}`);
      return {
        mode: 'redis',
        async publish(matchId: string, event: Record<string, unknown>) {
          await pub!.publish(`${CHANNEL_PREFIX}${matchId}`, JSON.stringify(event));
        },
        subscribe(handler) {
          localEmitter.on('message', handler);
          return () => localEmitter.off('message', handler);
        },
        async close() {
          await Promise.allSettled([pub?.quit(), sub?.quit()]);
        },
      };
    } catch (err) {
      pub?.disconnect();
      sub?.disconnect();
      console.warn(
        `[pubsub] Redis unavailable (${err instanceof Error ? err.message : String(err)}). Using in-memory pub/sub for single-node mode.`
      );
    }
  }

  return {
    mode: 'in-memory',
    async publish(matchId: string, event: Record<string, unknown>) {
      localEmitter.emit('message', matchId, event);
    },
    subscribe(handler) {
      localEmitter.on('message', handler);
      return () => localEmitter.off('message', handler);
    },
    async close() {
      localEmitter.removeAllListeners();
    },
  };
}
