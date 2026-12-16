import { describe, expect, it } from 'vitest';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkDirective from 'remark-directive';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import rehypeRaw from 'rehype-raw';
import { remarkMarkdownExtras } from '../src/lib/remark-markdown-extras.mjs';

type MdNode = {
  type: string;
  value?: string;
  name?: string;
  children?: MdNode[];
  data?: {
    hName?: string;
    hProperties?: Record<string, unknown>;
  };
};

const parse = async (markdown: string): Promise<MdNode> => {
  const processor = unified().use(remarkParse).use(remarkDirective).use(remarkMarkdownExtras);
  return (await processor.run(processor.parse(markdown), markdown)) as MdNode;
};

let processorPromise: ReturnType<typeof createMarkdownProcessor> | undefined;
const render = async (markdown: string) => {
  processorPromise ??= createMarkdownProcessor({
    syntaxHighlight: false,
    smartypants: false,
    remarkPlugins: [remarkDirective, remarkMarkdownExtras],
    rehypePlugins: [rehypeRaw],
  });
  const processor = await processorPromise;
  return (await processor.render(markdown)).code;
};

describe('remarkMarkdownExtras', () => {
  it('turns callouts into div.callout with a title', async () => {
    const tree = await parse(':::tip[提示]\n正文\n:::\n');
    const node = tree.children![0];
    expect(node.data?.hName).toBe('div');
    expect(node.data?.hProperties?.className).toEqual(['callout', 'tip']);
    expect(node.children![0].data?.hName).toBe('p');
    expect(node.children![0].data?.hProperties?.className).toEqual(['callout-title']);
    expect(node.children![0].children![0].value).toBe('提示');
  });

  it('supports custom and hidden callout icons', async () => {
    const tree = await parse(':::warning[注意]{icon=✨}\n正文\n:::\n');
    expect(tree.children![0].children![0].data?.hProperties?.['data-icon']).toBe('✨');
  });

  it('turns details into details/summary and respects open', async () => {
    const tree = await parse(':::details[展开]{open}\n内容\n:::\n');
    const node = tree.children![0];
    expect(node.data?.hName).toBe('details');
    expect(node.data?.hProperties?.open).toBe(true);
    expect(node.children![0].data?.hName).toBe('summary');
    expect(node.children![0].children![0].value).toBe('展开');
  });

  it('marks block and inline spoilers for progressive enhancement', async () => {
    const tree = await parse(':::spoiler\n隐藏\n:::\n\n行内 :spoiler[剧透]\n');
    const block = tree.children![0];
    const inline = tree.children![1].children?.find((child) => child.type === 'textDirective');
    expect(block.data?.hProperties?.className).toContain('spoiler--block');
    expect(block.data?.hProperties?.['data-spoiler']).toBe('');
    expect(inline?.data?.hName).toBe('span');
    expect(inline?.data?.hProperties?.className).toContain('spoiler');
  });

  it('wraps ==text== in mark but leaves a==b alone', async () => {
    const tree = await parse('这是 ==重点== 和 a==b。\n');
    const paragraph = tree.children![0];
    const marks = paragraph.children!.filter((child) => child.data?.hName === 'mark');
    expect(marks).toHaveLength(1);
    expect(marks[0].children![0].value).toBe('重点');
    expect(paragraph.children!.map((child) => child.value).join('')).toContain('a==b');
  });

  it('keeps colon scores and bold scores in rendered HTML', async () => {
    const html = await render('从第一场险胜的 3.5:2.5，到决赛 **7:2**，以及 4:0。');
    const doc = new DOMParser().parseFromString(html, 'text/html');
    expect(doc.body.textContent).toContain('3.5:2.5');
    expect(doc.body.textContent).toContain('4:0');
    expect(doc.querySelector('strong')?.textContent).toBe('7:2');
    expect(html).not.toContain('<div></div>');
  });

  it('restores unknown inline directives verbatim and keeps spoiler support', async () => {
    const original =
      '前缀 :Foo[标签<i>A:B</i>]{Title="Q:uote" #Id .Cls}、:Spoiler[大小写]、:Unknown[==原样==] 和 :v1.2 后缀';
    const html = await render(`${original}\n\n行内 :spoiler[比分 3.5:2.5]`);
    const doc = new DOMParser().parseFromString(html, 'text/html');
    expect(doc.body.textContent).toContain(original);
    expect(doc.querySelector('.spoiler')?.textContent).toBe('比分 3.5:2.5');
    expect(doc.querySelector('mark')).toBeNull();
  });

  it('wraps bold and mixed inline content in highlight marks', async () => {
    const html = await render('里面的 VS Code 打开着一个叫 ==**LLMRolePlay**== 的项目。');
    expect(html).toContain('<mark><strong>LLMRolePlay</strong></mark>');
    expect(html).not.toContain('==');

    const mixed = await render('然后 ==**粗体**与 *斜体*== 结束。');
    expect(mixed).toContain('<mark><strong>粗体</strong>与 <em>斜体</em></mark>');
    expect(mixed).not.toContain('==');
  });

  it('does not highlight across lines or inside code', async () => {
    const html = await render(
      [
        '第一段 ==跨段',
        '',
        '第二段== 结束',
        '',
        '`==**行内代码**==`',
        '',
        '```md',
        '==**代码块**==',
        '```',
        '',
        '==a  ',
        'b==',
      ].join('\n'),
    );
    const doc = new DOMParser().parseFromString(html, 'text/html');
    expect(doc.querySelector('mark')).toBeNull();
    expect(doc.body.textContent).toContain('第一段 ==跨段');
    expect(doc.body.textContent).toContain('第二段== 结束');
    expect(doc.querySelector('code')?.textContent).toBe('==**行内代码**==');
    expect(html).toContain('==**代码块**==');
    expect(doc.body.textContent).toContain('==a');
    expect(doc.body.textContent).toContain('b==');
  });
});
