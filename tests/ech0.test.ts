import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  Ech0ParseError,
  fetchEch0Feed,
  normalizeUrl,
  parseEch0Feed,
  sanitizeEch0Html,
} from '../src/lib/ech0';

const fixture = (name: string) =>
  readFileSync(path.join(process.cwd(), 'tests/fixtures', name), 'utf8');
const FEED_URL = 'https://echo.ssean.cn/rss';

describe('fetchEch0Feed', () => {
  it('切页取消请求时不误报超时', async () => {
    const controller = new AbortController();
    vi.stubGlobal(
      'fetch',
      (_url: string, { signal }: RequestInit) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () => reject(signal.reason), { once: true });
        }),
    );
    try {
      const request = fetchEch0Feed({ feedUrl: FEED_URL, signal: controller.signal });
      controller.abort();
      await expect(request).rejects.toMatchObject({ name: 'AbortError' });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('parseEch0Feed', () => {
  it('排序、去重、跳过非法日期并按数量截断', async () => {
    const feed = await parseEch0Feed(fixture('ech0-valid.xml'), {
      feedUrl: FEED_URL,
      maxItems: 10,
    });

    expect(feed.title).toBe('Test Ech0');
    expect(feed.siteUrl).toBe('https://echo.ssean.cn/');
    expect(feed.total).toBe(6);
    expect(feed.skipped).toBe(1);
    expect(feed.items.map((item) => item.title)).toEqual(['New', 'Plain text', 'Middle', 'Old']);
    expect(new Set(feed.items.map((item) => item.id)).size).toBe(feed.items.length);
  });

  it('maxItems 限制返回数量', async () => {
    const feed = await parseEch0Feed(fixture('ech0-valid.xml'), { feedUrl: FEED_URL, maxItems: 2 });
    expect(feed.items.map((item) => item.title)).toEqual(['New', 'Plain text']);
  });

  it('把内部 http 链接与图片升级为 https', async () => {
    const feed = await parseEch0Feed(fixture('ech0-valid.xml'), {
      feedUrl: FEED_URL,
      maxItems: 10,
    });
    const newest = feed.items[0];

    expect(newest.url).toBe('https://echo.ssean.cn/echo/3');
    expect(newest.html).toContain('src="https://echo.ssean.cn/api/files/a.png"');
    expect(newest.html).toContain('referrerpolicy="no-referrer"');
    expect(newest.html).toContain('loading="lazy"');
    expect(newest.html).not.toContain('http://echo.ssean.cn');
    expect(feed.items.at(-1)?.html).toContain('ech0-tag');
  });

  it('纯文本 content 中的 HTML 会被当作文本', async () => {
    const feed = await parseEch0Feed(fixture('ech0-valid.xml'), {
      feedUrl: FEED_URL,
      maxItems: 10,
    });
    const plain = feed.items.find((item) => item.title === 'Plain text');
    expect(plain?.html).not.toContain('<b>');
    expect(plain?.html).toContain('&lt;b&gt;not bold&lt;/b&gt;');
  });

  it('空 Feed 返回空列表而不是报错', async () => {
    const feed = await parseEch0Feed(fixture('ech0-empty.xml'), { feedUrl: FEED_URL });
    expect(feed.items).toEqual([]);
    expect(feed.total).toBe(0);
  });

  it('无效 XML 抛出 Ech0ParseError', async () => {
    await expect(parseEch0Feed(fixture('ech0-invalid.xml'), { feedUrl: FEED_URL })).rejects.toThrow(
      Ech0ParseError,
    );
    await expect(parseEch0Feed('<html></html>', { feedUrl: FEED_URL })).rejects.toThrow(
      Ech0ParseError,
    );
    await expect(parseEch0Feed('', { feedUrl: FEED_URL })).rejects.toThrow(Ech0ParseError);
  });
});

describe('sanitizeEch0Html', () => {
  const base = 'https://echo.ssean.cn/echo/evil';

  it('移除脚本、样式、iframe、事件处理器和危险协议', async () => {
    const html = await sanitizeEch0Html(fixture('ech0-malicious.xml'), base);
    const feed = await parseEch0Feed(fixture('ech0-malicious.xml'), { feedUrl: FEED_URL });
    const content = feed.items[0]?.html ?? html;

    expect(content).not.toContain('<script');
    expect(content).not.toContain('<style');
    expect(content).not.toContain('<iframe');
    expect(content).not.toContain('onclick');
    expect(content).not.toContain('onerror');
    expect(content).not.toContain('javascript:');
    expect(content).not.toContain('style=');
    expect(content).toContain('hello');
    expect(content).toContain('ech0-tag');
  });

  it('内部链接升级 https，外链补 target/rel', async () => {
    const feed = await parseEch0Feed(fixture('ech0-malicious.xml'), { feedUrl: FEED_URL });
    const content = feed.items[0]?.html ?? '';

    expect(content).toContain('href="https://echo.ssean.cn/x"');
    expect(content).toContain('href="https://example.com/"');
    expect(content).toContain('rel="noopener noreferrer nofollow ugc"');
    expect(content).toContain('target="_blank"');
  });

  it('图片必须是 https：内部升级，外部 http 与 data URI 删除', async () => {
    const feed = await parseEch0Feed(fixture('ech0-malicious.xml'), { feedUrl: FEED_URL });
    const content = feed.items[0]?.html ?? '';

    expect(content).toContain('src="https://echo.ssean.cn/a.png"');
    expect(content).not.toContain('evil.example/b.png');
    expect(content).not.toContain('data:image');
  });

  it('相对链接按文章地址解析', async () => {
    const html = await sanitizeEch0Html('<p><a href="/echo/next">next</a></p>', base);
    expect(html).toContain('href="https://echo.ssean.cn/echo/next"');
  });

  it('非 http(s) 协议不保留 href', async () => {
    const html = await sanitizeEch0Html('<p><a href="mailto:x@example.com">mail</a></p>', base);
    expect(html).not.toContain('href=');
    expect(html).toContain('mail');
  });

  it('有原生 setHTML 时走原生路径，不回退 DOMPurify', async () => {
    const proto = Element.prototype as unknown as Record<string, unknown>;
    const original = Object.getOwnPropertyDescriptor(Element.prototype, 'setHTML');
    const calls: string[] = [];

    // jsdom 没有 Sanitizer API，用最小实现模拟“原生存在”的分支
    Object.defineProperty(Element.prototype, 'setHTML', {
      configurable: true,
      writable: true,
      value(this: Element, html: string) {
        calls.push(html);
        const parsed = new DOMParser().parseFromString(html, 'text/html');
        this.replaceChildren(...Array.from(parsed.body.childNodes));
      },
    });

    try {
      const html = await sanitizeEch0Html('<p><a href="/echo/next">next</a></p>', base);
      expect(calls).toHaveLength(1);
      expect(html).toContain('href="https://echo.ssean.cn/echo/next"');
    } finally {
      if (original) Object.defineProperty(Element.prototype, 'setHTML', original);
      else delete proto.setHTML;
    }
  });
});

describe('normalizeUrl', () => {
  it('只允许 http(s)，内部域名强制 https', async () => {
    expect(normalizeUrl('http://echo.ssean.cn/echo/1', FEED_URL)?.href).toBe(
      'https://echo.ssean.cn/echo/1',
    );
    expect(normalizeUrl('https://example.com/a', FEED_URL)?.href).toBe('https://example.com/a');
    expect(normalizeUrl('javascript:alert(1)', FEED_URL)).toBeNull();
    expect(normalizeUrl('mailto:a@example.com', FEED_URL)).toBeNull();
    expect(normalizeUrl('', FEED_URL)).toBeNull();
  });
});
