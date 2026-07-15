import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { cn } from '@/lib/utils';
import { User, Sparkles, Copy, Check } from 'lucide-react';
import type { Message } from '@/hooks/use-agent';

interface ChatMessageProps {
  message: Message;
}

function CodeBlock({ className, children }: { className?: string; children?: React.ReactNode }) {
  const [copied, setCopied] = useState(false);
  const language = /language-(\w+)/.exec(className || '')?.[1];
  const code = String(children ?? '').replace(/\n$/, '');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (err) {
      console.error('Failed to copy code', err);
    }
  };

  return (
    <div className="relative group/code my-3 rounded-lg border border-border bg-muted/50 overflow-hidden not-prose">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/70 bg-muted/70">
        <span className="text-[11px] font-mono text-muted-foreground">
          {language || 'texte'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors"
          aria-label="Copier le code"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-500" />
              Copié
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              Copier
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 text-sm leading-relaxed">
        <code className={className}>{code}</code>
      </pre>
    </div>
  );
}

export function ChatMessage({ message }: ChatMessageProps) {
  const isUser = message.role === 'user';

  return (
    <div className="flex w-full py-5 group">
      <div className="container max-w-3xl mx-auto flex gap-4 px-4">
        {/* Avatar */}
        <div className="flex-shrink-0 mt-0.5">
          {isUser ? (
            <div className="w-7 h-7 rounded-full bg-secondary flex items-center justify-center border border-border shadow-sm">
              <User className="w-3.5 h-3.5 text-secondary-foreground" />
            </div>
          ) : (
            <div className="w-7 h-7 rounded-full bg-primary flex items-center justify-center shadow-sm">
              <Sparkles className="w-3.5 h-3.5 text-primary-foreground" />
            </div>
          )}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-baseline gap-2">
            <span className="text-sm font-semibold text-foreground">
              {isUser ? 'Vous' : 'ArchiTech'}
            </span>
            <span className="text-xs text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity">
              {new Date(message.created_at).toLocaleTimeString('fr-FR', { 
                hour: '2-digit', 
                minute: '2-digit'
              })}
            </span>
          </div>
          
          <div className={cn(
            "text-[15px] leading-relaxed break-words",
            isUser ? "text-foreground" : "text-foreground prose prose-neutral dark:prose-invert prose-p:leading-relaxed max-w-none"
          )}>
            {isUser ? (
              <p className="whitespace-pre-wrap">{message.content}</p>
            ) : (
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  code(props) {
                    const { className, children, ...rest } = props as {
                      className?: string;
                      children?: React.ReactNode;
                      inline?: boolean;
                    };
                    const isInline = !className;
                    if (isInline) {
                      return (
                        <code className="px-1.5 py-0.5 rounded bg-muted text-[0.85em] font-mono" {...rest}>
                          {children}
                        </code>
                      );
                    }
                    return <CodeBlock className={className}>{children}</CodeBlock>;
                  },
                  pre({ children }) {
                    // CodeBlock already renders its own <pre>; avoid double-wrapping.
                    return <>{children}</>;
                  },
                }}
              >
                {message.content}
              </ReactMarkdown>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
