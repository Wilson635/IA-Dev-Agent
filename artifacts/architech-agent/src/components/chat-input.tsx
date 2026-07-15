import { useState, useRef, useEffect, KeyboardEvent } from 'react';
import { Send, Loader2, ArrowUp } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ChatInputProps {
  onSend: (message: string) => void;
  disabled?: boolean;
  isLoading?: boolean;
  placeholder?: string;
}

export function ChatInput({ onSend, disabled, isLoading, placeholder = "Message ArchiTech..." }: ChatInputProps) {
  const [value, setValue] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-resize textarea
  useEffect(() => {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = 'auto';
      textarea.style.height = `${Math.min(textarea.scrollHeight, 200)}px`;
    }
  }, [value]);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (value.trim() && !disabled && !isLoading) {
        onSend(value.trim());
        setValue('');
      }
    }
  };

  const handleSubmit = () => {
    if (value.trim() && !disabled && !isLoading) {
      onSend(value.trim());
      setValue('');
    }
  };

  return (
    <div className="relative w-full max-w-3xl mx-auto px-4 pb-2">
      <div className="relative flex items-end gap-2 bg-card border border-border shadow-sm focus-within:ring-1 focus-within:ring-primary/20 focus-within:border-primary/30 rounded-2xl transition-all duration-200 p-2">
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          placeholder={placeholder}
          className="flex-1 max-h-[200px] min-h-[24px] w-full resize-none bg-transparent py-2.5 px-3 text-[15px] leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none disabled:opacity-50 scrollbar-thin"
          rows={1}
        />
        
        <div className="flex-shrink-0 flex items-center justify-center pb-1 pr-1">
          <button
            onClick={handleSubmit}
            disabled={!value.trim() || disabled || isLoading}
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-xl transition-all duration-200",
              !value.trim() || disabled || isLoading
                ? "bg-secondary text-muted-foreground cursor-not-allowed"
                : "bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm hover:scale-105"
            )}
            title="Envoyer"
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ArrowUp className="w-4 h-4" strokeWidth={2.5} />
            )}
          </button>
        </div>
      </div>
      <div className="mt-2.5 text-center text-xs text-muted-foreground/60">
        L'IA peut faire des erreurs. Vérifiez toujours l'architecture proposée.
      </div>
    </div>
  );
}
