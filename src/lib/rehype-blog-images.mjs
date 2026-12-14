import dimensions from '../data/blog-images.json' with { type: 'json' };

// 在 rehype-raw 之后统一处理 Markdown 图片和手写的画廊。构建不访问 CDN。
export function rehypeBlogImages() {
  const visit = (node) => {
    if (node.type === 'element' && node.tagName === 'img') {
      const props = node.properties;
      if (typeof props.src !== 'string' || !props.src.startsWith('https://')) return;
      const size = dimensions[props.src];
      if (size && props.width == null && props.height == null) {
        [props.width, props.height] = size;
      }
      props.loading ??= props.fetchPriority === 'high' ? 'eager' : 'lazy';
      props.decoding ??= 'async';
    }
    node.children?.forEach(visit);
  };
  return visit;
}
