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

  it('B 无音源时保留 A 的播放、标题和进度，重试成功再切换', async () => {
    document.body.innerHTML = `<div data-music-player data-api-base="https://example.org" data-global-source="playlist:12">
      <button data-music-launcher></button><section data-music-panel hidden>
      <span data-music-song></span><input data-music-progress><span data-music-time></span>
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
    let retry = false;
    const songs = [
      { id: 1, name: 'A' },
      { id: 2, name: 'B' },
    ];
    const request = vi.fn(async (url: string) => {
      if (url.includes('/playlist/')) return Response.json({ playlist: { tracks: songs }, songs });
      const id = new URL(url).searchParams.get('id');
      return Response.json({
        data: id === '2' && !retry ? [] : [{ url: 'https://example.org/' + id }],
      });
    });
    vi.stubGlobal('fetch', request);
    await import('../src/lib/netease-player');
    expect(request).not.toHaveBeenCalled();
    get('launcher').click();
    await vi.waitFor(() => expect(get('track="0"')).toBeTruthy());
    get('track="0"').click();
    await vi.waitFor(() => expect(audio.dataset.trackId).toBe('1'));
    audio.currentTime = 42;
    audio.dispatchEvent(new Event('timeupdate'));
    get('track="1"').click();
    await vi.waitFor(() => expect(get('panel-error').textContent).toContain('B'));
    expect(audio.paused).toBe(false);
    expect(get('player').dataset.state).toBe('playing');
    expect(get('song').textContent).toBe('A');
    expect(get('track="0"').getAttribute('aria-current')).toBe('true');
    expect((get('progress') as HTMLInputElement).value).toBe('42');
    retry = true;
    get('track="1"').click();
    await vi.waitFor(() => expect(audio.dataset.trackId).toBe('2'));
    expect(get('song').textContent).toBe('B');
    expect(get('panel-error').hidden).toBe(true);
    expect(get('track="1"').classList.contains('is-unavailable')).toBe(false);
  });
});
