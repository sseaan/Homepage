import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSelection, nextTrack } from '../src/lib/music/playback';

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
  localStorage.clear();
});

describe('切歌状态', () => {
  it('快速切歌只提交最后一次，暂停或切源后忽略迟到的响应', () => {
    const selection = createSelection();
    const first = selection.begin(1);
    const last = selection.begin(2);
    expect(first.finish()).toBe(false);
    expect(selection.pending).toBe(2);
    expect(last.finish()).toBe(true);
    expect(selection.pending).toBeNull();
    const canceled = selection.begin(1);
    selection.cancel();
    expect(canceled.finish()).toBe(false);
    expect(last.current()).toBe(false);
  });

  it('计算随机上下首不会提前修改已播放历史', () => {
    const history = [0, 1];
    expect(nextTrack(2, 3, -1, true, history)).toEqual({ index: 1, history: [0] });
    expect(nextTrack(2, 3, 1, true, history).history).toEqual([0, 1, 2]);
    expect(history).toEqual([0, 1]);
    expect(nextTrack(2, 3, 1, false, history).index).toBe(0);
  });

  const a = {
    id: 1,
    name: 'A',
    url: 'https://example.org/a?sign=old',
    lrc: 'https://example.org/a.lrc',
  };
  const b = { id: 2, name: 'B', url: '' };
  const endpoint = 'https://example.org/?server=netease&type=playlist&id=12';

  const startPlayer = async () => {
    vi.resetModules();
    document.body.innerHTML = `<div data-music-player data-api-base="https://example.org" data-global-source="playlist:12">
      <button data-music-launcher></button><section data-music-panel hidden>
      <span data-music-song></span><input data-music-progress><span data-music-time></span>
      <button data-music-tab="lyrics"></button><div data-music-lyrics></div>
      <p data-music-panel-error hidden></p><ol data-music-list></ol></section>
      <button data-music-toggle></button><audio data-music-audio></audio></div>`;
    const get = (key: string) => document.querySelector<HTMLElement>('[data-music-' + key + ']')!;
    const audio = get('audio') as HTMLAudioElement;
    let paused = true;
    Object.defineProperties(audio, { paused: { get: () => paused }, duration: { value: 100 } });
    audio.load = vi.fn();
    audio.pause = () => {
      paused = true;
      audio.dispatchEvent(new Event('pause'));
    };
    audio.play = async () => {
      paused = false;
      audio.dispatchEvent(new Event('play'));
    };
    const request = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json([a, b]));
    vi.stubGlobal('fetch', request);
    await import('../src/lib/netease-player');
    expect(request).not.toHaveBeenCalled();
    get('launcher').click();
    await vi.waitFor(() => expect(get('track="0"')).toBeTruthy());
    get('track="0"').click();
    await vi.waitFor(() => expect(audio.dataset.trackId).toBe('1'));
    expect(audio.src).toBe(a.url);
    expect(request).toHaveBeenCalledTimes(1);
    return { get, audio, request };
  };

  it('B 无音源时保留 A 的播放、标题和进度，重试成功再切换', async () => {
    const { get, audio, request } = await startPlayer();
    request.mockResolvedValueOnce(Response.json([a, b]));
    audio.currentTime = 42;
    audio.dispatchEvent(new Event('timeupdate'));
    get('track="1"').click();
    await vi.waitFor(() => expect(get('panel-error').textContent).toContain('B'));
    expect(audio.paused).toBe(false);
    expect(get('player').dataset.state).toBe('playing');
    expect(get('song').textContent).toBe('A');
    expect(get('track="0"').getAttribute('aria-current')).toBe('true');
    expect((get('progress') as HTMLInputElement).value).toBe('42');
    expect(audio.src).toBe(a.url);
    expect(audio.load).toHaveBeenCalledTimes(1);
    expect(get('track="1"').classList.contains('is-unavailable')).toBe(true);
    const url = 'https://example.org/b?sign=new';
    request.mockResolvedValueOnce(Response.json([{ ...b, url }, a]));
    get('track="1"').click();
    await vi.waitFor(() => expect(audio.dataset.trackId).toBe('2'));
    expect(request.mock.calls.map(([url]) => url)).toEqual([endpoint, endpoint, endpoint]);
    expect(audio.src).toBe(url);
    expect(audio.paused).toBe(false);
    expect(get('song').textContent).toBe('B');
    expect(get('panel-error').hidden).toBe(true);
    expect(get('track="1"').classList.contains('is-unavailable')).toBe(false);
  });

  it('媒体错误后点击播放重新获取同一首歌的地址', async () => {
    const { get, audio, request } = await startPlayer();
    audio.dispatchEvent(new Event('error'));
    expect(audio.paused).toBe(true);
    expect(get('player').dataset.state).toBe('error');
    expect(get('panel-error').textContent).toContain('音频加载失败');
    expect(request).toHaveBeenCalledTimes(1);
    const url = 'https://example.org/a?sign=new';
    request.mockResolvedValueOnce(Response.json([{ ...a, url }, b]));
    get('toggle').click();
    await vi.waitFor(() => expect(audio.src).toBe(url));
    expect(request.mock.calls.map(([url]) => url)).toEqual([endpoint, endpoint]);
    expect(audio.load).toHaveBeenCalledTimes(2);
    expect(audio.dataset.trackId).toBe('1');
    expect(audio.paused).toBe(false);
    expect(get('player').dataset.state).toBe('playing');
    expect(get('panel-error').hidden).toBe(true);
  });

  it('播放时不预取歌词，切到歌词页才请求 LRC', async () => {
    const { get, request } = await startPlayer();
    request.mockResolvedValueOnce(new Response('[00:03.00]歌词内容'));
    get('tab="lyrics"').click();
    await vi.waitFor(() => expect(get('lyrics').textContent).toBe('歌词内容'));
    expect(request.mock.calls.map(([url]) => url)).toEqual([endpoint, a.lrc]);
  });
});
