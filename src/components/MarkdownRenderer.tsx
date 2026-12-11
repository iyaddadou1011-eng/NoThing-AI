import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import hljs from 'highlight.js';
import { Check, Copy } from 'lucide-react';
import { sanitizeHttpUrl } from '../shared/logic';

interface CodeBlockProps {
  language: string;
  code: string;
  copyLabel: string;
  copiedLabel: string;
}

const CodeBlock: React.FC<CodeBlockProps> = ({ language, code, copyLabel, copiedLabel }) => {
  const [copied, setCopied] = useState(false);
  const codeRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = codeRef.current;
    if (!el) return;
    el.textContent = code;
    el.removeAttribute('data-highlighted');
    try {
      if (language && hljs.getLanguage(language)) {
        el.className = `hljs language-${language} block p-4 text-xs sm:text-sm overflow-x-auto leading-relaxed`;
      } else {
        el.className = 'hljs block p-4 text-xs sm:text-sm overflow-x-auto leading-relaxed';
      }
      hljs.highlightElement(el);
    } catch {
      // Fallback to plain monospace text
    }
  }, [code, language]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="my-3 rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950">
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-100/70 dark:bg-zinc-900/70 text-xs text-zinc-500 dark:text-zinc-400">
        <span className="font-mono uppercase tracking-wider">{language || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 transition-colors cursor-pointer"
          aria-label={copyLabel}
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? copiedLabel : copyLabel}</span>
        </button>
      </div>
      <pre className="m-0 bg-transparent" dir="ltr">
        <code ref={codeRef}>{code}</code>
      </pre>
    </div>
  );
};

interface MarkdownRendererProps {
  content: string;
  copyLabel: string;
  copiedLabel: string;
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  content,
  copyLabel,
  copiedLabel,
}) => {
  return (
    <div className="prose-nothing text-[15px] text-zinc-800 dark:text-zinc-100">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a({ href, children }) {
            const safe = href ? sanitizeHttpUrl(href) : null;
            if (!safe) return <span>{children}</span>;
            return (
              <a
                href={safe}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#5D3FD3] dark:text-violet-400 underline underline-offset-2 hover:opacity-80"
              >
                {children}
              </a>
            );
          },
          code({ className, children }) {
            const match = /language-([\w-]+)/.exec(className || '');
            const text = String(children).replace(/\n$/, '');
            const isBlock = Boolean(match) || text.includes('\n');
            if (!isBlock) {
              return (
                <code className="px-1.5 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800/90 text-zinc-900 dark:text-zinc-100 font-mono text-[13px]">
                  {children}
                </code>
              );
            }
            return (
              <CodeBlock
                language={match ? match[1] : ''}
                code={text}
                copyLabel={copyLabel}
                copiedLabel={copiedLabel}
              />
            );
          },
          pre({ children }) {
            return <>{children}</>;
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};
