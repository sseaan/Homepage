import { expect, it } from 'vitest';
import { wrapText } from '../src/lib/share/text-layout';

it('分享卡片按字符换行，最后一行的省略号计入宽度', () => {
  const context = {
    measureText: (text: string) => ({ width: Array.from(text).length }) as TextMetrics,
  };
  expect(wrapText(context, '一二三四五六七八九', 4, 2)).toEqual(['一二三四', '五六七…']);
  expect(wrapText(context, '🌟 测试', 4, 2)).toEqual(['🌟 测试']);
  expect(wrapText(context, '', 4, 2)).toEqual([]);
});
