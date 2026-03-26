import React, { useMemo, useState } from 'react';
import type { Conversation } from '@openchannel/client';
import { useConversations } from '../context.js';

const iconByType: Record<Conversation['type'], string> = {
  DM: '💬',
  REQUEST_GROUP: '👥',
  ADMIN_CHANNEL: '🛡️'
};

function formatTime(value?: string | null) {
  if (!value) return '—';
  return new Date(value).toLocaleString();
}

export interface ConversationListProps {
  onSelect?: (conversationId: string) => void;
}

export function ConversationList({ onSelect }: ConversationListProps) {
  const { conversations, activeConversationId, setActiveConversationId, nextToken, loadMore, loading } = useConversations();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    if (!q) return conversations;
    return conversations.filter((c) => {
      const haystack = `${c.title ?? ''} ${c.type} ${c.externalRef ?? ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [conversations, query]);

  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      <div className="border-b border-slate-200 p-3">
        <input
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search conversations"
        />
      </div>

      <ul className="max-h-[30rem] divide-y divide-slate-100 overflow-y-auto">
        {filtered.map((c) => {
          const isActive = activeConversationId === c.conversationId;
          const unread = c.lastMessageAt && c.updatedAt && c.lastMessageAt > c.updatedAt;
          return (
            <li key={c.conversationId}>
              <button
                type="button"
                className={`w-full px-3 py-3 text-left transition hover:bg-slate-50 ${isActive ? 'bg-blue-50' : ''}`}
                onClick={() => {
                  setActiveConversationId(c.conversationId);
                  onSelect?.(c.conversationId);
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-slate-900">
                      <span className="mr-2">{iconByType[c.type]}</span>
                      {c.title ?? c.type}
                    </div>
                    <div className="truncate text-xs text-slate-500">{c.externalRef ?? 'No external ref'}</div>
                  </div>
                  <div className="text-right">
                    {unread ? <span className="mb-1 inline-block h-2 w-2 rounded-full bg-blue-600" /> : null}
                    <div className="text-[11px] text-slate-500">{formatTime(c.lastMessageAt ?? c.updatedAt)}</div>
                  </div>
                </div>
              </button>
            </li>
          );
        })}
        {!filtered.length ? <li className="p-4 text-sm text-slate-500">No conversations found.</li> : null}
      </ul>

      <div className="border-t border-slate-200 p-2">
        {nextToken ? (
          <button className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm hover:bg-slate-50" onClick={() => void loadMore()} disabled={loading}>
            {loading ? 'Loading…' : 'Load more'}
          </button>
        ) : (
          <div className="px-2 py-1 text-xs text-slate-500">Up to date</div>
        )}
      </div>
    </div>
  );
}
