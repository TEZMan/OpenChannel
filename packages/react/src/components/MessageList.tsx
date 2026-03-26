import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Message } from '@openchannel/client';
import { useMessages, useOpenChannel } from '../context.js';

function fmt(ts: string) {
  return new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

interface MenuState {
  x: number;
  y: number;
  message: Message;
}

export interface MessageListProps {
  conversationId: string;
  isModerator?: boolean;
  onReply?: (message: Message) => void;
}

export function MessageList({ conversationId, isModerator = false, onReply }: MessageListProps) {
  const { client } = useOpenChannel();
  const { messages, loadMore, nextToken } = useMessages(conversationId);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const prevLenRef = useRef(0);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    if (messages.length >= prevLenRef.current) {
      node.scrollTop = node.scrollHeight;
    }
    prevLenRef.current = messages.length;
  }, [messages]);

  const handleScroll = () => {
    const node = containerRef.current;
    if (!node || !nextToken) return;
    if (node.scrollTop <= 16) {
      void loadMore();
    }
  };

  const sorted = useMemo(() => [...messages].sort((a, b) => a.createdAt.localeCompare(b.createdAt)), [messages]);

  return (
    <div className="relative h-full">
      <div ref={containerRef} className="h-full space-y-2 overflow-y-auto pr-1" onScroll={handleScroll}>
        {sorted.map((m) => {
          const removed = m.isRemoved;
          const system = m.kind === 'SYSTEM';
          return (
            <div
              key={m.messageId}
              className={`rounded-lg border px-3 py-2 ${system ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-slate-200 bg-slate-50'}`}
              onContextMenu={(e) => {
                e.preventDefault();
                setMenu({ x: e.clientX, y: e.clientY, message: m });
              }}
            >
              <div className="mb-1 flex items-center gap-2 text-xs text-slate-500">
                <div className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-300 text-[10px] font-bold text-slate-700">
                  {m.senderUserId.slice(0, 1).toUpperCase()}
                </div>
                <span className="font-medium">{m.senderUserId}</span>
                <span>{fmt(m.createdAt)}</span>
                {m.isEdited ? <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px]">edited</span> : null}
              </div>
              {removed ? (
                <p className="italic text-slate-500">Message removed by moderation.</p>
              ) : (
                <p className="whitespace-pre-wrap text-sm text-slate-800">{m.body}</p>
              )}
            </div>
          );
        })}
      </div>

      {menu ? (
        <div className="fixed inset-0 z-30" onClick={() => setMenu(null)}>
          <div
            className="absolute z-40 min-w-36 rounded-md border border-slate-200 bg-white p-1 shadow-lg"
            style={{ left: menu.x, top: menu.y }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="block w-full rounded px-3 py-1.5 text-left text-sm hover:bg-slate-50"
              onClick={() => {
                onReply?.(menu.message);
                setMenu(null);
              }}
            >
              Reply
            </button>
            <button
              className="block w-full rounded px-3 py-1.5 text-left text-sm hover:bg-slate-50"
              onClick={async () => {
                await client.createReport({
                  targetType: 'MESSAGE',
                  targetId: menu.message.messageId,
                  conversationId,
                  reasonCode: 'USER_REPORT',
                  reasonText: 'Reported from message context menu'
                });
                setMenu(null);
              }}
            >
              Report
            </button>
            {isModerator ? (
              <button
                className="block w-full rounded px-3 py-1.5 text-left text-sm text-red-600 hover:bg-red-50"
                onClick={async () => {
                  await client.removeMessage({
                    conversationId,
                    messageId: menu.message.messageId,
                    reason: 'Removed from context menu'
                  });
                  setMenu(null);
                }}
              >
                Delete
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
