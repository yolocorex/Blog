import type { Root } from 'hast';

export interface RehypeSemanticBlockquotesOptions {
  figure?: string;
  blockquote?: string;
  figcaption?: string;
  syntax?: string;
}

declare function rehypeSemanticBlockquotes(
  opts?: RehypeSemanticBlockquotesOptions
): (tree: Root) => void;

export default rehypeSemanticBlockquotes;
