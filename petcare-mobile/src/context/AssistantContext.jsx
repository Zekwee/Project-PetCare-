import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

import { refreshData } from '../hooks/useApi';
import { assistantApi, errorMessage } from '../services/api';

const AssistantContext = createContext(null);

const GREETING = { id: 'hello', role: 'assistant', text: "Hi! I'm Paw 🐾 I can share general pet-care tips and help you stay organized.", actions: [] };

let nextId = 1;
const uid = () => `m${nextId++}`;

export function AssistantProvider({ children }) {
  const qc = useQueryClient();
  const [messages, setMessages] = useState([GREETING]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [activeId, setActiveId] = useState(null);
  const conversationId = useRef(null);
  const lastRequest = useRef(null);
  const inFlight = useRef(false);
  // Bumped whenever the user starts or opens a session, so a late reply for the old session is dropped.
  const session = useRef(0);

  const append = useCallback((msg) => setMessages((m) => [...m, { id: uid(), actions: [], ...msg }]), []);

  const request = useCallback(
    async (body, { onReply } = {}) => {
      const mine = session.current;
      lastRequest.current = { body, onReply };
      inFlight.current = true;
      setLoading(true);
      setError(null);
      try {
        const data = await assistantApi.send({ ...body, conversation_id: conversationId.current });
        qc.invalidateQueries({ queryKey: ['assistant-conversations'] });
        if (body.confirm?.approved || data.actions?.some((a) => a.type !== 'confirm')) refreshData(qc);
        if (mine !== session.current) return;
        conversationId.current = data.conversation_id;
        setActiveId(data.conversation_id);
        append({ role: 'assistant', text: data.reply, actions: data.actions ?? [] });
        onReply?.(data);
      } catch (e) {
        if (mine === session.current) setError(errorMessage(e, 'Paw could not answer right now.'));
      } finally {
        if (mine === session.current) {
          inFlight.current = false;
          setLoading(false);
        }
      }
    },
    [append, qc],
  );

  const send = useCallback(
    (text) => {
      const trimmed = text.trim();
      if (!trimmed || loading || inFlight.current) return;
      append({ role: 'user', text: trimmed });
      return request({ text: trimmed });
    },
    [append, loading, request],
  );

  const resolveConfirm = useCallback(
    (messageId, actionIndex, approved) => {
      const message = messages.find((m) => m.id === messageId);
      const action = message?.actions[actionIndex];
      if (!action || action.resolved || loading || inFlight.current) return;
      const markResolved = () =>
        setMessages((all) =>
          all.map((m) => (m.id === messageId ? { ...m, actions: m.actions.map((a, i) => (i === actionIndex ? { ...a, resolved: approved ? 'approved' : 'cancelled' } : a)) } : m)),
        );
      return request({ confirm: { id: action.payload.id, tool: action.payload.tool, arguments: action.payload.arguments, approved } }, { onReply: markResolved });
    },
    [loading, messages, request],
  );

  const retry = useCallback(() => {
    if (lastRequest.current) request(lastRequest.current.body, { onReply: lastRequest.current.onReply });
  }, [request]);

  const switchTo = useCallback((id, nextMessages) => {
    session.current += 1;
    conversationId.current = id;
    lastRequest.current = null;
    inFlight.current = false;
    setActiveId(id);
    setLoading(false);
    setError(null);
    setMessages(nextMessages);
  }, []);

  const reset = useCallback(() => switchTo(null, [GREETING]), [switchTo]);

  const openConversation = useCallback(
    async (id) => {
      if (id === conversationId.current) return;
      const mine = session.current;
      const data = await assistantApi.conversation(id);
      if (mine !== session.current) return;
      switchTo(id, [
        GREETING,
        ...data.messages.map((m) => ({
          id: `h-${m.role}-${m.created_at}-${Math.random().toString(36).slice(2)}`,
          role: m.role,
          text: m.text ?? '',
          actions: (m.actions ?? []).map((a) => (a.type === 'confirm' ? { ...a, resolved: a.payload?.resolved ?? 'cancelled' } : a)),
        })),
      ]);
    },
    [switchTo],
  );

  const isEmpty = !messages.some((m) => m.role === 'user');

  const value = useMemo(
    () => ({ messages, loading, error, activeId, isEmpty, send, resolveConfirm, retry, reset, openConversation }),
    [messages, loading, error, activeId, isEmpty, send, resolveConfirm, retry, reset, openConversation],
  );
  return <AssistantContext.Provider value={value}>{children}</AssistantContext.Provider>;
}

export const useAssistant = () => useContext(AssistantContext);
