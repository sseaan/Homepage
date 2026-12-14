import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTrackUrlCache, type TrackUrl } from '../src/lib/track-url-cache';

afterEach(() => {
  vi.useRealTimers();
});

describe('播放地址缓存', () => {
  it('合并并发请求，按接口有效期提前 30 秒刷新', async () => {
    vi.useFakeTimers();
    const load = vi.fn(async (id: string) => ({ url: id, expi: 90 }));
    const cache = createTrackUrlCache(load);
    await Promise.all([cache.get('1'), cache.get('1')]);
    vi.advanceTimersByTime(59_999);
    expect(cache.isFresh('1')).toBe(true);
    expect(await cache.get('1')).toBe('1');
    expect(load).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(cache.isFresh('1')).toBe(false);
    await cache.get('1');
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('未声明有效期时最多缓存五分钟，媒体出错后立即失效', async () => {
    vi.useFakeTimers();
    const load = vi.fn(async () => ({ url: 'audio' }));
    const cache = createTrackUrlCache(load);
    await cache.get('1');
    vi.advanceTimersByTime(300_000);
    await cache.get('1');
    cache.invalidate('1');
    expect(cache.isFresh('1')).toBe(false);
    await cache.get('1');
    expect(load).toHaveBeenCalledTimes(3);
  });

  it('无音源、请求出错和临近过期的地址都允许重试', async () => {
    const load = vi
      .fn<() => Promise<TrackUrl | null>>()
      .mockResolvedValueOnce(null)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ url: 'short', expi: 10 })
      .mockResolvedValueOnce({ url: 'fresh' });
    const cache = createTrackUrlCache(load);
    expect(await cache.get('1')).toBeNull();
    await expect(cache.get('1')).rejects.toThrow('offline');
    expect(await cache.get('1')).toBe('short');
    expect(await cache.get('1')).toBe('fresh');
  });
});
