import React, { useMemo, useState } from 'react';
import type { BanSubjectType, Report, ReportStatus } from '@openchannel/client';
import { useModeration, useOpenChannel } from '../context.js';

type Tab = 'reports' | 'bans';

function badge(status: ReportStatus) {
  const classes: Record<ReportStatus, string> = {
    OPEN: 'bg-red-100 text-red-700',
    IN_REVIEW: 'bg-yellow-100 text-yellow-800',
    RESOLVED_ACTIONED: 'bg-green-100 text-green-700',
    RESOLVED_DISMISSED: 'bg-slate-200 text-slate-700'
  };
  return <span className={`rounded-full px-2 py-0.5 text-xs ${classes[status]}`}>{status}</span>;
}

export function ModerationPanel() {
  const { client } = useOpenChannel();
  const { reports, bans, resolveReport, revokeBan, refreshBans } = useModeration('OPEN');
  const [tab, setTab] = useState<Tab>('reports');
  const [expandedReportId, setExpandedReportId] = useState<string>();
  const [createBan, setCreateBan] = useState({ subjectType: 'USER' as BanSubjectType, subjectId: '', reasonCode: 'MOD_ACTION', reasonText: '', expiresAt: '' });

  const expandedReport: Report | undefined = useMemo(
    () => reports.items.find((r) => r.reportId === expandedReportId),
    [reports.items, expandedReportId]
  );

  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      <div className="flex border-b border-slate-200">
        <button className={`px-4 py-2 text-sm ${tab === 'reports' ? 'border-b-2 border-blue-600 font-semibold text-blue-700' : 'text-slate-600'}`} onClick={() => setTab('reports')}>Reports Queue</button>
        <button className={`px-4 py-2 text-sm ${tab === 'bans' ? 'border-b-2 border-blue-600 font-semibold text-blue-700' : 'text-slate-600'}`} onClick={() => setTab('bans')}>Active Bans</button>
      </div>

      {tab === 'reports' ? (
        <div className="grid gap-3 p-3 md:grid-cols-[1fr_1fr]">
          <div className="space-y-2">
            {reports.items.map((r) => (
              <button key={r.reportId} onClick={() => setExpandedReportId(r.reportId)} className="w-full rounded-md border border-slate-200 p-3 text-left hover:bg-slate-50">
                <div className="mb-1 flex items-center justify-between">
                  <span className="font-medium text-slate-900">{r.reasonCode}</span>
                  {badge(r.status)}
                </div>
                <div className="text-xs text-slate-500">{r.targetType}: {r.targetId}</div>
              </button>
            ))}
            {!reports.items.length ? <p className="text-sm text-slate-500">No reports in queue.</p> : null}
          </div>

          <div className="rounded-md border border-slate-200 p-3">
            {expandedReport ? (
              <>
                <h3 className="font-semibold text-slate-900">Report Details</h3>
                <p className="mt-2 text-sm text-slate-600">Reporter: {expandedReport.reporterUserId}</p>
                <p className="text-sm text-slate-600">Reason: {expandedReport.reasonText ?? 'No additional reason provided.'}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button className="rounded bg-slate-700 px-3 py-1 text-xs text-white" onClick={() => void resolveReport(expandedReport.reportId, 'RESOLVED_DISMISSED', 'Dismissed from panel')}>Dismiss</button>
                  <button className="rounded bg-red-600 px-3 py-1 text-xs text-white" onClick={async () => {
                    if (expandedReport.messageId && expandedReport.conversationId) {
                      await client.removeMessage({ conversationId: expandedReport.conversationId, messageId: expandedReport.messageId, reason: 'Moderation report action' });
                    }
                    await resolveReport(expandedReport.reportId, 'RESOLVED_ACTIONED', 'Message removed');
                  }}>Remove Message</button>
                  <button className="rounded bg-amber-600 px-3 py-1 text-xs text-white" onClick={async () => {
                    await client.createBan({
                      subjectType: 'USER',
                      subjectId: expandedReport.reportedUserId ?? expandedReport.targetId,
                      reasonCode: expandedReport.reasonCode,
                      reasonText: expandedReport.reasonText ?? 'Banned from report action'
                    });
                    await resolveReport(expandedReport.reportId, 'RESOLVED_ACTIONED', 'User banned');
                    await refreshBans();
                  }}>Ban User</button>
                </div>
              </>
            ) : (
              <p className="text-sm text-slate-500">Select a report to review.</p>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-3 p-3">
          <div className="space-y-2 rounded-md border border-slate-200 p-3">
            <h3 className="font-semibold">Create Ban</h3>
            <div className="grid gap-2 md:grid-cols-2">
              <select className="rounded border border-slate-300 px-2 py-1.5 text-sm" value={createBan.subjectType} onChange={(e) => setCreateBan((prev) => ({ ...prev, subjectType: e.target.value as BanSubjectType }))}>
                <option value="USER">USER</option>
                <option value="IP">IP</option>
              </select>
              <input className="rounded border border-slate-300 px-2 py-1.5 text-sm" placeholder="Subject ID" value={createBan.subjectId} onChange={(e) => setCreateBan((prev) => ({ ...prev, subjectId: e.target.value }))} />
              <input className="rounded border border-slate-300 px-2 py-1.5 text-sm" placeholder="Reason code" value={createBan.reasonCode} onChange={(e) => setCreateBan((prev) => ({ ...prev, reasonCode: e.target.value }))} />
              <input className="rounded border border-slate-300 px-2 py-1.5 text-sm" placeholder="Expires at (ISO)" value={createBan.expiresAt} onChange={(e) => setCreateBan((prev) => ({ ...prev, expiresAt: e.target.value }))} />
            </div>
            <textarea className="w-full rounded border border-slate-300 px-2 py-1.5 text-sm" placeholder="Reason text" value={createBan.reasonText} onChange={(e) => setCreateBan((prev) => ({ ...prev, reasonText: e.target.value }))} />
            <button className="rounded bg-blue-600 px-3 py-1.5 text-sm text-white" onClick={async () => {
              await client.createBan({ ...createBan, expiresAt: createBan.expiresAt || undefined });
              setCreateBan({ subjectType: 'USER', subjectId: '', reasonCode: 'MOD_ACTION', reasonText: '', expiresAt: '' });
              await refreshBans();
            }}>Create Ban</button>
          </div>

          <div className="space-y-2">
            {bans.items.map((b) => (
              <div className="flex items-center justify-between rounded-md border border-slate-200 p-3" key={b.banId}>
                <div>
                  <p className="text-sm font-medium text-slate-900">{b.subjectType}: {b.subjectId}</p>
                  <p className="text-xs text-slate-500">Duration: {b.expiresAt ? `until ${new Date(b.expiresAt).toLocaleString()}` : 'permanent'}</p>
                </div>
                <button className="rounded bg-red-600 px-3 py-1 text-xs text-white" onClick={() => void revokeBan(b.banId)}>Revoke</button>
              </div>
            ))}
            {!bans.items.length ? <p className="text-sm text-slate-500">No active bans.</p> : null}
          </div>
        </div>
      )}
    </div>
  );
}
