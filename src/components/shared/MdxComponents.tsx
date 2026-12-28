import type { MDXComponents } from 'mdx/types';
import Link from 'next/link';
import type { ComponentPropsWithoutRef } from 'react';

function MdxAnchor({ href = '', children, ...props }: ComponentPropsWithoutRef<'a'>) {
  const isExternal = href.startsWith('http://') || href.startsWith('https://');
  if (isExternal) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        data-cursor="OPEN"
        className="underline underline-offset-4 decoration-crimson/70 text-ink transition-colors hover:text-crimson-text hover:decoration-crimson"
        {...props}
      >
        {children}
      </a>
    );
  }
  return (
    <Link
      href={href}
      data-cursor="OPEN"
      className="underline underline-offset-4 decoration-crimson/70 text-ink transition-colors hover:text-crimson-text hover:decoration-crimson"
    >
      {children}
    </Link>
  );
}

/**
 * Direction D MDX editorial styles: IBM Plex Mono headings + Switzer 400 body prose.
 */
export const mdxComponents: MDXComponents = {
  h2: ({ children, ...props }) => (
    <h2
      className="mt-12 border-t border-hairline pt-6 font-mono text-lg font-medium uppercase tracking-[-0.02em] text-ink sm:text-xl"
      {...props}
    >
      {children}
    </h2>
  ),
  h3: ({ children, ...props }) => (
    <h3
      className="mt-8 font-mono text-sm font-medium uppercase tracking-[0.04em] text-ink"
      {...props}
    >
      {children}
    </h3>
  ),
  p: ({ children, ...props }) => (
    <p
      className="mt-4 max-w-[62ch] font-sans text-base leading-[1.68] text-muted sm:text-[1.0625rem]"
      {...props}
    >
      {children}
    </p>
  ),
  ul: ({ children, ...props }) => (
    <ul
      className="mt-4 max-w-[62ch] space-y-2.5 pl-5 font-sans text-base leading-[1.62] text-muted list-disc marker:text-crimson"
      {...props}
    >
      {children}
    </ul>
  ),
  ol: ({ children, ...props }) => (
    <ol
      className="mt-4 max-w-[62ch] space-y-2.5 pl-5 font-sans text-base leading-[1.62] text-muted list-decimal marker:font-mono marker:text-xs marker:text-crimson"
      {...props}
    >
      {children}
    </ol>
  ),
  li: ({ children, ...props }) => (
    <li className="pl-1" {...props}>
      {children}
    </li>
  ),
  strong: ({ children, ...props }) => (
    <strong className="font-medium text-ink" {...props}>
      {children}
    </strong>
  ),
  blockquote: ({ children, ...props }) => (
    <blockquote
      className="my-6 max-w-[62ch] border-l-2 border-crimson bg-surface px-5 py-3 text-sm text-ink"
      {...props}
    >
      {children}
    </blockquote>
  ),
  code: ({ children, className, ...props }) => {
    // Shiki code blocks carry `data-language` or className from rehype-pretty-code
    const isBlock = Boolean(className?.includes('language-'));
    if (isBlock) {
      return (
        <code className={className} {...props}>
          {children}
        </code>
      );
    }
    return (
      <code
        className="border border-hairline bg-surface px-1.5 py-0.5 font-mono text-[0.875em] text-ink"
        {...props}
      >
        {children}
      </code>
    );
  },
  hr: () => <hr className="my-10 border-t border-hairline" />,
  a: MdxAnchor,
};
