import { useEffect, useRef } from 'react';
import { useAgent } from '@/hooks/use-agent';
import { Header } from '@/components/layout/header';
import { EmptyState } from '@/components/empty-state';
import { ChatMessage } from '@/components/chat-message';
import { ChatInput } from '@/components/chat-input';
import { ChatSidebar } from '@/components/chat-sidebar';
import { AlertCircle } from 'lucide-react';
import { SidebarInset } from '@/components/ui/sidebar';

export function ChatPage() {
  const agent = useAgent();
  const {
    messages,
    isTyping,
    health,
    error,
    sendMessage,
    newConversation
  } = agent;

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when messages change or typing
  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isTyping]);

  const hasMessages = messages.length > 0;
  const isInputDisabled = (health && !health.llm_configured) || false;

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-background selection:bg-primary/20 selection:text-primary">
      {health?.persistence !== 'none' && <ChatSidebar agent={agent} />}
      
      <SidebarInset className="flex flex-col h-full overflow-hidden relative bg-background">
        <Header 
          health={health} 
          error={error} 
          onNew={newConversation}
          hasSidebar={health?.persistence !== 'none'}
        />

        {/* Main Chat Area */}
        <main 
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto scrollbar-thin flex flex-col"
        >
          {!hasMessages ? (
            <EmptyState onSuggestionClick={sendMessage} />
          ) : (
            <div className="flex-1 flex flex-col pb-4 pt-6">
              {messages.map((message) => (
                <ChatMessage key={message.id} message={message} />
              ))}
              
              {/* Clean Loading Indicator */}
              {isTyping && messages[messages.length - 1]?.role === 'user' && (
                <div className="w-full py-6">
                  <div className="container max-w-3xl mx-auto px-4 flex gap-4">
                    <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <div className="flex gap-0.5">
                        <div className="w-1 h-1 bg-primary rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                        <div className="w-1 h-1 bg-primary rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                        <div className="w-1 h-1 bg-primary rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                      </div>
                    </div>
                    <div className="flex items-center text-muted-foreground text-sm font-medium">
                      ArchiTech réfléchit...
                    </div>
                  </div>
                </div>
              )}
              
              {/* Global Error Banner (if disconnected during chat) */}
              {error && hasMessages && (
                <div className="w-full py-4 mt-4">
                  <div className="container max-w-3xl mx-auto px-4 flex gap-3 items-center text-destructive bg-destructive/5 p-4 rounded-xl border border-destructive/10">
                    <AlertCircle className="w-5 h-5 flex-shrink-0" />
                    <p className="text-sm font-medium">{error}</p>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} className="h-6" />
            </div>
          )}
        </main>

        {/* Footer / Input Area */}
        <footer className="bg-background/90 backdrop-blur-md pt-2 pb-4">
          <ChatInput 
            onSend={sendMessage} 
            disabled={isInputDisabled} 
            isLoading={isTyping} 
            placeholder={isInputDisabled ? "Système hors ligne - Configuration requise" : "Posez une question sur votre architecture..."}
          />
        </footer>
      </SidebarInset>
    </div>
  );
}
