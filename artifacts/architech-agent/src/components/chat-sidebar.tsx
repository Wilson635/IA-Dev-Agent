import { useState, useRef, useEffect } from 'react';
import { Plus, MessageSquare, Trash2, Pencil } from 'lucide-react';
import { 
  Sidebar, 
  SidebarHeader, 
  SidebarContent, 
  SidebarGroup, 
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  useSidebar
} from '@/components/ui/sidebar';
import { Button } from '@/components/ui/button';
import type { ConversationInfo, useAgent } from '@/hooks/use-agent';

export function ChatSidebar({ agent }: { agent: ReturnType<typeof useAgent> }) {
  const { conversations, conversationId, switchConversation, newConversation, deleteConversation, renameConversation } = agent;
  const { isMobile, setOpenMobile } = useSidebar();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editingId) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editingId]);

  const handleSelect = (id: string) => {
    switchConversation(id);
    if (isMobile) {
      setOpenMobile(false);
    }
  };

  const handleNew = () => {
    newConversation();
    if (isMobile) {
      setOpenMobile(false);
    }
  };

  const startEditing = (conv: ConversationInfo) => {
    setEditingId(conv.id);
    setDraftTitle(conv.title || '');
  };

  const commitEdit = () => {
    if (editingId) {
      const title = draftTitle.trim();
      if (title) {
        renameConversation(editingId, title);
      }
    }
    setEditingId(null);
  };

  return (
    <Sidebar variant="inset" className="border-r border-border bg-sidebar">
      <SidebarHeader className="p-3">
        <Button 
          onClick={handleNew} 
          className="w-full justify-start gap-2 bg-primary/10 text-primary hover:bg-primary/20 hover:text-primary shadow-none border-0 h-10 px-3 rounded-lg"
          variant="outline"
        >
          <Plus className="w-4 h-4" />
          <span className="font-medium text-sm">Nouvelle conversation</span>
        </Button>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            {conversations.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-muted-foreground">
                Aucune conversation.
              </div>
            ) : (
              <SidebarMenu>
                {conversations.map((conv: ConversationInfo) => (
                  <SidebarMenuItem key={conv.id} className="group/item relative">
                    {editingId === conv.id ? (
                      <div className="flex items-center w-full h-9 pl-2.5 pr-2 gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                        <input
                          ref={inputRef}
                          value={draftTitle}
                          onChange={(e) => setDraftTitle(e.target.value)}
                          onBlur={commitEdit}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              commitEdit();
                            } else if (e.key === 'Escape') {
                              e.preventDefault();
                              setEditingId(null);
                            }
                          }}
                          className="flex-1 min-w-0 bg-transparent text-sm outline-none border-b border-primary/50 focus:border-primary"
                          maxLength={80}
                          aria-label="Renommer la conversation"
                        />
                      </div>
                    ) : (
                      <>
                        <SidebarMenuButton
                          isActive={conv.id === conversationId}
                          onClick={() => handleSelect(conv.id)}
                          onDoubleClick={() => startEditing(conv)}
                          className="flex items-center w-full justify-start h-9 pl-2.5 pr-16 rounded-md text-sm"
                        >
                          <MessageSquare className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                          <span className="truncate">
                            {conv.title || "Nouvelle conversation"}
                          </span>
                        </SidebarMenuButton>
                        <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-0.5 opacity-0 group-hover/item:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              startEditing(conv);
                            }}
                            className="p-1.5 hover:bg-muted rounded-md shrink-0"
                            aria-label="Renommer"
                          >
                            <Pencil className="w-3.5 h-3.5 text-muted-foreground hover:text-foreground transition-colors" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteConversation(conv.id);
                            }}
                            className="p-1.5 hover:bg-muted rounded-md shrink-0"
                            aria-label="Supprimer"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-muted-foreground hover:text-destructive transition-colors" />
                          </button>
                        </div>
                      </>
                    )}
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            )}
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
