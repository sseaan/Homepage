import type { Collection } from './api';

export const renderTrackList = (
  list: HTMLOListElement | null,
  value: Collection,
  select: (index: number) => void,
) => {
  if (!list) return;
  const fragment = document.createDocumentFragment();

  value.tracks.forEach((track, index) => {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'music-panel__track';
    button.dataset.musicTrack = String(index);
    button.setAttribute('aria-label', `${track.name}${track.artist ? ` · ${track.artist}` : ''}`);

    const number = document.createElement('span');
    number.className = 'music-panel__track-index';
    number.setAttribute('aria-hidden', 'true');
    number.textContent = String(index + 1).padStart(2, '0');

    const body = document.createElement('span');
    body.className = 'music-panel__track-body';

    const name = document.createElement('span');
    name.className = 'music-panel__track-name';
    name.textContent = track.name;

    const artist = document.createElement('span');
    artist.className = 'music-panel__track-artist';
    artist.textContent = track.artist || '未知艺术家';

    body.append(name, artist);
    button.append(number, body);
    button.addEventListener('click', () => {
      select(index);
    });

    item.append(button);
    fragment.append(item);
  });

  list.replaceChildren(fragment);
  list.hidden = false;
};
