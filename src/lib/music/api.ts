import type { NeteaseSource } from '../netease';
import { readStorage, writeStorage } from './storage';

export interface Track {
  id: string;
  name: string;
  artist: string;
  cover: string;
  url: string;
  lrc: string;
}

export interface Collection {
  name: string;
  cover: string;
  tracks: Track[];
}

const COLLECTION_CACHE_PREFIX = 'site-music:collection:v2:';
const COLLECTION_TTL = 24 * 60 * 60 * 1000;

export const sourceKey = (source: NeteaseSource) => `${source.type}:${source.id}`;

const collectionKey = (apiBase: string, source: NeteaseSource) =>
  `${COLLECTION_CACHE_PREFIX}${apiBase}:${sourceKey(source)}`;

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

const resourceUrl = (value: unknown, base: URL): string => {
  const raw = text(value);
  if (!raw) return '';
  try {
    const url = new URL(raw, base);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
    if (window.location.protocol === 'https:') url.protocol = 'https:';
    return url.href;
  } catch {
    return '';
  }
};

const mapTrack = (value: unknown, base: URL, fallbackId: string): Track | null => {
  if (!value || typeof value !== 'object') return null;
  const song = value as Record<string, unknown>;
  const name = text(song.name) || text(song.title);
  const url = resourceUrl(song.url, base);
  const lrc = resourceUrl(song.lrc, base);
  if (!name && !url) return null;

  const id = typeof song.id === 'number' ? String(song.id) : text(song.id);
  return {
    id:
      id ||
      (url && new URL(url).searchParams.get('id')) ||
      (lrc && new URL(lrc).searchParams.get('id')) ||
      fallbackId,
    name: name || '未知曲目',
    artist: text(song.artist) || text(song.author),
    cover: resourceUrl(song.pic, base) || resourceUrl(song.cover, base),
    url,
    lrc,
  };
};

const isCollection = (value: unknown): value is Collection => {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Collection;
  return (
    typeof candidate.name === 'string' &&
    typeof candidate.cover === 'string' &&
    Array.isArray(candidate.tracks) &&
    candidate.tracks.length > 0 &&
    candidate.tracks.every(
      (track) =>
        track &&
        typeof track.id === 'string' &&
        typeof track.name === 'string' &&
        typeof track.artist === 'string' &&
        typeof track.cover === 'string' &&
        typeof track.url === 'string' &&
        typeof track.lrc === 'string',
    )
  );
};

export const readCollectionCache = (apiBase: string, source: NeteaseSource): Collection | null => {
  const cached = readStorage<Collection>(collectionKey(apiBase, source), COLLECTION_TTL);
  return isCollection(cached) ? cached : null;
};

export const loadCollectionCached = async (
  apiBase: string,
  source: NeteaseSource,
  forceRefresh = false,
): Promise<Collection> => {
  if (!forceRefresh) {
    const cached = readCollectionCache(apiBase, source);
    if (cached) return cached;
  }

  const endpoint = new URL(apiBase, window.location.href);
  endpoint.searchParams.set('server', 'netease');
  endpoint.searchParams.set('type', source.type);
  endpoint.searchParams.set('id', source.id);
  const response = await fetch(endpoint.href, {
    signal: AbortSignal.timeout(12_000),
    credentials: 'omit',
  });
  if (!response.ok) throw new Error(source.type);
  const payload: unknown = await response.json();
  if (!Array.isArray(payload)) throw new Error(source.type);

  const tracks = payload
    .map((song, index) => mapTrack(song, endpoint, `${sourceKey(source)}:${index}`))
    .filter((track): track is Track => track !== null);
  const first = tracks[0];
  if (!first) throw new Error('empty');

  const collection = {
    name: source.type === 'song' ? first.name : `网易云音乐 · ${tracks.length} 首`,
    cover: first.cover,
    tracks,
  };
  writeStorage(collectionKey(apiBase, source), collection);
  return collection;
};
