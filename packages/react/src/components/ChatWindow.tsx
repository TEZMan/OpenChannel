import React, { useEffect, useMemo, useState } from 'react';
import type { Conversation, ConversationMember } from '@openchannel/client';
import { useOpenChannel } from '../context.js';
import { MessageComposer } from './MessageComposer.js';
import { MessageList } from './MessageList.js';

export interface ChatWindowProps {
  conversationId: string;
}

export function ChatWindow({ conversationId }: ChatWindowProps) {
  const { client, meOrgId } = useOpenChannel();
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [members, setMembers] = useState<ConversationMember[]>([]);

  useEffect(() => {
    void client.getConversation(conversationId).then((res) => setConversation(res ?? null));
    void client.listConversationMembers(conversationId).then(setMembers);
  }, [client, conversationId]);

  useEffect(() => {
    if (!meOrgId) return;
    const unsub = client.onConversationUpdated(meOrgId, conversationId, {
      next: ({ data }) => {
        if (data?.onConversationUpdated) setConversation(data.onConversationUpdated);
        void client.listConversationMembers(conversationId).then(setMembers);
      },
      error: () => undefined,
      complete: () => undefined
    });
    return () => unsub();
  }, [client, meOrgId, conversationId]);

  const title = useMemo(() => conversation?.title ?? conversation?.type ?? 'Conversation', [conversation]);

  return (
    <div className="flex h-full min-h-0 flex-col rounded-lg border border-slate-200 bg-white">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
          <p className="text-xs text-slate-500">{members.length} members</p>
        </div>
        <button className="rounded-md border border-slate-300 px-3 py-1 text-xs hover:bg-slate-50" type="button">
          Settings
        </button>
      </div>

      <div className="min-h-0 flex-1 p-3">
        <MessageList conversationId={conversationId} />
      </div>

      <div className="border-t border-slate-200 p-3">
        <MessageComposer conversationId={conversationId} />
      </div>
    </div>
  );
}
