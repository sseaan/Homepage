import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadCollectionCached, readCollectionCache } from '../src/lib/music/api';
import { createLyrics } from '../src/lib/music/lyrics';

const api = 'https://api.injahow.cn/meting/';
const mirror = 'https://mirror.example/meting/';
const song = { type: 'song', id: '2750966140' } as const;
const playlist = { type: 'playlist', id: '12' } as const;
// MetingAPI 单曲响应样例，封面 ID 与歌曲 ID 不同。
const sample = {
  name: 'Destroy, Destroy',
  artist: 'tailspun/Eili',
  url: 'https://api.injahow.cn/meting/?server=netease&type=url&id=2750966140',
  pic: 'https://api.injahow.cn/meting/?server=netease&type=pic&id=109951172081372118',
  lrc: 'https://api.injahow.cn/meting/?server=netease&type=lrc&id=2750966140',
};

const mockFetch = () => {
  const request = vi.fn<typeof fetch>();
  vi.stubGlobal('fetch', request);
  return request;
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('MetingAPI 曲目与缓存', () => {
  it('从单曲数组的播放地址提取 ID，保留封面和歌词地址', async () => {
    const request = mockFetch().mockResolvedValueOnce(Response.json([sample]));
    const collection = await loadCollectionCached(api, song);
    expect(request).toHaveBeenCalledWith(
      `${api}?server=netease&type=song&id=${song.id}`,
      expect.objectContaining({ credentials: 'omit' }),
    );
    expect(collection).toEqual({
      name: sample.name,
      cover: sample.pic,
      tracks: [
        {
          id: song.id,
          name: sample.name,
          artist: sample.artist,
          cover: sample.pic,
          url: sample.url,
          lrc: sample.lrc,
        },
      ],
    });
    expect(await loadCollectionCached(api, song)).toEqual(collection);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('兼容歌单别名和相对地址，保留签名、缺失音源的曲目及无 ID 曲目的顺序', async () => {
    const signed = 'audio?sign=a%2Bb%2Fc%3D&expires=123&tag=x&tag=y';
    const request = mockFetch().mockResolvedValueOnce(
      Response.json([
        {
          title: 'A',
          author: '歌手',
          cover: 'a.jpg',
          url: signed,
          lrc: '?type=lrc&id=42&sign=x%2By',
        },
        { name: 'B', url: 'javascript:alert(1)', pic: 'data:text/plain,b', lrc: 'file:///b' },
        { id: 3, url: '/c.mp3' },
      ]),
    );
    const result = await loadCollectionCached(`${api}?key=demo`, playlist);
    expect(request).toHaveBeenCalledWith(
      `${api}?key=demo&server=netease&type=playlist&id=12`,
      expect.anything(),
    );
    expect(result).toEqual({
      name: '网易云音乐 · 3 首',
      cover: `${api}a.jpg`,
      tracks: [
        {
          id: '42',
          name: 'A',
          artist: '歌手',
          cover: `${api}a.jpg`,
          url: api + signed,
          lrc: `${api}?type=lrc&id=42&sign=x%2By`,
        },
        { id: 'playlist:12:1', name: 'B', artist: '', cover: '', url: '', lrc: '' },
        {
          id: '3',
          name: '未知曲目',
          artist: '',
          cover: '',
          url: 'https://api.injahow.cn/c.mp3',
          lrc: '',
        },
      ],
    });
  });

  it.each([
    ['HTTP 错误', new Response(null, { status: 503 }), 'playlist'],
    ['旧版对象', Response.json({ songs: [sample] }), 'playlist'],
    ['空歌单', Response.json([]), 'empty'],
    ['无有效曲目', Response.json([null, 1, {}, { name: 42, url: 'file:///x' }]), 'empty'],
  ] as const)('%s 时拒绝响应且不写入缓存', async (_, response, message) => {
    mockFetch().mockResolvedValueOnce(response);
    await expect(loadCollectionCached(api, playlist)).rejects.toThrow(message);
    expect(readCollectionCache(api, playlist)).toBeNull();
  });

  it('按端点和来源类型隔离，强制刷新更新缓存，24 小时后过期', async () => {
    vi.useFakeTimers();
    const request = mockFetch()
      .mockResolvedValueOnce(Response.json([sample]))
      .mockResolvedValueOnce(Response.json([{ ...sample, url: '/new' }]));
    await loadCollectionCached(api, song);
    expect(readCollectionCache(mirror, song)).toBeNull();
    expect(readCollectionCache(api, { ...playlist, id: song.id })).toBeNull();
    await loadCollectionCached(api, song, true);
    vi.advanceTimersByTime(23 * 3600_000);
    expect(readCollectionCache(api, song)?.tracks[0]?.url).toBe('https://api.injahow.cn/new');
    vi.advanceTimersByTime(3600_001);
    expect(readCollectionCache(api, song)).toBeNull();
    expect(request).toHaveBeenCalledTimes(2);
  });
});

describe('MetingAPI 歌词', () => {
  it('按需读取 LRC 文本，合并并发请求，按端点缓存成功结果', async () => {
    const request = mockFetch()
      .mockResolvedValueOnce(Response.json([sample]))
      .mockResolvedValueOnce(new Response('[00:01.50]第一行\n[00:02.00]第二行'))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(new Response('[00:01]镜像歌词'));
    const { tracks } = await loadCollectionCached(api, song);
    const track = tracks[0]!;
    const box = document.createElement('div');
    const lyrics = (base: string) => createLyrics(box, base, new Audio(), () => true);
    const first = lyrics(api);
    first.reset();
    expect(request).toHaveBeenCalledTimes(1);
    await Promise.all([first.loadLyrics(track), first.loadLyrics(track)]);
    expect(request).toHaveBeenLastCalledWith(
      sample.lrc,
      expect.objectContaining({ credentials: 'omit' }),
    );
    expect(box.querySelector('[data-time="1.5"]')?.textContent).toBe('第一行');
    box.replaceChildren();
    await lyrics(api).loadLyrics(track);
    expect(box.textContent).toBe('第一行第二行');
    expect(request).toHaveBeenCalledTimes(2);
    const other = lyrics(mirror);
    await other.loadLyrics(track);
    expect(box.textContent).toContain('暂无歌词');
    await other.loadLyrics(track);
    expect(box.textContent).toBe('镜像歌词');
    expect(request).toHaveBeenCalledTimes(4);
  });
});
