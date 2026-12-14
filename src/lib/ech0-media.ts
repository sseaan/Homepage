import thumbnails from '../data/ech0-thumbnails.json';

const localWidths: Record<string, number[]> = thumbnails;

function preparePreview(image: HTMLImageElement, grid: boolean) {
  const original = image.dataset.originalSrc ?? image.getAttribute('src');
  if (!original) return;
  const source = new URL(original);
  const widths = localWidths[original];
  const dynamic =
    source.origin === 'https://img.mvr.cc' &&
    /^\/ech0\/images\/[\w-]+\.(png|webp|jpe?g)$/i.test(source.pathname) &&
    !source.search &&
    !source.hash;
  if (!dynamic && !widths) return;

  const candidates = widths ?? (grid ? [160, 320, 640] : [360, 720, 1080, 1440]);
  const preview = (w: number) =>
    dynamic
      ? `${original}?w=${w}&fmt=webp`
      : `/images/ech0/${source.pathname.split('/').pop()}.${w}.webp`;
  image.dataset.originalSrc = original;
  image.sizes = grid
    ? '(max-width: 48rem) calc((100vw - 4rem) / 3), 14rem'
    : '(max-width: 48rem) calc(100vw - 3.5rem), 43rem';
  image.srcset = candidates.map((width) => `${preview(width)} ${width}w`).join(', ');
  image.src = preview(candidates[0]);
}

/** 单图：保持原始比例，最大高度由 CSS 限制 */
const buildSingle = (image: HTMLImageElement): HTMLElement => {
  const wrapper = document.createElement('div');
  wrapper.className = 'ech0-media ech0-media--single';
  wrapper.append(image);
  return wrapper;
};

/** 2–4 张：横向轮播，按钮/方向键/滑动切换 */
const buildCarousel = (images: HTMLImageElement[], signal: AbortSignal): HTMLElement => {
  const wrapper = document.createElement('div');
  wrapper.className = 'ech0-media ech0-media--carousel';
  wrapper.setAttribute('role', 'group');
  wrapper.setAttribute('aria-roledescription', '轮播');
  wrapper.setAttribute('aria-label', `动态图片，共 ${images.length} 张`);

  const viewport = document.createElement('div');
  viewport.className = 'ech0-carousel';
  viewport.tabIndex = 0;
  viewport.setAttribute('aria-label', '使用左右方向键或滑动查看图片');

  const track = document.createElement('div');
  track.className = 'ech0-carousel__track';

  images.forEach((image, index) => {
    const slide = document.createElement('div');
    slide.className = 'ech0-carousel__slide';
    slide.setAttribute('role', 'group');
    slide.setAttribute('aria-label', `第 ${index + 1} 张，共 ${images.length} 张`);
    slide.append(image);
    track.append(slide);
  });

  viewport.append(track);

  const status = document.createElement('span');
  status.className = 'ech0-carousel__status';
  status.setAttribute('aria-hidden', 'true');
  status.textContent = `1 / ${images.length}`;

  const prev = document.createElement('button');
  prev.type = 'button';
  prev.className = 'ech0-carousel__button';
  prev.setAttribute('aria-label', '上一张图片');
  prev.textContent = '←';

  const next = document.createElement('button');
  next.type = 'button';
  next.className = 'ech0-carousel__button';
  next.setAttribute('aria-label', '下一张图片');
  next.textContent = '→';

  const nav = document.createElement('div');
  nav.className = 'ech0-carousel__nav';
  nav.append(prev, next);

  const controls = document.createElement('div');
  controls.className = 'ech0-carousel__controls';
  controls.append(status, nav);

  wrapper.append(viewport, controls);

  const currentIndex = () => {
    const width = viewport.clientWidth || 1;
    return Math.min(images.length - 1, Math.max(0, Math.round(viewport.scrollLeft / width)));
  };

  const update = () => {
    const index = currentIndex();
    status.textContent = `${index + 1} / ${images.length}`;
    prev.disabled = index === 0;
    next.disabled = index === images.length - 1;
  };

  const goTo = (index: number) => {
    const target = Math.min(images.length - 1, Math.max(0, index));
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    viewport.scrollTo({
      left: target * (viewport.clientWidth || 1),
      behavior: reduceMotion ? 'auto' : 'smooth',
    });
  };

  let frame = 0;
  viewport.addEventListener(
    'scroll',
    () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        update();
      });
    },
    { passive: true, signal },
  );

  prev.addEventListener('click', () => goTo(currentIndex() - 1));
  next.addEventListener('click', () => goTo(currentIndex() + 1));

  viewport.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goTo(currentIndex() - 1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      goTo(currentIndex() + 1);
    }
  });

  window.addEventListener('resize', update, { signal });
  signal.addEventListener('abort', () => window.cancelAnimationFrame(frame), { once: true });
  update();

  return wrapper;
};

