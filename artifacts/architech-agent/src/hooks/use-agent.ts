import { useState, useEffect, useRef, useCallback } from 'react';
import { v4 as uuidv4 } from 'uuid';

export type Role = 'user' | 'assistant' | 'system';

export interface Message {
  id: string;
  role: Role;
  content: string;
  created_at: string;
}

export interface HealthStatus {
  status: string;
  llm_configured: boolean;
  persistence: string;
}

export interface ConversationInfo {
  id: string;
  title: string | null;
  created_at: string;
  updated_at: string;
}

export function useAgent() {
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversations, setConversations] = useState<ConversationInfo[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Tracks which conversation the in-flight stream belongs to, so late token
  // events from an abandoned stream (user switched/deleted mid-response)
  // never get applied to whatever conversation is now active.
  const activeStreamConvIdRef = useRef<string | null>(null);

  // Fetch health status
  useEffect(() => {
    fetch('/agent/health')
      .then(res => res.json())
      .then(data => setHealth(data))
      .catch(err => {
        console.error('Failed to fetch health status', err);
        setError("Erreur de connexion au système central.");
      });
  }, []);

  const loadConversations = useCallback(() => {
    if (health?.persistence === 'none') return;
    fetch('/agent/conversations')
      .then(res => {
        if (!res.ok) throw new Error("Failed to fetch conversations");
        return res.json();
      })
      .then(data => {
        setConversations(data);
      })
      .catch(err => {
        console.warn('Failed to load conversations', err);
      });
  }, [health]);

  useEffect(() => {
    if (health) {
      loadConversations();
    }
  }, [health, loadConversations]);

  // Initialize conversation ID from localStorage or create new
  useEffect(() => {
    const stored = localStorage.getItem('architech_conversation_id');
    if (stored) {
      setConversationId(stored);
    }
  }, []);

  // Load history if conversationId exists. Guarded against races: if the
  // user switches conversations again before this fetch resolves, or the
  // component unmounts, the stale response must never overwrite `messages`.
  useEffect(() => {
    if (!conversationId) {
      setMessages([]);
      return;
    }

    let cancelled = false;
    const requestedId = conversationId;

    fetch(`/agent/chat/${requestedId}/messages`)
      .then(res => {
        if (!res.ok) throw new Error("Historique introuvable");
        return res.json();
      })
      .then(data => {
        if (cancelled || requestedId !== conversationId) return;
        if (Array.isArray(data)) {
          setMessages(data.map((msg) => ({
            id: uuidv4(),
            role: msg.role,
            content: msg.content,
            created_at: msg.created_at || new Date().toISOString()
          })));
        }
      })
      .catch(err => {
        if (cancelled) return;
        console.warn('Failed to load history', err);
        // Don't fail completely, just start fresh if history is lost
      });

    return () => {
      cancelled = true;
    };
  }, [conversationId]);

  const switchConversation = useCallback((id: string) => {
    setConversationId(id);
    localStorage.setItem('architech_conversation_id', id);
  }, []);

  const newConversation = useCallback(() => {
    localStorage.removeItem('architech_conversation_id');
    setConversationId(null);
    setMessages([]);
    setError(null);
  }, []);

  const deleteConversation = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/agent/conversations/${id}`, { method: 'DELETE' });
      if (res.ok) {
        if (id === conversationId) {
          newConversation();
        }
        loadConversations();
      }
    } catch (e) {
      console.error('Failed to delete conversation', e);
    }
  }, [conversationId, newConversation, loadConversations]);

  const renameConversation = useCallback(async (id: string, title: string) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    // Optimistic update so the sidebar feels instant.
    setConversations(prev => prev.map(c => c.id === id ? { ...c, title: trimmed } : c));
    try {
      const res = await fetch(`/agent/conversations/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: trimmed }),
      });
      if (!res.ok) throw new Error('Rename failed');
    } catch (e) {
      console.error('Failed to rename conversation', e);
      loadConversations();
    }
  }, [loadConversations]);

  const sendMessage = useCallback(async (content: string) => {
    if (health && !health.llm_configured) {
      setError("Système non opérationnel: API Key manquante.");
      return;
    }

    setError(null);
    let currentConvId = conversationId;
    if (!currentConvId) {
      currentConvId = uuidv4();
      setConversationId(currentConvId);
      localStorage.setItem('architech_conversation_id', currentConvId);
    }

    const userMsgId = uuidv4();
    const newUserMessage: Message = {
      id: userMsgId,
      role: 'user',
      content,
      created_at: new Date().toISOString()
    };

    setMessages(prev => [...prev, newUserMessage]);
    setIsTyping(true);

    const assistantMsgId = uuidv4();
    const newAssistantMessage: Message = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      created_at: new Date().toISOString()
    };

    setMessages(prev => [...prev, newAssistantMessage]);
    activeStreamConvIdRef.current = currentConvId;

    try {
      const response = await fetch('/agent/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversation_id: currentConvId,
          message: content
        })
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      if (!response.body) throw new Error("No response body");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split('\n\n');
        buffer = frames.pop() || '';

        let sawError = false;

        for (const frame of frames) {
          let currentEvent = '';
          const dataLines: string[] = [];

          for (const rawLine of frame.split('\n')) {
            const line = rawLine.replace(/\r$/, '');
            if (line.startsWith('event:')) {
              currentEvent = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              dataLines.push(line.slice(5).trim());
            }
          }

          const dataStr = dataLines.join('\n');
          if (!dataStr) continue;

          try {
            const data = JSON.parse(dataStr);

            // Ignore events from a stream that is no longer the active one
            // (user switched or deleted this conversation mid-response).
            if (activeStreamConvIdRef.current !== currentConvId) {
              continue;
            }

            if (currentEvent === 'token' && data.content) {
              setMessages(prev => prev.map(msg => 
                msg.id === assistantMsgId 
                  ? { ...msg, content: msg.content + data.content }
                  : msg
              ));
            } else if (currentEvent === 'error') {
              sawError = true;
              setError(`Erreur système: ${data.message || 'Inconnue'}`);
            } else if (currentEvent === 'conversation' && data.conversation_id) {
              if (data.conversation_id !== currentConvId) {
                setConversationId(data.conversation_id);
                localStorage.setItem('architech_conversation_id', data.conversation_id);
              }
            }
          } catch (e) {
            console.error('Failed to parse SSE data', dataStr, e);
          }
        }

        if (sawError) {
          setMessages(prev => prev.filter(msg => msg.id !== assistantMsgId || msg.content !== ''));
          break;
        }
      }
      
      // Update conversations list after a message is completed to capture new title/time
      loadConversations();
      
    } catch (err: any) {
      console.error('Chat error', err);
      if (activeStreamConvIdRef.current === currentConvId) {
        setError("Échec de la communication avec l'agent.");
        setMessages(prev => prev.filter(msg => msg.id !== assistantMsgId || msg.content !== ''));
      }
    } finally {
      if (activeStreamConvIdRef.current === currentConvId) {
        activeStreamConvIdRef.current = null;
      }
      setIsTyping(false);
    }
  }, [conversationId, health, loadConversations]);

  return {
    conversationId,
    messages,
    conversations,
    isTyping,
    health,
    error,
    sendMessage,
    newConversation,
    switchConversation,
    deleteConversation,
    renameConversation
  };
}
