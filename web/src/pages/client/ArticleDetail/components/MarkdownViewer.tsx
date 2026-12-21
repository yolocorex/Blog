/*
 * @Description: 高性能 Markdown 正文渲染器（按需条件加载 KaTeX、无 blur 滤镜原生懒加载、startTransition 非阻塞 TOC 采集，兼容 Safari/Chrome/Firefox/Edge）
 */

import { memo, startTransition, useEffect, useMemo, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import { remarkMark } from 'remark-mark-highlight';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import rehypeCallouts from 'rehype-callouts';
import 'rehype-callouts/theme/obsidian';
import rehypeSemanticBlockquotes from 'rehype-semantic-blockquotes';
import { PhotoProvider, PhotoView } from 'react-photo-view';
import 'react-photo-view/dist/react-photo-view.css';
import 'highlight.js/styles/atom-one-dark.css';
import { visit } from 'unist-util-visit';
import type { Root, Element } from 'hast';
import type { PluggableList } from 'unified';
import CodeBlock from './CodeBlock';
import type { TocItem } from '../types';

interface CodeRendererProps {
  node?: Element & { value?: string };
  inline?: boolean;
  className?: string;
  children?: React.ReactNode;
}

interface ImgProps {
  src?: string;
  alt?: string;
}

const markdownSanitizeSchema = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames || []), 'mark'],
  attributes: {
    ...defaultSchema.attributes,
    code: [...(defaultSchema.attributes?.code || []), ['className']],
    span: [...(defaultSchema.attributes?.span || []), ['className']],
    div: [...(defaultSchema.attributes?.div || []), ['className']]
  }
};

const BASE_REMARK_PLUGINS: PluggableList = [[remarkGfm, { singleTilde: false }], remarkMark];
const MATH_REMARK_PLUGINS: PluggableList = [
  [remarkGfm, { singleTilde: false }],
  remarkMath,
  remarkMark
];

function rehypeCustomSlug() {
  return (tree: Root) => {
    let counter = 0;
    visit(tree, 'element', (node: Element) => {
      if (/^h[1-6]$/.test(node.tagName)) {
        counter += 1;
        node.properties = node.properties || {};
        node.properties.id = `toc-${counter}`;
      }
    });
  };
}

function buildTocTree(flatToc: TocItem[]): TocItem[] {
  const root: TocItem[] = [];
  const stack: TocItem[] = [];

  for (const raw of flatToc) {
    const item: TocItem = { ...raw, children: [] };
    while (stack.length > 0) {
      const top = stack[stack.length - 1];
      if (!top || top.depth < item.depth) break;
      stack.pop();
    }

    const parent = stack[stack.length - 1];
    if (!parent) {
      root.push(item);
    } else {
      parent.children.push(item);
    }
    stack.push(item);
  }

  return root;
}

/** 原生懒加载 + 异步解码大图预览组件（移除 Safari 杀手 filter: blur 与每图独立 Observer） */
const MarkdownImage = memo(function MarkdownImage({ alt, src }: ImgProps) {
  return (
    <PhotoView src={src || ''}>
      <span className="image-container">
        <img
          alt={alt || ''}
          src={src}
          className="image"
          loading="lazy"
          decoding="async"
          style={{ filter: 'none' }}
        />
      </span>
    </PhotoView>
  );
});

const MARKDOWN_COMPONENTS = {
  img: ({ alt, src }: ImgProps) => <MarkdownImage alt={alt} src={src} />,
  a: ({ href, children }: { href?: string; children?: React.ReactNode }) => {
    if (children === 'douyin-video' && href) {
      const videoId = href.split('/').pop();
      return (
        <div className="video-container">
          <iframe
            src={`https://open.douyin.com/player/video?vid=${videoId}&autoplay=0`}
            referrerPolicy="unsafe-url"
            allowFullScreen
            className="douyin"
            title="douyin-video"
          />
        </div>
      );
    }
    return (
      <a href={href} target="_blank" rel="noreferrer">
        {children}
      </a>
    );
  },
  code: ({ node, inline, className = '', children, ...props }: CodeRendererProps) => {
    const match = /language-(\w+)/.exec(className || '');
    if (inline || !match) {
      return (
        <code className={className} {...props}>
          {children}
        </code>
      );
    }

    const language = (match[1] ?? '').toLowerCase();
    const codeString = node?.value ?? String(children);
    return <CodeBlock language={language} value={codeString} />;
  }
};

interface MarkdownViewerProps {
  content: string;
  onTocChange: (tocTree: TocItem[]) => void;
}

const MarkdownViewer = ({ content, onTocChange }: MarkdownViewerProps) => {
  const flatTocRef = useRef<TocItem[]>([]);
  const hasMath = useMemo(() => content.includes('$'), [content]);

  const remarkPlugins = hasMath ? MATH_REMARK_PLUGINS : BASE_REMARK_PLUGINS;

  const rehypePlugins = useMemo<PluggableList>(() => {
    const collectTocPlugin = () => {
      return (tree: Root) => {
        flatTocRef.current = [];
        let counter = 0;

        visit(tree, 'element', (node: Element) => {
          if (/^h[1-6]$/.test(node.tagName)) {
            counter += 1;
            const depth = Number(node.tagName.slice(1));
            const textParts: string[] = [];
            visit(node, 'text', (textNode: { value: string }) => {
              textParts.push(textNode.value);
            });
            const id = (node.properties?.id as string) || `toc-${counter}`;
            flatTocRef.current.push({
              key: id,
              href: `#${id}`,
              title: textParts.join('').trim() || `节 ${counter}`,
              depth,
              children: []
            });
          }
        });
      };
    };

    const base: PluggableList = [
      rehypeRaw,
      [rehypeSanitize, markdownSanitizeSchema],
      rehypeCustomSlug,
      ...(hasMath ? [rehypeKatex] : []),
      rehypeCallouts,
      rehypeSemanticBlockquotes,
      collectTocPlugin
    ];
    return base;
  }, [hasMath]);

  useEffect(() => {
    const nextTree = buildTocTree(flatTocRef.current);
    startTransition(() => {
      onTocChange(nextTree);
    });
  }, [content, onTocChange]);

  return (
    <article className="article-content">
      <PhotoProvider>
        <div className="content markdown-body">
          <ReactMarkdown
            components={MARKDOWN_COMPONENTS}
            remarkPlugins={remarkPlugins}
            rehypePlugins={rehypePlugins}
          >
            {content}
          </ReactMarkdown>
        </div>
      </PhotoProvider>
    </article>
  );
};

export default memo(MarkdownViewer);
