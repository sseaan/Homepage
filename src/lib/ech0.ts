/**
 * Ech0 Atom Feed 解析、清洗与请求。
 *
 * 安全边界：
 * - Feed 内容视为不可信 HTML：优先用原生 Sanitizer API（`Element.setHTML`）白名单清洗；
 *   Safari 等缺少原生实现时才按需加载 DOMPurify，不给已经支持原生 API 的浏览器发多余体积；
 * - 链接只允许 http(s)，指向 echo.ssean.cn 的内部地址统一升级为 https；
 * - 图片必须使用 https（内部 http 先升级，其余 http 图片直接丢弃）；
 * - 外链统一加 target/rel，图片加 lazy / no-referrer。
 *
 * 浏览器与测试（jsdom）都会用到 DOM API，因此本模块只在客户端脚本或测试中导入。
 */

export interface Ech0Item {
  id: string;
  title: string;
  /** 在 Ech0 上查看原文的地址（已规范化） */
  url: string;
  publishedAt: Date;
  /** 已清洗、可安全插入的 HTML */
  html: string;
}

export interface Ech0Feed {
  title: string;
  /** 站点地址（已规范化到 https） */
  siteUrl: string;
  items: Ech0Item[];
  /** Feed 中的原始条目数 */
  total: number;
  /** 因缺字段 / 日期非法被跳过的条目数 */
  skipped: number;
}

export interface ParseOptions {
  feedUrl: string;
  maxItems?: number;
}

export interface FetchOptions extends ParseOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
}

export class Ech0ParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'Ech0ParseError';
  }
}

export class Ech0FetchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'Ech0FetchError';
  }
}

const INTERNAL_HOST = 'echo.ssean.cn';
const DEFAULT_MAX_ITEMS = 10;

const ALLOWED_TAGS = [
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'ul',
  'ol',
  'li',
  'blockquote',
  'code',
  'pre',
  'a',
  'img',
  'span',
  'hr',
];

const ALLOWED_ATTR = ['href', 'src', 'alt', 'title'];

const FORBID_TAGS = [
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'form',
  'input',
  'button',
  'svg',
  'math',
  'video',
  'audio',
  'source',
];

const FORBID_ATTR = ['style', 'class', 'id', 'srcset', 'sizes', 'onerror', 'onload', 'onclick'];

/**
 * 不认识的包装元素：拆掉标签但保留文字，与 DOMPurify 的 `KEEP_CONTENT` 对齐。
 * 原生 Sanitizer 默认会把未列入 elements 的元素连同内容一起删掉。
 */
const UNWRAP_TAGS = [
  'div',
  'section',
  'article',
  'header',
  'footer',
  'aside',
  'nav',
  'main',
  'figure',
  'figcaption',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'td',
  'th',
  'caption',
  'dl',
  'dt',
  'dd',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'small',
  'sub',
  'sup',
  'mark',
  'del',
  'ins',
  'time',
  'abbr',
  'cite',
  'q',
];

/** 原生 Sanitizer 配置：与下面的 DOMPurify 白名单保持一致 */
const SANITIZER_CONFIG = {
  elements: ALLOWED_TAGS,
  attributes: ALLOWED_ATTR,
  replaceWithChildrenElements: UNWRAP_TAGS,
};

/** DOMPurify 回退配置：按 guide 的要求对齐原生行为（不保留 aria-* / data-*） */
const PURIFY_CONFIG = {
  ALLOWED_TAGS,
  ALLOWED_ATTR,
  ALLOW_DATA_ATTR: false,
  ALLOW_ARIA_ATTR: false,
  FORBID_TAGS,
  FORBID_ATTR,
  KEEP_CONTENT: true,
};

type DOMPurifyModule = typeof import('dompurify').default;

let domPurifyPromise: Promise<DOMPurifyModule> | undefined;

/** DOMPurify 只在浏览器缺少原生 Sanitizer API 时才会下载 */
const loadDOMPurify = (): Promise<DOMPurifyModule> => {
  domPurifyPromise ??= import('dompurify').then((module) => module.default ?? module);
  return domPurifyPromise;
};

/** 把不可信 HTML 清洗后放进一个游离容器，后续再做 URL / 图片 / 话题标签规范化 */
async function sanitizeIntoContainer(raw: string): Promise<Element> {
  const container = document.implementation.createHTMLDocument('').createElement('div');

  if ('setHTML' in Element.prototype) {
    container.setHTML(raw, { sanitizer: SANITIZER_CONFIG });
    return container;
  }

  const DOMPurify = await loadDOMPurify();
  container.innerHTML = DOMPurify.sanitize(raw, PURIFY_CONFIG);
  return container;
}

/** 取直接子元素（忽略命名空间前缀差异） */
function childElement(parent: Element, localName: string): Element | undefined {
  return Array.from(parent.children).find((child) => child.localName === localName);
}

function childText(parent: Element, localName: string): string {
  return childElement(parent, localName)?.textContent?.trim() ?? '';
}

