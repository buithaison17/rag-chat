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
  // Chuyển \[...\] và \(...\) sang $$...$$ và $...$ để remark-math luôn render chuẩn
  return text
    .replace(/\\\[([\s\S]*?)\\\]/g, (_, inner) => `$$${inner}$$`)
    .replace(/\\\((.*?)\\\)/g, (_, inner) => `$${inner}$`);
}

export function MarkdownContent({ content, streaming = false }: MarkdownContentProps) {
  const normalized = normalizeMathDelimiters(content);

  return (
    <div className="prose prose-sm dark:prose-invert max-w-none prose-p:leading-relaxed prose-pre:bg-slate-900 prose-pre:text-slate-100 prose-code:font-mono prose-code:text-xs [&_.katex]:text-[0.98em] [&_.katex-display]:overflow-x-auto [&_.katex-display]:py-1">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[[rehypeKatex, { strict: false, throwOnError: false }]]}
      >
        {normalized}
      </ReactMarkdown>
      {streaming && (
        <span
          className="inline-block h-4 w-1.5 align-middle bg-brand animate-pulse ml-0.5"
          aria-hidden="true"
        />
      )}
    </div>
  );
}
