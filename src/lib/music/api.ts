import type { NeteaseSource } from '../netease';
import { createTrackUrlCache, type TrackUrl } from '../track-url-cache';
import { readStorage, writeStorage } from './storage';

interface ApiArtist {
  name?: string;
}

interface ApiSong {
  id?: number | string;
  name?: string;
  ar?: ApiArtist[];
  artists?: ApiArtist[];
  al?: { picUrl?: string };
  album?: { picUrl?: string };
}

interface ApiPlaylist {
  name?: string;
  coverImgUrl?: string;
  tracks?: ApiSong[];
}

export interface Track {
  id: string;
  name: string;
  artist: string;
  cover: string;
}

export interface Collection {
  name: string;
  cover: string;
  tracks: Track[];
}

const COLLECTION_CACHE_PREFIX = 'site-music:collection:v1:';
const COLLECTION_TTL = 24 * 60 * 60 * 1000;
const joinUrl = (base: string, path: string) => `${base.replace(/\/+$/, '')}${path}`;

// HTTPS 站点上把 http 资源升级，本地 http 预览则保持原协议
const secureUrl = (value: string) =>
  window.location.protocol === 'https:' ? value.replace(/^http:/, 'https:') : value;

export const sizedCover = (url: string, size: number): string => {
  if (!url) return '';
  const secure = secureUrl(url);
  return `${secure}${secure.includes('?') ? '&' : '?'}param=${size}y${size}`;
};

export const sourceKey = (source: NeteaseSource) => `${source.type}:${source.id}`;

const fetchJson = async <T>(url: string): Promise<T | null> => {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(12_000) });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
};

const mapTrack = (song: ApiSong): Track => {
  const artists = song.ar ?? song.artists ?? [];
  return {
    id: song.id === undefined || song.id === null ? '' : String(song.id),
    name: song.name?.trim() || '未知曲目',
    artist: artists
      .map((artist) => artist.name?.trim())
      .filter((name): name is string => Boolean(name))
      .join(' / '),
    cover: song.al?.picUrl ?? song.album?.picUrl ?? '',
  };
};

const isCollection = (value: unknown): value is Collection => {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Collection;
  return (
    typeof candidate.name === 'string' &&
    typeof candidate.cover === 'string' &&
    Array.isArray(candidate.tracks) &&
    candidate.tracks.every(
      (track) =>
        track &&
        typeof track === 'object' &&
        typeof track.id === 'string' &&
        typeof track.name === 'string',
    )
  );
};

const loadCollection = async (apiBase: string, source: NeteaseSource): Promise<Collection> => {
  if (source.type === 'song') {
    const payload = await fetchJson<{ songs?: ApiSong[] }>(
      joinUrl(apiBase, `/song/detail?ids=${source.id}`),
    );
    const song = payload?.songs?.[0];
    if (!song) throw new Error('song');

    const track = mapTrack(song);
    if (!track.id) throw new Error('empty');
    return { name: track.name, cover: track.cover, tracks: [track] };
  }

  const detail = await fetchJson<{ playlist?: ApiPlaylist }>(
    joinUrl(apiBase, `/playlist/detail?id=${source.id}`),
  );
  const playlist = detail?.playlist;
  if (!playlist) throw new Error('playlist');

  let songs = Array.isArray(playlist.tracks) ? playlist.tracks : [];
  const full = await fetchJson<{ songs?: ApiSong[] }>(
    joinUrl(apiBase, `/playlist/track/all?id=${source.id}&limit=500&offset=0`),
  );
  if (full && Array.isArray(full.songs) && full.songs.length > 0) songs = full.songs;

  const tracks = songs.map(mapTrack).filter((track) => track.id);
  if (tracks.length === 0) throw new Error('empty');

  return {
    name: playlist.name?.trim() || '歌单',
    cover: playlist.coverImgUrl ?? tracks[0]?.cover ?? '',
    tracks,
  };
};

export const readCollectionCache = (source: NeteaseSource): Collection | null => {
  const cached = readStorage<Collection>(
    `${COLLECTION_CACHE_PREFIX}${sourceKey(source)}`,
    COLLECTION_TTL,
  );
  return isCollection(cached) ? cached : null;
};

export const loadCollectionCached = async (
  apiBase: string,
  source: NeteaseSource,
): Promise<Collection> => {
  const cached = readCollectionCache(source);
  if (cached) return cached;

  const value = await loadCollection(apiBase, source);
  writeStorage(`${COLLECTION_CACHE_PREFIX}${sourceKey(source)}`, value);
  return value;
};

export const createUrlCache = (apiBase: string) =>
  createTrackUrlCache(async (id) => {
    for (const path of [
      `/song/url/v1?id=${id}&level=exhigh`,
      `/song/url/v1?id=${id}&level=standard`,
      `/song/url?id=${id}`,
    ]) {
      const payload = await fetchJson<{ data?: Partial<TrackUrl>[] }>(joinUrl(apiBase, path));
      const source = payload?.data?.[0];
      if (typeof source?.url === 'string' && source.url) {
        return { url: secureUrl(source.url), expi: source.expi };
      }
    }
    return null;
  });

export const fetchLyrics = (apiBase: string, id: string) =>
  fetchJson<{ lrc?: { lyric?: string } }>(joinUrl(apiBase, `/lyric?id=${id}`));
