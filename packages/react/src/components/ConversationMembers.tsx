import React, { useEffect, useState } from 'react';
import type { ConversationMember, MemberRole } from '@openchannel/client';
import { useOpenChannel } from '../context.js';

const roleClasses: Record<MemberRole, string> = {
  ORG_ADMIN: 'bg-purple-100 text-purple-700',
  SUB_ADMIN: 'bg-blue-100 text-blue-700',
  MODERATOR: 'bg-amber-100 text-amber-700',
  MEMBER: 'bg-slate-100 text-slate-700'
};

export interface ConversationMembersProps {
  conversationId: string;
  canManage?: boolean;
}

export function ConversationMembers({ conversationId, canManage = false }: ConversationMembersProps) {
  const { client } = useOpenChannel();
  const [members, setMembers] = useState<ConversationMember[]>([]);

  const refresh = async () => {
    const res = await client.listConversationMembers(conversationId);
    setMembers(res);
  };

  useEffect(() => {
    void refresh();
  }, [client, conversationId]);

  return (
    <ul className="space-y-2">
      {members.map((m) => (
        <li className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2" key={m.userId}>
          <div className="flex items-center gap-2">
            <span className="inline-block h-2 w-2 rounded-full bg-slate-300" title="Presence coming soon" />
            <span className="text-sm font-medium text-slate-900">{m.userId}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className={`rounded-full px-2 py-0.5 text-xs ${roleClasses[m.role]}`}>{m.role}</span>
            {canManage ? (
              <>
                <select
                  className="rounded border border-slate-300 px-2 py-1 text-xs"
                  value={m.role}
                  onChange={async (e) => {
                    const nextRole = e.target.value as MemberRole;
                    await client.removeConversationMember({ conversationId, userId: m.userId });
                    await client.addConversationMembers({ conversationId, memberUserIds: [m.userId] });
                    setMembers((prev) => prev.map((x) => (x.userId === m.userId ? { ...x, role: nextRole } : x)));
                  }}
                >
                  <option value="ORG_ADMIN">ORG_ADMIN</option>
                  <option value="SUB_ADMIN">SUB_ADMIN</option>
                  <option value="MODERATOR">MODERATOR</option>
                  <option value="MEMBER">MEMBER</option>
                </select>
                <button className="rounded bg-red-600 px-2 py-1 text-xs text-white" onClick={async () => {
                  await client.removeConversationMember({ conversationId, userId: m.userId });
                  await refresh();
                }}>Remove</button>
              </>
            ) : null}
          </div>
        </li>
      ))}
      {!members.length ? <li className="text-sm text-slate-500">No members.</li> : null}
    </ul>
  );
}
