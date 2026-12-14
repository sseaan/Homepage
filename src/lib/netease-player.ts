import { formatDuration, parseNeteaseMusicSource, type NeteaseSource } from './netease';
import {
  createUrlCache,
  loadCollectionCached,
  readCollectionCache,
  sizedCover,
  sourceKey,
  type Collection,
  type Track,
} from './music/api';
import { readBoolean, writeBoolean, readNumber, writeNumber } from './music/storage';
import { createLyrics } from './music/lyrics';
import { renderTrackList } from './music/track-list';
import { createSelection, nextTrack } from './music/playback';

interface QueueState {
  collection: Collection;
  currentIndex: number;
  trackId: string;
  position: number;
  wasPlaying: boolean;
  history: number[];
}

const SHUFFLE_KEY = 'site-music:shuffle';
const VOLUME_KEY = 'site-music:volume';
const MUTED_KEY = 'site-music:muted';

const setupPlayer = (root: HTMLElement) => {
  const apiBase = (root.dataset.apiBase ?? '').replace(/\/+$/, '');
  const query = <T extends Element>(selector: string) => root.querySelector<T>(selector);

  const audio = query<HTMLAudioElement>('[data-music-audio]');
  const launcher = query<HTMLButtonElement>('[data-music-launcher]');
  const panel = query<HTMLElement>('[data-music-panel]');
  const panelClose = query<HTMLButtonElement>('[data-music-collapse]');
  const panelError = query<HTMLElement>('[data-music-panel-error]');
  const articleError = query<HTMLElement>('[data-music-article-error]');
  const collectionLabel = query<HTMLElement>('[data-music-collection-label]');
  const collectionName = query<HTMLElement>('[data-music-collection-name]');
  const songName = query<HTMLElement>('[data-music-song]');
  const artistName = query<HTMLElement>('[data-music-artist]');
  const panelCover = query<HTMLImageElement>('[data-music-panel-cover]');
  const panelPlaceholder = query<HTMLElement>('[data-music-panel-placeholder]');
  const status = query<HTMLElement>('[data-music-status]');
  const list = query<HTMLOListElement>('[data-music-list]');
  const listPanel = query<HTMLElement>('[data-music-list-panel]');
  const lyricsPanel = query<HTMLElement>('[data-music-lyrics-panel]');
  const lyricsBox = query<HTMLElement>('[data-music-lyrics]');
  const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-music-tab]'));
  const playButton = query<HTMLButtonElement>('[data-music-play]');
  const prevButton = query<HTMLButtonElement>('[data-music-prev]');
  const nextButton = query<HTMLButtonElement>('[data-music-next]');
  const shuffleButton = query<HTMLButtonElement>('[data-music-shuffle]');
  const muteButton = query<HTMLButtonElement>('[data-music-mute]');
  const volumeOnIcon = query<HTMLElement>('[data-music-volume-on]');
  const volumeOffIcon = query<HTMLElement>('[data-music-volume-off]');
  const volumeInput = query<HTMLInputElement>('[data-music-volume]');
  const progress = query<HTMLInputElement>('[data-music-progress]');
  const timeLabel = query<HTMLElement>('[data-music-time]');
  const coverButton = query<HTMLButtonElement>('[data-music-toggle]');
  const toggleIcon = query<HTMLElement>('[data-music-toggle-icon]');
  const coverImage = query<HTMLImageElement>('[data-music-cover]');
  const coverPlaceholder = query<HTMLElement>('[data-music-placeholder]');
  const articleClose = query<HTMLButtonElement>('[data-music-article-close]');

  if (!audio || !launcher || !panel || !coverButton) {
    root.remove();
    return;
  }

  const globalSourceRaw = (root.dataset.globalSource ?? '').trim();
  const globalSourceType = root.dataset.globalSourceType;
  const parsedGlobal = parseNeteaseMusicSource(globalSourceRaw);
  const globalSource: NeteaseSource | null =
    parsedGlobal && (globalSourceType === 'song' || globalSourceType === 'playlist')
      ? { type: globalSourceType, id: parsedGlobal.id }
      : parsedGlobal;

  let activeSource: NeteaseSource | null = null;
  let activeKey = '';
  let collection: Collection | null = null;
  let currentIndex = 0;
  let history: number[] = [];
  let collectionPromise: Promise<Collection | null> | null = null;
  let switchToken = 0;
  const selection = createSelection();
  let currentView: 'list' | 'lyrics' = 'list';
  const {
    loadLyrics,
    syncLyrics,
    reset: resetLyrics,
  } = createLyrics(
    lyricsBox,
    apiBase,
    audio,
    () => currentView === 'lyrics' && root.dataset.mode === 'global',
  );
  let booted = false;
  let isPlaying = false;
  let shuffle = readBoolean(SHUFFLE_KEY, false);
  let volume = Math.min(1, Math.max(0, readNumber(VOLUME_KEY, 0.8)));
  let muted = readBoolean(MUTED_KEY, false);
  let pendingSeek: { index: number; time: number } | null = null;
  const queueStates = new Map<string, QueueState>();

  const currentTrack = (): Track | null => collection?.tracks[currentIndex] ?? null;

  const setError = (message: string | null) => {
    [panelError, articleError].forEach((element) => {
      if (!element) return;
      if (message) {
        element.textContent = message;
        element.hidden = false;
      } else {
        element.textContent = '';
        element.hidden = true;
      }
    });
  };

  const setImage = (
    image: HTMLImageElement | null,
    placeholder: HTMLElement | null,
    url: string,
  ) => {
    if (!image) return;
    const sized = sizedCover(url, 320);
    if (!sized) {
      image.hidden = true;
      if (placeholder) placeholder.hidden = false;
      return;
    }
    image.src = sized;
    image.alt = '';
    image.hidden = false;
    if (placeholder) placeholder.hidden = true;
  };

  const updateVolumeUI = () => {
    const silent = muted || volume === 0;
    if (volumeOnIcon) volumeOnIcon.hidden = silent;
    if (volumeOffIcon) volumeOffIcon.hidden = !silent;
    if (muteButton) {
      muteButton.setAttribute('aria-pressed', String(muted));
      muteButton.setAttribute('aria-label', muted ? '取消静音' : '静音');
      muteButton.title = muted ? '取消静音' : '静音';
    }
    if (volumeInput) volumeInput.value = String(volume);
  };

  const applyVolume = (value: number, persist = true) => {
    volume = Math.min(1, Math.max(0, value));
    audio.volume = volume;
    audio.muted = muted;
    if (persist) writeNumber(VOLUME_KEY, volume);
    updateVolumeUI();
  };

  const updateLauncherLabel = () => {
    const action = panel.hidden ? '打开音乐播放器' : '收起音乐播放器';
    launcher.setAttribute('aria-label', isPlaying ? `${action}（正在播放）` : action);
  };

  const setPlaying = (playing: boolean) => {
    isPlaying = playing;
    root.dataset.playing = String(playing);
    if (playing) {
      setError(null);
      root.dataset.state = 'playing';
    } else if (root.dataset.state !== 'error') {
      root.dataset.state = collection
        ? 'ready'
        : root.dataset.mode === 'article'
          ? 'loading'
          : 'idle';
    }

    if (coverButton) {
      const track = currentTrack();
      const label = track?.name ?? collection?.name ?? '文章音乐';
      coverButton.setAttribute('aria-pressed', String(playing));
      coverButton.setAttribute('aria-label', `${playing ? '暂停' : '播放'}音乐：${label}`);
      if (toggleIcon) toggleIcon.textContent = playing ? '❚❚' : '▶';
    }

    if (playButton) {
      playButton.setAttribute('aria-label', playing ? '暂停' : '播放');
      playButton.setAttribute('aria-pressed', String(playing));
    }
    root.querySelectorAll<HTMLElement>('[data-music-play-icon]').forEach((element) => {
      element.hidden = playing;
    });
    root.querySelectorAll<HTMLElement>('[data-music-pause-icon]').forEach((element) => {
      element.hidden = !playing;
    });
    root.querySelectorAll<HTMLElement>('[data-music-bars]').forEach((element) => {
      element.hidden = !playing;
    });
    updateLauncherLabel();
  };

  const updateShuffleUI = () => {
    if (!shuffleButton) return;
    shuffleButton.setAttribute('aria-pressed', String(shuffle));
    shuffleButton.title = shuffle ? '随机播放：开' : '随机播放：关';
  };

  const updateActiveTrack = () => {
    root.querySelectorAll<HTMLElement>('[data-music-track]').forEach((row) => {
      const active = Number(row.dataset.musicTrack) === currentIndex;
      row.classList.toggle('is-active', active);
      if (active) row.setAttribute('aria-current', 'true');
      else row.removeAttribute('aria-current');
    });
  };

  const setView = (view: 'list' | 'lyrics') => {
    currentView = view;
    tabs.forEach((tab) => {
      const selected = tab.dataset.musicTab === view;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    });
    if (listPanel) listPanel.hidden = view !== 'list';
    if (lyricsPanel) lyricsPanel.hidden = view !== 'lyrics';

    if (view === 'lyrics') {
      const track = currentTrack();
      if (track) void loadLyrics(track);
      syncLyrics(audio.currentTime);
    }
  };

  const updateTrackUI = () => {
    const track = currentTrack();
    if (!track || !collection) return;

    const cover = track.cover || collection.cover;
    setImage(panelCover, panelPlaceholder, cover);
    setImage(coverImage, coverPlaceholder, cover);

    if (songName) songName.textContent = track.name;
    if (artistName) artistName.textContent = track.artist || '未知艺术家';

    if (collectionLabel) {
      collectionLabel.textContent = activeSource?.type === 'playlist' ? '歌单' : '单曲';
    }
    if (collectionName) collectionName.textContent = collection.name;

    const label = collection.tracks.length > 1 ? `${collection.name} · ${track.name}` : track.name;
    coverButton.title = label;
    coverButton.setAttribute('aria-label', `${isPlaying ? '暂停' : '播放'}音乐：${track.name}`);
    if (playButton) playButton.setAttribute('aria-label', isPlaying ? '暂停' : '播放');

    resetLyrics(track.id);
    if (currentView === 'lyrics' && root.dataset.mode === 'global') void loadLyrics(track);

    updateActiveTrack();
    syncLyrics(audio.currentTime);
  };

  const renderCollection = (value: Collection) => {
    if (status) status.hidden = true;
    root.dataset.state = isPlaying ? 'playing' : 'ready';
    renderTrackList(list, value, (index) => void playIndex(index, { reportError: true }));
    updateTrackUI();
  };

  const captureState = () => {
    if (!activeKey || !collection) return;
    const track = collection.tracks[currentIndex];
    if (!track) return;

    queueStates.set(activeKey, {
      collection,
      currentIndex,
      trackId: track.id,
      position: audio.ended ? 0 : audio.currentTime || 0,
      wasPlaying: !audio.paused,
      history: [...history],
    });
  };

  const urlCache = createUrlCache(apiBase);

  const resetProgress = () => {
    if (progress) {
      progress.value = '0';
      progress.disabled = true;
    }
    if (timeLabel) timeLabel.textContent = '0:00 / 0:00';
  };

  const markUnavailable = (index: number) => {
    root
      .querySelector<HTMLElement>(`[data-music-track="${index}"]`)
      ?.classList.add('is-unavailable');
  };

  const playIndex = async (
    index: number,
    options: { reportError?: boolean; seek?: number | null; history?: number[] } = {},
  ) => {
    const track = collection?.tracks[index];
    if (!track) return;

    const request = selection.begin(index);
    setError(null);
    const url = await urlCache.get(track.id).catch(() => null);
    if (!request.finish()) return;
    if (!url) {
      markUnavailable(index);
      if (audio.paused) root.dataset.state = 'error';
      setError(`《${track.name}》暂不可播放`);
      return;
    }

    currentIndex = index;
    if (options.history) history = options.history;
    updateTrackUI();
    root
      .querySelector<HTMLElement>(`[data-music-track="${index}"]`)
      ?.classList.remove('is-unavailable');

    if (audio.dataset.trackId !== track.id || audio.getAttribute('src') !== url) {
      audio.pause();
      resetProgress();
      audio.src = url;
      audio.dataset.trackId = track.id;
      audio.load();
    }

    if (pendingSeek && pendingSeek.index !== index) pendingSeek = null;
    const seek = options.seek ?? (pendingSeek?.index === index ? pendingSeek.time : null);
    if (pendingSeek?.index === index) pendingSeek = null;
    if (typeof seek === 'number' && Number.isFinite(seek)) {
      const applySeek = () => {
        if (!request.current()) return;
        const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
        const target = duration > 0 ? Math.min(seek, Math.max(0, duration - 0.5)) : seek;
        audio.currentTime = Math.max(0, target);
      };

      if (audio.readyState >= 1) applySeek();
      else audio.addEventListener('loadedmetadata', applySeek, { once: true });
    }

    try {
      await audio.play();
    } catch {
      if (!request.current()) return;
      if (options.reportError) {
        root.dataset.state = 'error';
        setError('播放失败，请稍后重试');
      } else {
        setPlaying(false);
      }
    }
  };

  const skipTrack = (delta: number) => {
    const next = nextTrack(
      shuffle ? currentIndex : (selection.pending ?? currentIndex),
      collection?.tracks.length ?? 0,
      delta,
      shuffle,
      history,
    );
    void playIndex(next.index, { reportError: true, history: next.history });
  };

  const togglePlayback = async () => {
    selection.cancel();
    if (!audio.paused) {
      audio.pause();
      return;
    }

    if (!collection) {
      const page = document.body;
      await ensureSourceLoaded();
      if (!collection || page !== document.body || root.dataset.dismissed === 'true') return;
    }

    const track = currentTrack();
    if (!track) return;

    const sameTrack = audio.dataset.trackId === track.id;
    if (!sameTrack || !urlCache.isFresh(track.id)) {
      await playIndex(currentIndex, {
        reportError: true,
        seek: sameTrack ? (audio.ended ? 0 : audio.currentTime) : undefined,
      });
      return;
    }

    if (audio.ended) audio.currentTime = 0;
    try {
      setError(null);
      await audio.play();
    } catch {
      root.dataset.state = 'error';
      setError('播放失败，请稍后重试');
    }
  };

  const syncProgress = () => {
    if (!progress || !timeLabel) return;
    const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
    if (duration <= 0) return;

    progress.disabled = false;
    progress.value = String(Math.min(100, (audio.currentTime / duration) * 100));
    timeLabel.textContent = `${formatDuration(audio.currentTime)} / ${formatDuration(duration)}`;
    syncLyrics(audio.currentTime);
  };

  const setPanelOpen = (open: boolean, restoreFocus = false) => {
    root.dataset.open = String(open);
    panel.hidden = !open;
    updateLauncherLabel();
    launcher.setAttribute('aria-expanded', String(open));

    if (open) {
      panel.focus({ preventScroll: true });
      void ensureSourceLoaded();
    } else if (restoreFocus) {
      launcher.focus();
    }
  };

  const getPageSource = (): NeteaseSource | null => {
    const raw = (document.body.dataset.pageMusic ?? '').trim();
    return (raw ? parseNeteaseMusicSource(raw) : null) ?? globalSource;
  };

  const primeSource = (source: NeteaseSource, cached: Collection) => {
    activeKey = sourceKey(source);
    activeSource = source;
    collection = cached;
    currentIndex = 0;
    history = [];
    pendingSeek = null;
    audio.dataset.trackId = '';
    resetProgress();
    renderCollection(cached);
  };

  const ensureSourceLoaded = async (): Promise<void> => {
    const source = getPageSource();
    if (!source) return;

    const key = sourceKey(source);
    if (activeKey === key && collection) return;
    if (activeKey === key && collectionPromise) {
      await collectionPromise.catch(() => null);
      return;
    }

    await switchSource(source, false);
  };

  const switchSource = async (source: NeteaseSource, resume: boolean) => {
    const key = sourceKey(source);
    if (activeKey === key && (collection || collectionPromise)) return;

    const token = ++switchToken;
    captureState();
    audio.pause();
    selection.cancel();

    activeKey = key;
    activeSource = source;
    collection = null;
    currentIndex = 0;
    history = [];
    pendingSeek = null;
    setImage(panelCover, panelPlaceholder, '');
    setImage(coverImage, coverPlaceholder, '');
    resetLyrics();
    setError(null);
    root.dataset.state = 'loading';

    if (status) {
      status.hidden = false;
      status.textContent = source.type === 'playlist' ? '正在加载歌单…' : '正在加载歌曲…';
    }
    if (collectionName) collectionName.textContent = '加载中…';
    if (songName) songName.textContent = '正在加载…';
    if (artistName) artistName.textContent = '';

    const saved = queueStates.get(key);
    const request = saved?.collection
      ? Promise.resolve(saved.collection)
      : loadCollectionCached(apiBase, source);
    collectionPromise = request;

    let value: Collection;
    try {
      value = await request;
    } catch {
      if (token !== switchToken) return;
      collectionPromise = null;
      root.dataset.state = 'error';
      if (status) status.hidden = true;
      if (collectionName) collectionName.textContent = '加载失败';
      if (songName)
        songName.textContent = source.type === 'playlist' ? '无法加载歌单' : '无法加载歌曲';
      if (artistName) artistName.textContent = '请检查网络或 API 配置';
      setError(source.type === 'playlist' ? '歌单加载失败，请稍后重试' : '音乐信息加载失败');
      return;
    }

    if (token !== switchToken) return;
    collectionPromise = null;
    collection = value;

    if (saved) {
      const index = value.tracks.findIndex((track) => track.id === saved.trackId);
      currentIndex = index >= 0 ? index : Math.min(saved.currentIndex, value.tracks.length - 1);
      history = [...saved.history];
      pendingSeek = saved.position > 0 ? { index: currentIndex, time: saved.position } : null;
    }

    renderCollection(value);
    const shouldPlay = root.dataset.dismissed !== 'true' && (resume || Boolean(saved?.wasPlaying));
    if (shouldPlay) {
      await playIndex(currentIndex);
    } else {
      // 不自动播放时不要预取音频地址；等用户点击播放再请求
      audio.dataset.trackId = '';
      resetProgress();
      updateTrackUI();
    }
  };

  const syncPageContext = async (allowLoad = true) => {
    if (!apiBase) {
      root.remove();
      return;
    }

    const pageSource = getPageSource();
    const mode = (document.body.dataset.pageMusic ?? '').trim() ? 'article' : 'global';
    root.dataset.mode = mode;
    root.dataset.dismissed = 'false';

    if (mode === 'article' && !panel.hidden) setPanelOpen(false);
    if (!pageSource || activeKey !== sourceKey(pageSource)) {
      selection.cancel();
      switchToken++;
      collectionPromise = null;
    }
    if (!pageSource) {
      root.hidden = true;
      audio.pause();
      booted = true;
      return;
    }

    root.hidden = false;
    const key = sourceKey(pageSource);
    const same = activeKey === key && Boolean(collection || collectionPromise);

    if (same) {
      if (collection) updateTrackUI();
      booted = true;
      return;
    }

    const resume = booted && !audio.paused;
    const cached = readCollectionCache(pageSource);

    const panelOpen = root.dataset.open === 'true';

    // 首次进入普通页面时只读缓存；没有缓存就等用户打开面板，避免空抓歌单
    if (cached && !allowLoad) {
      primeSource(pageSource, cached);
    } else if (cached || resume || mode === 'article' || panelOpen) {
      void switchSource(pageSource, resume);
    }

    booted = true;
  };

  applyVolume(volume, false);
  updateShuffleUI();
  resetProgress();
  setPlaying(false);
  setView('list');

  launcher.addEventListener('click', () => setPanelOpen(panel.hidden));
  panelClose?.addEventListener('click', () => setPanelOpen(false, true));
  playButton?.addEventListener('click', () => void togglePlayback());
  prevButton?.addEventListener('click', () => skipTrack(-1));
  nextButton?.addEventListener('click', () => skipTrack(1));
  coverButton.addEventListener('click', () => void togglePlayback());

  shuffleButton?.addEventListener('click', () => {
    shuffle = !shuffle;
    writeBoolean(SHUFFLE_KEY, shuffle);
    updateShuffleUI();
  });

  muteButton?.addEventListener('click', () => {
    muted = !muted;
    if (!muted && volume === 0) {
      volume = 0.8;
      writeNumber(VOLUME_KEY, volume);
    }
    audio.muted = muted;
    writeBoolean(MUTED_KEY, muted);
    updateVolumeUI();
  });

  volumeInput?.addEventListener('input', () => {
    muted = false;
    audio.muted = false;
    writeBoolean(MUTED_KEY, false);
    applyVolume(Number(volumeInput.value));
  });

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => {
      const view = tab.dataset.musicTab === 'lyrics' ? 'lyrics' : 'list';
      setView(view);
    });
    tab.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      const direction = event.key === 'ArrowRight' ? 1 : -1;
      const next = tabs[(index + direction + tabs.length) % tabs.length];
      next?.focus();
      next?.click();
    });
  });

  progress?.addEventListener('input', () => {
    const duration = audio.duration;
    if (!Number.isFinite(duration) || duration <= 0) return;
    audio.currentTime = (Number(progress.value) / 100) * duration;
    syncLyrics(audio.currentTime);
  });

  audio.addEventListener('play', () => setPlaying(true));
  audio.addEventListener('pause', () => setPlaying(false));
  audio.addEventListener('timeupdate', syncProgress);
  audio.addEventListener('loadedmetadata', syncProgress);
  audio.addEventListener('durationchange', syncProgress);
  audio.addEventListener('ended', () => {
    if (!collection) {
      setPlaying(false);
      return;
    }
    if (shuffle || currentIndex < collection.tracks.length - 1) {
      if (selection.pending === null) skipTrack(1);
    } else {
      setPlaying(false);
    }
  });
  audio.addEventListener('error', () => {
    const id = audio.dataset.trackId;
    if (!id) return;
    urlCache.invalidate(id);
    audio.dataset.trackId = '';
    root.dataset.state = 'error';
    setError('音频加载失败');
  });

  panelCover?.addEventListener('error', () => {
    panelCover.hidden = true;
    if (panelPlaceholder) panelPlaceholder.hidden = false;
  });
  coverImage?.addEventListener('error', () => {
    coverImage.hidden = true;
    if (coverPlaceholder) coverPlaceholder.hidden = false;
  });

  articleClose?.addEventListener('click', () => {
    selection.cancel();
    audio.pause();
    captureState();
    root.dataset.dismissed = 'true';
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && root.dataset.mode === 'global' && !panel.hidden) {
      event.stopPropagation();
      setPanelOpen(false, true);
    }
  });

  let pageLoadSeen = false;

  document.addEventListener('astro:before-swap', captureState);
  document.addEventListener('astro:after-swap', () => {
    void syncPageContext(true);
  });
  document.addEventListener('astro:page-load', () => {
    // 首次 page-load 与下面的直接初始化重复，只处理后续导航
    if (!pageLoadSeen) {
      pageLoadSeen = true;
      return;
    }
    void syncPageContext(true);
  });
  window.addEventListener('pagehide', captureState);

  void syncPageContext(false);
};

const root = document.querySelector<HTMLElement>('[data-music-player]');

if (root && root.dataset.musicReady !== 'true') {
  root.dataset.musicReady = 'true';
  setupPlayer(root);
}
