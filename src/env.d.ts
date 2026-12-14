/// <reference types="astro/client" />

/**
 * Sanitizer API 还没有进入 TypeScript 的 lib.dom（5.9 只带了 setHTMLUnsafe），
 * 这里手写最小声明，避免为几个类型去合并别的类型包。
 * 用 `'setHTML' in Element.prototype` 做特性检测，缺失时回退 DOMPurify。
 */
declare global {
  interface SetHTMLSanitizerConfig {
    elements?: string[];
    attributes?: string[];
    replaceWithChildrenElements?: string[];
    removeElements?: string[];
    removeAttributes?: string[];
  }

  interface SetHTMLOptions {
    sanitizer?: SetHTMLSanitizerConfig;
  }

  interface Element {
    /** 解析、按 Sanitizer 配置清洗并替换子树；不支持时不存在于原型上 */
    setHTML(input: string, options?: SetHTMLOptions): void;
  }
}

export {};
