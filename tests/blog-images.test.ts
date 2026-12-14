import { describe, expect, it } from 'vitest';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import rehypeRaw from 'rehype-raw';
import { rehypeBlogImages } from '../src/lib/rehype-blog-images.mjs';

const src = 'https://img.mvr.cc/blog/Canokey/purchase.png';

describe('博客图片', () => {
  it('为 Markdown 转换得到的图片及原生画廊图片补齐尺寸，保留首屏加载策略', async () => {
    const processor = await createMarkdownProcessor({
      syntaxHighlight: false,
      rehypePlugins: [rehypeRaw, rehypeBlogImages],
    });
    const { code } = await processor.render(
      `![图片](${src})\n\n<figure><img src="${src}" loading="eager" fetchpriority="high"></figure>`,
    );
    const doc = new DOMParser().parseFromString(code, 'text/html');
    expect(
      [...doc.images].map((img) => [img.width, img.height, img.getAttribute('loading')]),
    ).toEqual([
      [1320, 1300, 'lazy'],
      [1320, 1300, 'eager'],
    ]);
  });

  it('保留手写尺寸，未知图片不猜测比例，本地图片交给 Astro', () => {
    const properties = [
      { src, width: 300, height: 200 },
      { src: 'https://example.com/a.jpg' },
      { src: './local.png' },
    ];
    rehypeBlogImages()({
      children: properties.map((props) => ({ type: 'element', tagName: 'img', properties: props })),
    });
    expect(properties[0]).toMatchObject({ width: 300, height: 200 });
    expect(properties[1]).toEqual({
      src: 'https://example.com/a.jpg',
      loading: 'lazy',
      decoding: 'async',
    });
    expect(properties[2]).toEqual({ src: './local.png' });
  });
});
