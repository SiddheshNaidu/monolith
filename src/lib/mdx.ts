import { evaluate } from '@mdx-js/mdx';
import type { MDXComponents } from 'mdx/types';
import * as runtime from 'react/jsx-runtime';
import type { ComponentType } from 'react';
import rehypePrettyCode from 'rehype-pretty-code';
import remarkGfm from 'remark-gfm';

export interface CompiledMdxResult {
  readonly Content: ComponentType<{ components?: MDXComponents }>;
}

const prettyCodeOptions = {
  theme: 'vesper',
  keepBackground: false,
  defaultLang: 'plaintext',
};

/**
 * Compiles raw MDX strictly at build/server time with static Shiki highlighting.
 * Never executes arbitrary runtime scripts on the client; zero client JS highlighter cost.
 */
export async function compileMdxBody(source: string): Promise<CompiledMdxResult> {
  const evaluated = await evaluate(source, {
    ...runtime,
    remarkPlugins: [remarkGfm],
    rehypePlugins: [[rehypePrettyCode, prettyCodeOptions]],
    development: false,
  });

  return {
    Content: evaluated.default,
  };
}