/** 规范化 URL：只保留 http(s)，内部域名升级为 https */
export function normalizeUrl(raw: string, base: string): URL | null {
  if (!raw) return null;
  try {
    const url = new URL(raw, base);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (url.hostname === INTERNAL_HOST || url.hostname.endsWith(`.${INTERNAL_HOST}`)) {
      url.protocol = 'https:';
    }
    return url;
  } catch {
    return null;
  }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * 清洗 Feed 中的 HTML。
 * @param raw 原始 HTML（或纯文本）
 * @param base 用于解析相对地址的基准 URL
 */
export async function sanitizeEch0Html(raw: string, base: string): Promise<string> {
  if (!raw) return '';

  const container = await sanitizeIntoContainer(raw);

  // 链接：只保留 http(s)，内部域名升级 https，外链加安全属性
  container.querySelectorAll('a').forEach((anchor) => {
    const resolved = normalizeUrl(anchor.getAttribute('href') ?? '', base);
    if (!resolved) {
      anchor.removeAttribute('href');
      anchor.removeAttribute('target');
      anchor.removeAttribute('rel');
      return;
    }
    anchor.setAttribute('href', resolved.href);
    anchor.setAttribute('target', '_blank');
    anchor.setAttribute('rel', 'noopener noreferrer nofollow ugc');
  });

  // 图片：必须 https；内部 http 先升级，其他 http 图片移除
  container.querySelectorAll('img').forEach((image) => {
    const resolved = normalizeUrl(image.getAttribute('src') ?? '', base);
    if (!resolved || resolved.protocol !== 'https:') {
      image.remove();
      return;
    }
    image.setAttribute('src', resolved.href);
    image.setAttribute('loading', 'lazy');
    image.setAttribute('decoding', 'async');
    image.setAttribute('referrerpolicy', 'no-referrer');
    if (!image.hasAttribute('alt')) image.setAttribute('alt', '');
  });

  // Ech0 用 <span class="tag">#标签</span> 表示话题；class 被清洗掉后按文本补回站点样式
  container.querySelectorAll('span').forEach((span) => {
    if (span.textContent?.trim().startsWith('#')) span.classList.add('ech0-tag');
  });

  return container.innerHTML;
}

/** 解析 Atom 文本；不发起任何网络请求 */
export async function parseEch0Feed(xml: string, options: ParseOptions): Promise<Ech0Feed> {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const parserError = doc.querySelector('parsererror');
  const root = doc.documentElement;

  if (parserError || !root || root.localName !== 'feed') {
    throw new Ech0ParseError('Feed 不是有效的 Atom 文档');
  }

  const feedUrl = options.feedUrl;
  const maxItems = options.maxItems ?? DEFAULT_MAX_ITEMS;

  const feedLink = Array.from(root.children).find(
    (child) =>
      child.localName === 'link' && (child.getAttribute('rel') || 'alternate') === 'alternate',
  );
  const siteUrl = normalizeUrl(feedLink?.getAttribute('href') ?? '', feedUrl)?.href ?? feedUrl;
  const title = childText(root, 'title') || 'Ech0';

  const entries = Array.from(root.children).filter((child) => child.localName === 'entry');
  const candidates: { entry: Element; id: string; url: string; publishedAt: Date }[] = [];
  const seen = new Set<string>();
  let skipped = 0;

  for (const entry of entries) {
    const id = childText(entry, 'id');
    const entryLink = Array.from(entry.children).find(
      (child) =>
        child.localName === 'link' && (child.getAttribute('rel') || 'alternate') === 'alternate',
    );
    const url = normalizeUrl(entryLink?.getAttribute('href') ?? '', siteUrl)?.href ?? siteUrl;
    const dateText = childText(entry, 'updated') || childText(entry, 'published');
    const publishedAt = new Date(dateText);

    if (!dateText || Number.isNaN(publishedAt.valueOf())) {
      skipped += 1;
      continue;
    }

    const key = id || url;
    if (seen.has(key)) continue;
    seen.add(key);
    candidates.push({ entry, id: key, url, publishedAt });
  }

  // 先按原来的去重和排序规则选出可见条目，再清洗每条要输出的 HTML。
  candidates.sort((a, b) => b.publishedAt.valueOf() - a.publishedAt.valueOf());
  const items: Ech0Item[] = [];
  for (const { entry, id, url, publishedAt } of candidates.slice(0, Math.max(0, maxItems))) {
    const content = childElement(entry, 'content') ?? childElement(entry, 'summary');
    const type = content?.getAttribute('type') ?? 'text';
    const raw = content?.textContent ?? '';
    const rawHtml = type === 'html' || type === 'xhtml' ? raw : `<p>${escapeHtml(raw)}</p>`;

    items.push({
      id,
      title: childText(entry, 'title'),
      url,
      publishedAt,
      html: await sanitizeEch0Html(rawHtml, url),
    });
  }

  return {
    title,
    siteUrl,
    items,
    total: entries.length,
    skipped,
  };
}

/**
 * 请求并解析 Ech0 Feed。
 * - 不携带 Cookie / 站点登录态（credentials: 'omit'）
 * - 有明确超时，避免页面无限等待
 */
export async function fetchEch0Feed(options: FetchOptions): Promise<Ech0Feed> {
  const timeoutMs = options.timeoutMs ?? 10_000;
  const deadline = AbortSignal.timeout(timeoutMs);
  const signal = options.signal ? AbortSignal.any([options.signal, deadline]) : deadline;

  try {
    const response = await fetch(options.feedUrl, {
      credentials: 'omit',
      mode: 'cors',
      cache: 'no-store',
      headers: { Accept: 'application/atom+xml, application/xml;q=0.9, text/xml;q=0.8' },
      signal,
    });

    if (!response.ok) {
      throw new Ech0FetchError(`Ech0 返回 HTTP ${response.status}`);
    }

    const xml = await response.text();
    return await parseEch0Feed(xml, { feedUrl: options.feedUrl, maxItems: options.maxItems });
  } catch (error) {
    if (options.signal?.aborted) throw options.signal.reason;
    if (deadline.aborted) {
      throw new Ech0FetchError('读取 Feed 超时，请稍后重试。');
    }
    if (error instanceof Ech0FetchError || error instanceof Ech0ParseError) throw error;
    throw new Ech0FetchError('无法连接 Ech0，可能是网络问题或跨域限制。');
  }
}
