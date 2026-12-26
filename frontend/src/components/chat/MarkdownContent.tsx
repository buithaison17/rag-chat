import ReactMarkdown from 'react-markdown';
import rehypeKatex from 'rehype-katex';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import 'katex/dist/katex.min.css';

interface MarkdownContentProps {
  content: string;
  streaming?: boolean;
}

function normalizeMathDelimiters(text: string): string {
  return text
    .replace(/\\\[([\s\S]*?)\\\]/g, (_, inner) => `$$${inner}$$`)
    .replace(/\\\((.*?)\\\)/g, (_, inner) => `$${inner}$`);
}

export function MarkdownContent({ content, streaming = false }: MarkdownContentProps) {
  const normalized = normalizeMathDelimiters(content);

  return (
    <div
      className={[
        'prose prose-sm dark:prose-invert max-w-none',
        'prose-headings:font-display prose-headings:font-semibold prose-headings:tracking-tight prose-headings:text-ink',
        'prose-p:leading-7 prose-p:text-ink/95 prose-li:leading-7 prose-li:marker:text-brand',
        'prose-strong:text-ink prose-strong:font-semibold',
        'prose-blockquote:border-l-2 prose-blockquote:border-brand prose-blockquote:bg-brand-soft/40 prose-blockquote:py-1 prose-blockquote:px-3 prose-blockquote:rounded-r-lg prose-blockquote:not-italic',
        'prose-code:font-mono prose-code:text-[12px] prose-code:rounded-md prose-code:bg-surface-muted prose-code:px-1.5 prose-code:py-0.5 prose-code:before:content-none prose-code:after:content-none',
        'prose-pre:rounded-xl prose-pre:bg-[#0b1120] prose-pre:text-slate-100 prose-pre:border prose-pre:border-slate-800',
        'prose-table:border-collapse prose-th:border prose-th:border-line prose-th:bg-surface-muted prose-th:px-3 prose-th:py-2 prose-td:border prose-td:border-line prose-td:px-3 prose-td:py-2',
        '[&_.katex]:text-[0.98em] [&_.katex-display]:overflow-x-auto [&_.katex-display]:py-1.5',
      ].join(' ')}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[[rehypeKatex, { strict: false, throwOnError: false }]]}
      >
        {normalized}
      </ReactMarkdown>
      {streaming && (
        <span
          className="inline-block h-4 w-[3px] rounded-full align-middle bg-brand animate-pulse ml-0.5"
          aria-hidden="true"
        />
      )}
    </div>
  );
}
