import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import {
  OpenChannelClient,
  type OpenChannelClientConfig,
  type Ban,
  type Connection,
  type Conversation,
  type ConversationMember,
  type Message,
  type Report,
  type ReportStatus,
  type SendMessageInput
} from '@openchannel/client';

interface OpenChannelContextValue {
  client: OpenChannelClient;
  meOrgId?: string;
  activeConversationId?: string;
  setActiveConversationId: (conversationId?: string) => void;
}

const OpenChannelContext = createContext<OpenChannelContextValue | null>(null);

export interface OpenChannelProviderProps {
  config?: OpenChannelClientConfig;
  client?: OpenChannelClient;
  orgId?: string;
  children: React.ReactNode;
}

export function OpenChannelProvider({ config, client, orgId, children }: OpenChannelProviderProps) {
  const instance = useMemo(() => client ?? new OpenChannelClient(config as OpenChannelClientConfig), [client, config]);
  const [activeConversationId, setActiveConversationId] = useState<string>();

  useEffect(() => () => instance.disconnect(), [instance]);

  const value = useMemo(
    () => ({ client: instance, meOrgId: orgId, activeConversationId, setActiveConversationId }),
    [instance, orgId, activeConversationId]
  );

  return <OpenChannelContext.Provider value={value}>{children}</OpenChannelContext.Provider>;
}

export function useOpenChannel() {
  const ctx = useContext(OpenChannelContext);
  if (!ctx) throw new Error('useOpenChannel must be used within OpenChannelProvider');
  return ctx;
}

export function useConversations(limit = 20) {
  const { client, activeConversationId, setActiveConversationId } = useOpenChannel();
  const [items, setItems] = useState<Conversation[]>([]);
  const [nextToken, setNextToken] = useState<string>();
  const [loading, setLoading] = useState(false);

  const loadMore = useCallback(async () => {
    setLoading(true);
    const res = await client.listMyConversations(limit, nextToken);
    setItems((prev) => {
      const merged = new Map<string, Conversation>();
      [...prev, ...res.items].forEach((c) => merged.set(c.conversationId, c));
      return Array.from(merged.values()).sort((a, b) => (b.lastMessageAt ?? b.updatedAt).localeCompare(a.lastMessageAt ?? a.updatedAt));
    });
    setNextToken(res.nextToken ?? undefined);
    setLoading(false);
  }, [client, limit, nextToken]);

  useEffect(() => {
    setItems([]);
    setNextToken(undefined);
    void loadMore();
  }, [client]);

  return {
    conversations: items,
    loading,
    nextToken,
    activeConversationId,
    setActiveConversationId,
    refresh: async () => {
      setItems([]);
      setNextToken(undefined);
      const res = await client.listMyConversations(limit);
      setItems(res.items);
      setNextToken(res.nextToken ?? undefined);
    },
    loadMore
  };
}

export function useMessages(conversationId?: string, pageSize = 30) {
  const { client, meOrgId } = useOpenChannel();
  const [items, setItems] = useState<Message[]>([]);
  const [nextToken, setNextToken] = useState<string>();
  const [loading, setLoading] = useState(false);

  const upsertMessage = useCallback((message: Message) => {
    setItems((prev) => {
      const merged = new Map<string, Message>(prev.map((m) => [m.messageId, m]));
      merged.set(message.messageId, message);
      return Array.from(merged.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    });
  }, []);

  const loadMore = useCallback(async () => {
    if (!conversationId) return;
    setLoading(true);
    const res = await client.listMessages(conversationId, pageSize, nextToken);
    const newestLast = [...res.items].reverse();
    setItems((prev) => {
      const merged = new Map<string, Message>([...newestLast, ...prev].map((m) => [m.messageId, m]));
      return Array.from(merged.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    });
    setNextToken(res.nextToken ?? undefined);
    setLoading(false);
  }, [client, conversationId, pageSize, nextToken]);

  const send = useCallback(
    async (input: SendMessageInput) => {
      const msg = await client.sendMessage(input);
      upsertMessage(msg);
      return msg;
    },
    [client, upsertMessage]
  );

  useEffect(() => {
    setItems([]);
    setNextToken(undefined);
    if (!conversationId) return;
    void loadMore();

    if (!meOrgId) return;
    const unsubCreated = client.onMessageCreated(meOrgId, conversationId, {
      next: ({ data }) => {
        const message = data?.onMessageCreated;
        if (message) upsertMessage(message);
      },
      error: () => undefined,
      complete: () => undefined
    });

    const unsubUpdated = client.onMessageUpdated(meOrgId, conversationId, {
      next: ({ data }) => {
        const message = data?.onMessageUpdated;
        if (message) upsertMessage(message);
      },
      error: () => undefined,
      complete: () => undefined
    });

    return () => {
      unsubCreated();
      unsubUpdated();
    };
  }, [client, conversationId, meOrgId]);

  return { messages: items, nextToken, loading, send, loadMore };
}

export function useModeration(defaultStatus: ReportStatus = 'OPEN') {
  const { client, meOrgId } = useOpenChannel();
  const [reports, setReports] = useState<Connection<Report>>({ items: [], nextToken: null });
  const [bans, setBans] = useState<Connection<Ban>>({ items: [], nextToken: null });

  const refreshReports = useCallback(async () => {
    const res = await client.listReports(defaultStatus);
    setReports(res);
  }, [client, defaultStatus]);

  const refreshBans = useCallback(async () => {
    const res = await client.listBans(undefined, undefined, true);
    setBans(res);
  }, [client]);

  useEffect(() => {
    void refreshReports();
    void refreshBans();

    if (!meOrgId) return;
    const unsubReport = client.onModerationEvent(meOrgId, {
      next: () => void refreshReports(),
      error: () => undefined,
      complete: () => undefined
    });
    const unsubBan = client.onBanEvent(meOrgId, {
      next: () => void refreshBans(),
      error: () => undefined,
      complete: () => undefined
    });

    return () => {
      unsubReport();
      unsubBan();
    };
  }, [client, defaultStatus, meOrgId]);

  const resolveReport = useCallback(
    async (reportId: string, status: ReportStatus, resolutionNote?: string) => {
      await client.resolveReport({ reportId, status, resolutionNote });
      await refreshReports();
    },
    [client, refreshReports]
  );

  const revokeBan = useCallback(
    async (banId: string) => {
      await client.revokeBan({ banId });
      await refreshBans();
    },
    [client, refreshBans]
  );

  return { reports, bans, refreshReports, refreshBans, resolveReport, revokeBan };
}

export async function fetchConversationMembers(client: OpenChannelClient, conversationId: string): Promise<ConversationMember[]> {
  return client.listConversationMembers(conversationId);
}
