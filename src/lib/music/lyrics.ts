import { parseNeteaseLyrics, type LyricLine } from '../netease';
import type { Track } from './api';
import { readStorage, writeStorage } from './storage';

const LYRICS_CACHE_PREFIX = 'site-music:lyrics:v2:';
const LYRICS_TTL = 7 * 24 * 60 * 60 * 1000;

const fetchLyrics = async (url: string): Promise<LyricLine[]> => {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(12_000),
      credentials: 'omit',
    });
    return response.ok ? parseNeteaseLyrics(await response.text()) : [];
  } catch {
    return [];
  }
};

export const createLyrics = (
  lyricsBox: HTMLElement | null,
  apiBase: string,
  audio: HTMLAudioElement,
  visible: () => boolean,
) => {
  let lyricsToken = 0;
  let lyricsTrackId = '';
  let lyricsRequestTrack = '';
  let lyrics: LyricLine[] = [];
  let lyricsLoaded = false;
  let activeLyricIndex = -1;
  const renderLyrics = () => {
    if (!lyricsBox) return;
    lyricsBox.replaceChildren();
    activeLyricIndex = -1;

    if (!lyricsLoaded) {
      const loading = document.createElement('p');
      loading.className = 'music-panel__lyric-empty';
      loading.textContent = '歌词加载中…';
      lyricsBox.append(loading);
      return;
    }

    if (lyrics.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'music-panel__lyric-empty';
      empty.textContent = '暂无歌词 / 纯音乐';
      lyricsBox.append(empty);
      return;
    }

    lyrics.forEach((line, index) => {
      const element = document.createElement('p');
      element.className = 'music-panel__lyric';
      element.dataset.musicLyric = String(index);
      element.dataset.time = String(line.time);
      element.textContent = line.text;
      lyricsBox.append(element);
    });
  };

  const syncLyrics = (time: number) => {
    if (!lyricsBox || !visible() || lyrics.length === 0) return;

    let index = -1;
    for (let i = 0; i < lyrics.length; i += 1) {
      if (lyrics[i] && lyrics[i].time <= time + 0.15) index = i;
      else break;
    }
    if (index === activeLyricIndex) return;
    lyricsBox.children[activeLyricIndex]?.classList.remove('is-active');
    activeLyricIndex = index;
    const active = lyricsBox.children[index];
    if (active) {
      active.classList.add('is-active');
      const boxRect = lyricsBox.getBoundingClientRect();
      const activeRect = active.getBoundingClientRect();
      if (activeRect.top < boxRect.top + 8 || activeRect.bottom > boxRect.bottom - 8) {
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        lyricsBox.scrollTo({
          top:
            lyricsBox.scrollTop +
            activeRect.top -
            boxRect.top -
            boxRect.height / 2 +
            activeRect.height / 2,
          behavior: reduceMotion ? 'auto' : 'smooth',
        });
      }
    }
  };

  const loadLyrics = async (track: Track) => {
    if (!track.id || lyricsRequestTrack === track.id) return;
    if (lyricsLoaded && lyricsTrackId === track.id && lyrics.length > 0) return;

    const token = ++lyricsToken;
    lyricsTrackId = track.id;
    lyricsRequestTrack = '';
    const cacheKey = `${LYRICS_CACHE_PREFIX}${apiBase}:${track.id}`;
    const cached = readStorage<LyricLine[]>(cacheKey, LYRICS_TTL);
    lyrics = Array.isArray(cached) ? cached : [];
    if (!lyrics.length && track.lrc) {
      lyricsRequestTrack = track.id;
      lyricsLoaded = false;
      renderLyrics();
      const lines = await fetchLyrics(track.lrc);
      if (token !== lyricsToken) return;
      lyricsRequestTrack = '';
      lyrics = lines;
      if (lines.length) writeStorage(cacheKey, lines);
    }
    lyricsLoaded = true;
    renderLyrics();
    syncLyrics(audio.currentTime);
  };

  const reset = (trackId?: string) => {
    if (trackId && lyricsTrackId === trackId) return;
    lyricsToken++;
    lyrics = [];
    lyricsLoaded = false;
    lyricsTrackId = '';
    lyricsRequestTrack = '';
    renderLyrics();
  };

  return { loadLyrics, syncLyrics, reset };
};
