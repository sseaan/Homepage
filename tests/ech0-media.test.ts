import { afterEach, expect, it } from 'vitest';
import { arrangeMedia } from '../src/lib/ech0-media';
import previews from '../src/data/ech0-thumbnails.json';
import { existsSync } from 'node:fs';

let lifecycle = new AbortController();
afterEach(() => {
  lifecycle.abort();
  lifecycle = new AbortController();
  document.body.replaceChildren();
});

function media(sources: string[]) {
  const content = document.createElement('div');
  const images = sources.map((src) => {
    const image = document.createElement('img');
    image.src = src;
    content.append(image);
    return image;
  });
  arrangeMedia(content, 'https://echo.ssean.cn/', lifecycle.signal);
  document.body.append(content);
  return { content, images };
}
const fail = (image: HTMLImageElement) => image.dispatchEvent(new Event('error'));

it('只有已知图床的普通图片才追加缩放参数，原图留给灯箱', () => {
  const url = 'https://img.mvr.cc/ech0/images/test.jpg';
  const { images } = media([url, url + '?v=1', 'https://other.example/1.png']);
  expect(images[0].dataset.originalSrc).toBe(url);
  expect(images[0].srcset).toContain('?w=360&fmt=webp 360w');
  expect(images[0].sizes).toContain('43rem');
  expect(images[1].srcset).toBe('');
  expect(images[2].srcset).toBe('');
});

it('本地预览清单对应的文件均存在，预览失败只尝试一次原图', () => {
  for (const [src, widths] of Object.entries(previews)) {
    const {
      images: [image],
      content,
    } = media([src]);
    for (const width of widths) {
      const file = '/images/ech0/' + src.split('/').pop() + '.' + width + '.webp';
      expect(existsSync('public' + file)).toBe(true);
      expect(image.srcset).toContain(file);
    }
    fail(image);
    expect(image.srcset).toBe('');
    expect(image.src).toBe(src);
    fail(image);
    expect(content.querySelector('.ech0-media')).toBeNull();
    expect(content.textContent).toContain('查看原文');
  }
});

it('坏图从宫格移除，重算轮播计数并降级为单图和文本', () => {
  const { content, images } = media(
    Array.from({ length: 5 }, (_, i) => 'https://example.org/' + i + '.jpg'),
  );
  content.append('保留正文');
  expect(content.querySelectorAll('.ech0-grid__cell')).toHaveLength(5);
  fail(images[0]);
  expect(content.querySelector('.ech0-carousel__status')?.textContent).toBe('1 / 4');
  fail(images[1]);
  fail(images[2]);
  expect(content.querySelectorAll('.ech0-carousel__slide')).toHaveLength(2);
  expect(content.querySelector('.ech0-carousel__slide')?.getAttribute('aria-label')).toBe(
    '第 1 张，共 2 张',
  );
  fail(images[3]);
  expect(content.querySelector('.ech0-media--single img')).toBe(images[4]);
  expect(content.querySelector('.ech0-carousel__controls')).toBeNull();
  fail(images[4]);
  expect(content.textContent).toBe('保留正文');
});

it('切页后忽略迟到的图片错误', () => {
  const { images, content } = media(['https://example.org/test.jpg']);
  lifecycle.abort();
  fail(images[0]);
  expect(content.querySelector('img')).toBe(images[0]);
});