/** 5 张以上：3 列宫格；超过 9 张时第 9 格显示剩余数量 */
const buildGrid = (images: HTMLImageElement[], itemUrl: string): HTMLElement => {
  const wrapper = document.createElement('div');
  wrapper.className = 'ech0-media ech0-media--grid';
  wrapper.setAttribute('role', 'group');
  wrapper.setAttribute(
    'aria-label',
    `动态图片，共 ${images.length} 张${images.length > 9 ? '，显示前 9 张' : ''}`,
  );

  const shown = images.slice(0, 9);

  shown.forEach((image, index) => {
    const cell = document.createElement('div');
    cell.className = 'ech0-grid__cell';

    if (images.length > 9 && index === shown.length - 1) {
      const link = document.createElement('a');
      link.className = 'ech0-grid__link';
      link.href = itemUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer nofollow ugc';
      link.setAttribute('aria-label', `还有 ${images.length - shown.length} 张图片，在 Ech0 查看`);
      link.append(image);

      const more = document.createElement('span');
      more.className = 'ech0-grid__more';
      more.setAttribute('aria-hidden', 'true');
      more.textContent = `+${images.length - shown.length}`;
      link.append(more);
      cell.append(link);
    } else {
      cell.append(image);
    }

    wrapper.append(cell);
  });

  return wrapper;
};

/** 预览失败先尝试原图。原图也不可用时用剩余节点重建，计数和可访问名称同步更新。 */
export function arrangeMedia(content: HTMLElement, itemUrl: string, signal: AbortSignal) {
  let images = Array.from(content.querySelectorAll('img'));
  if (!images.length) return;
  let media: HTMLElement | undefined;
  let carousel: AbortController | undefined;
  signal.addEventListener('abort', () => carousel?.abort(), { once: true });

  const render = (index = 0) => {
    carousel?.abort();
    media?.remove();
    if (!images.length) {
      if (!content.textContent?.trim()) {
        const message = document.createElement('p');
        message.className = 'ech0-item__placeholder';
        message.textContent = '图片未能加载，请查看原文。';
        content.append(message);
      }
      return;
    }
    if (images.length === 1) media = buildSingle(images[0]);
    else if (images.length <= 4) {
      carousel = new AbortController();
      media = buildCarousel(images, carousel.signal);
    } else media = buildGrid(images, itemUrl);
    content.prepend(media);
    const viewport = media.querySelector<HTMLElement>('.ech0-carousel');
    if (viewport && index > 0) {
      viewport.scrollLeft = viewport.clientWidth * index;
    }
  };

  for (const image of images) {
    image.remove();
    preparePreview(image, images.length >= 5);
    image.addEventListener(
      'error',
      () => {
        if (signal.aborted || !images.includes(image)) return;
        const original = image.dataset.originalSrc;
        if (original && image.hasAttribute('srcset')) {
          image.src = original;
          image.removeAttribute('srcset');
          image.removeAttribute('sizes');
          return;
        }
        const viewport = media?.querySelector<HTMLElement>('.ech0-carousel');
        const selected = viewport
          ? Math.round(viewport.scrollLeft / (viewport.clientWidth || 1))
          : 0;
        const restore = media?.contains(document.activeElement);
        const failed = images.indexOf(image);
        images = images.filter((candidate) => candidate !== image);
        if (images.length === 4) {
          for (const remaining of images) {
            if (remaining.hasAttribute('srcset')) preparePreview(remaining, false);
          }
        }
        const index = Math.max(
          0,
          Math.min(images.length - 1, selected - (failed < selected ? 1 : 0)),
        );
        render(index);
        if (restore)
          (
            images[index] ?? content.parentElement?.querySelector<HTMLElement>('[data-ech0-link]')
          )?.focus({ preventScroll: true });
      },
      { signal },
    );
  }
  render();
}
