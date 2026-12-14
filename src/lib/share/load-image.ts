export const loadFirstArticleImage = async (
  signal: AbortSignal,
): Promise<HTMLImageElement | null> => {
  const source = document.querySelector<HTMLImageElement>('.article__body img');
  const src = source?.currentSrc || source?.src;
  if (!src) return null;

  const url = new URL(src, location.href);
  const image = new Image();
  let objectUrl: string | undefined;

  try {
    if (url.origin !== location.origin) {
      // CDN 必须返回 Access-Control-Allow-Origin；否则 Canvas 会被污染。
      const response = await fetch(url.href, {
        mode: 'cors',
        credentials: 'omit',
        signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
      });
      if (!response.ok) return null;

      const blob = await response.blob();
      objectUrl = URL.createObjectURL(blob);
      image.src = objectUrl;
    } else {
      image.src = url.href;
    }

    await image.decode();
    return image;
  } catch {
    return null;
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
};
