import { wrapText } from './text-layout';
import { loadFirstArticleImage } from './load-image';

const drawAsterisk = (
  context: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  lineWidth: number,
) => {
  context.save();
  context.strokeStyle = color;
  context.lineWidth = lineWidth;
  context.lineCap = 'round';
  for (let index = 0; index < 3; index += 1) {
    const angle = (Math.PI / 3) * index + Math.PI / 6;
    context.beginPath();
    context.moveTo(cx - Math.cos(angle) * radius, cy - Math.sin(angle) * radius);
    context.lineTo(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
    context.stroke();
  }
  context.restore();
};

export const renderShareCard = async (data: DOMStringMap, signal: AbortSignal): Promise<Blob> => {
  await document.fonts.ready;
  signal.throwIfAborted();

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas is not available');

  // 跟随当前主题读取令牌，深色模式生成深色卡片
  const rootStyle = getComputedStyle(document.documentElement);
  const token = (name: string, fallback: string) =>
    rootStyle.getPropertyValue(name).trim() || fallback;

  const width = 1080;
  const margin = 84;
  const innerWidth = width - margin * 2;
  // 自定义属性保留 light-dark() 表达式，先让浏览器按当前主题解析为实际颜色。
  const probe = document.createElement('span');
  probe.hidden = true;
  document.body.append(probe);
  const color = (name: string) => {
    probe.style.color = `var(--${name})`;
    return getComputedStyle(probe).color;
  };
  const paper = color('color-bg');
  const ink = color('color-text');
  const muted = color('color-muted');
  const faint = color('color-faint');
  const border = color('color-border');
  const borderStrong = color('color-border-strong');
  const accent = color('doodle-accent');
  probe.remove();
  const sansFont = getComputedStyle(document.body).fontFamily || '"PingFang SC", sans-serif';
  const serifStack = token('--font-serif', 'Georgia, serif').replace(/^ui-serif,\s*/, '');
  const monoStack = token('--font-mono', 'monospace').replace(/^ui-monospace,\s*/, '');

  const titleFont = `600 64px ${serifStack}`;
  const summaryFont = `30px ${sansFont}`;
  const titleLineHeight = 82;
  const summaryLineHeight = 46;

  // 先在窄画布上量文字，再按内容决定卡片高度
  canvas.width = width;
  canvas.height = 10;
  context.fillStyle = ink;
  context.font = titleFont;
  const titleLines = wrapText(context, data.title || '', innerWidth, 3);

  context.fillStyle = muted;
  context.font = summaryFont;
  const summaryLines = wrapText(context, data.summary || '', innerWidth, 3);

  const brandY = 102;
  const ruleY = 148;
  const eyebrowY = 198;
  const titleTop = 240;
  const titleBottom = titleTop + titleLines.length * titleLineHeight;
  const summaryTop = titleBottom + (summaryLines.length > 0 ? 26 : 0);
  const contentBottom = summaryTop + summaryLines.length * summaryLineHeight;

  const media = await loadFirstArticleImage(signal);
  signal.throwIfAborted();
  const mediaTop = contentBottom + 46;
  const mediaHeight = 300;
  const mediaBottom = media ? mediaTop + mediaHeight : mediaTop + 104;
  const footerLineY = mediaBottom + 56;
  const height = Math.max(760, Math.ceil(footerLineY + 128));

  canvas.height = height;

  context.fillStyle = paper;
  context.fillRect(0, 0, width, height);

  // 发丝外框：替代原来的粗黑边
  context.strokeStyle = border;
  context.lineWidth = 2;
  context.strokeRect(24, 24, width - 48, height - 48);

  // ---------- 页眉 ----------
  context.textBaseline = 'middle';
  context.textAlign = 'left';
  context.letterSpacing = '0px';
  context.fillStyle = ink;
  context.font = `650 26px ${monoStack}`;
  context.fillText('Sseaan', margin, brandY);
  const brandWidth = context.measureText('Sseaan').width;
  context.fillStyle = accent;
  context.beginPath();
  context.arc(margin + brandWidth + 8, brandY + 10, 4.5, 0, Math.PI * 2);
  context.fill();

  context.textAlign = 'right';
  context.fillStyle = faint;
  context.font = `21px ${monoStack}`;
  context.letterSpacing = '1px';
  context.fillText(data.date || '', width - margin, brandY + 1);
  context.letterSpacing = '0px';
  context.textAlign = 'left';

  context.strokeStyle = border;
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(margin, ruleY);
  context.lineTo(width - margin, ruleY);
  context.stroke();

  // ---------- 眉标 ----------
  drawAsterisk(context, margin + 9, eyebrowY, 9, accent, 2);
  context.fillStyle = faint;
  context.font = `19px ${monoStack}`;
  context.letterSpacing = '3px';
  context.fillText('ARTICLE', margin + 34, eyebrowY + 1);
  context.letterSpacing = '0px';

  // ---------- 标题与摘要 ----------
  context.textBaseline = 'top';
  context.fillStyle = ink;
  context.font = titleFont;
  titleLines.forEach((line, index) => {
    context.fillText(line, margin, titleTop + index * titleLineHeight);
  });

  context.fillStyle = muted;
  context.font = summaryFont;
  summaryLines.forEach((line, index) => {
    context.fillText(line, margin, summaryTop + index * summaryLineHeight);
  });

  // ---------- 首图 ----------
  if (media) {
    const image = media;
    const scale = Math.max(innerWidth / image.naturalWidth, mediaHeight / image.naturalHeight);
    const sourceWidth = innerWidth / scale;
    const sourceHeight = mediaHeight / scale;
    const sourceX = (image.naturalWidth - sourceWidth) / 2;
    const sourceY = (image.naturalHeight - sourceHeight) / 2;
    context.drawImage(
      image,
      sourceX,
      sourceY,
      sourceWidth,
      sourceHeight,
      margin,
      mediaTop,
      innerWidth,
      mediaHeight,
    );
    context.strokeStyle = borderStrong;
    context.lineWidth = 2;
    context.strokeRect(margin, mediaTop, innerWidth, mediaHeight);
  } else {
    context.save();
    context.setLineDash([7, 7]);
    context.strokeStyle = borderStrong;
    context.lineWidth = 2;
    context.strokeRect(margin, mediaTop, innerWidth, 104);
    context.restore();
    context.fillStyle = faint;
    context.font = `20px ${monoStack}`;
    context.textAlign = 'center';
    context.fillText('SSEAAN / NOTES', width / 2, mediaTop + 56);
    context.textAlign = 'left';
  }

  // ---------- 页脚 ----------
  context.save();
  context.setLineDash([7, 7]);
  context.strokeStyle = borderStrong;
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(margin, footerLineY);
  context.lineTo(width - margin, footerLineY);
  context.stroke();
  context.restore();

  context.fillStyle = ink;
  context.font = `600 20px ${monoStack}`;
  context.letterSpacing = '2px';
  context.fillText('READ ONLINE', margin, footerLineY + 30);

  context.fillStyle = faint;
  context.font = `18px ${monoStack}`;
  context.letterSpacing = '0px';
  const host = new URL(data.url || location.href).host;
  context.fillText(host, margin, footerLineY + 62);

  context.textAlign = 'right';
  context.fillStyle = accent;
  context.font = `600 18px ${monoStack}`;
  context.letterSpacing = '2px';
  context.fillText(host.replace(/^www\./, '').toUpperCase(), width - margin, footerLineY + 30);
  context.letterSpacing = '0px';
  context.textAlign = 'left';

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Unable to create image'));
        return;
      }
      resolve(blob);
    }, 'image/png');
  });
};
