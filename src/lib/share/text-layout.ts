export const wrapText = (
  context: Pick<CanvasRenderingContext2D, 'measureText'>,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] => {
  const lines: string[] = [];
  let current = '';

  for (const character of Array.from(text.replace(/\s+/g, ' ').trim())) {
    const next = current + character;
    if (current && context.measureText(next).width > maxWidth) {
      lines.push(current.trimEnd());
      current = character.trimStart();
    } else {
      current = next;
    }
  }

  if (current) lines.push(current.trimEnd());

  if (lines.length > maxLines) {
    lines.length = maxLines;
    const last = Array.from(lines[maxLines - 1].replace(/[\s，。；、,.!?！？]+$/, ''));
    while (last.length && context.measureText(last.join('') + '…').width > maxWidth) last.pop();
    lines[maxLines - 1] = last.join('') + '…';
  }

  return lines;
};
