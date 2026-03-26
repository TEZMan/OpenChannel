import React, { useMemo, useState, type KeyboardEvent } from 'react';
import type { SendMessageInput } from '@openchannel/client';
import { useMessages } from '../context.js';

export interface MessageComposerProps {
  conversationId: string;
  maxLength?: number;
  isBanned?: boolean;
}

export function MessageComposer({ conversationId, maxLength = 1000, isBanned = false }: MessageComposerProps) {
  const { send } = useMessages(conversationId);
  const [value, setValue] = useState('');
  const [sending, setSending] = useState(false);

  const remaining = useMemo(() => maxLength - value.length, [maxLength, value.length]);

  const submit = async () => {
    if (!value.trim() || isBanned || sending || value.length > maxLength) return;
    setSending(true);
    const input: SendMessageInput = { conversationId, body: value.trim() };
    await send(input);
    setValue('');
    setSending(false);
  };

  return (
    <div className="space-y-2">
      <textarea
        className="min-h-20 w-full resize-none rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none disabled:bg-slate-100"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e: KeyboardEvent<HTMLTextAreaElement>) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            void submit();
          }
        }}
        maxLength={maxLength + 50}
        disabled={isBanned || sending}
        placeholder={isBanned ? 'You cannot send messages while banned' : 'Type a message'}
      />
      <div className="flex items-center justify-between">
        <span className={`text-xs ${remaining < 0 ? 'text-red-600' : 'text-slate-500'}`}>{remaining} characters left</span>
        <button
          type="button"
          className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:bg-slate-300"
          onClick={() => void submit()}
          disabled={isBanned || sending || !value.trim() || remaining < 0}
        >
          {sending ? 'Sending…' : 'Send'}
        </button>
      </div>
    </div>
  );
}
