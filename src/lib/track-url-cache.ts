export interface TrackUrl {
  url: string;
  /** 网易云接口返回的剩余有效时间，单位为秒。 */
  expi?: number;
}

// 播放地址只保存在内存中，正在播放的音频不会因缓存到期而中断。
export function createTrackUrlCache(load: (id: string) => Promise<TrackUrl | null>) {
  const cache = new Map<string, { request: Promise<string | null>; expiresAt: number }>();

  const get = (id: string): Promise<string | null> => {
    const now = Date.now();
    for (const [key, entry] of cache) {
      if (entry.expiresAt <= now) cache.delete(key);
    }
    const cached = cache.get(id);
    if (cached) return cached.request;

    const request = load(id).then(
      (result) => {
        const entry = cache.get(id);
        if (entry?.request === request) {
          const seconds = result?.expi;
          const ttl =
            typeof seconds === 'number' && Number.isFinite(seconds)
              ? Math.min(300, seconds - 30)
              : 300;
          if (!result?.url || ttl <= 0) cache.delete(id);
          else entry.expiresAt = now + ttl * 1000;
        }
        return result?.url || null;
      },
      (error) => {
        if (cache.get(id)?.request === request) cache.delete(id);
        throw error;
      },
    );
    cache.set(id, { request, expiresAt: Infinity });
    return request;
  };

  return {
    get,
    isFresh: (id: string) => (cache.get(id)?.expiresAt ?? 0) > Date.now(),
    invalidate: (id: string) => cache.delete(id),
  };
}
