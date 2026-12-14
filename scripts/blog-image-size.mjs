import { writeFile } from 'node:fs/promises';
import { inferRemoteSize } from 'astro/assets/utils/inferRemoteSize.js';
import { format, resolveConfig } from 'prettier';
import dimensions from '../src/data/blog-images.json' with { type: 'json' };

const sources = process.argv.slice(2);
if (!sources.length) throw new Error('请传入正文图片的 HTTPS 地址。');

for (const src of sources) {
  const url = new URL(src);
  if (url.protocol !== 'https:') throw new Error('正文图片必须使用 HTTPS。');
  const { width, height } = await inferRemoteSize(url.href);
  dimensions[url.href] = [width, height];
}

const path = 'src/data/blog-images.json';
const json = JSON.stringify(dimensions, Object.keys(dimensions).sort());
await writeFile(path, await format(json, { ...(await resolveConfig(path)), filepath: path }));
