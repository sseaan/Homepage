// 仅手动同步 Ech0 本地存储的图片。构建始终使用仓库内已有的预览。
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import sharp from 'sharp';
import { format, resolveConfig } from 'prettier';

const origin = 'https://echo.ssean.cn';
const path = 'src/data/ech0-thumbnails.json';
const directory = 'public/images/ech0';
const previews = JSON.parse(await readFile(path, 'utf8'));
const request = async (url) => {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response;
};
const xml = await (await request(origin + '/rss')).text();
const { document } = new JSDOM(xml, { contentType: 'application/xml' }).window;
const sources = new Set();
for (const entry of [...document.querySelectorAll('entry')].slice(0, 10)) {
  const content = entry.querySelector('content,summary')?.textContent ?? '';
  for (const image of JSDOM.fragment(content).querySelectorAll('img[src]')) {
    const url = new URL(image.getAttribute('src'), origin);
    if (url.protocol === 'http:') url.protocol = 'https:';
    if (
      url.origin === origin &&
      !url.search &&
      /^\/api\/files\/images\/[\w-]+\.(?:png|jpe?g|webp)$/i.test(url.pathname)
    ) {
      sources.add(origin + url.pathname);
    }
  }
}
await mkdir(directory, { recursive: true });
for (const src of sources) {
  if (previews[src]) continue;
  const bytes = await (await request(src)).arrayBuffer();
  const original = sharp(Buffer.from(bytes)).autoOrient();
  const name = src.split('/').pop();
  const widths = [];
  for (const width of [360, 720, 1080]) {
    const { data, info } = await original
      .clone()
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
    await writeFile(`${directory}/${name}.${info.width}.webp`, data);
    widths.push(info.width);
    if (info.width < width) break;
  }
  previews[src] = widths;
  console.log(name, widths);
}
await writeFile(
  path,
  await format(JSON.stringify(previews, null, 2), {
    ...(await resolveConfig(path)),
    filepath: path,
  }),
);
