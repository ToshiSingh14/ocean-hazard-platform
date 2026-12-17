import React, { useState, useEffect } from 'react';
import { getAuditLogs } from '../api/authApi';
import { ScrollText, RefreshCw, CheckCircle2, XCircle } from 'lucide-react';

export const AdminSecurityPanel = ({ onError }) => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await getAuditLogs({ limit: 50 });
      setLogs(Array.isArray(res) ? res : []);
    } catch (err) {
      onError?.(err.message || 'Failed to load audit logs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  return (
    <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-slate-100 font-bold text-sm">
          <ScrollText className="w-4 h-4 text-amber-400" />
          <span>Immutable Security & Moderation Audit Log</span>
        </div>
        <button
          onClick={loadData}
          disabled={loading}
          className="text-xs text-amber-400 hover:underline flex items-center gap-1"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="text-[11px] uppercase text-slate-400 border-b border-slate-800">
            <tr>
              <th className="py-2 pr-3">Timestamp</th>
              <th className="py-2 pr-3">Action</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2 pr-3">Actor</th>
              <th className="py-2 pr-3">Target</th>
              <th className="py-2">IP</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {logs.map((log) => (
              <tr key={log._id} className="hover:bg-slate-950/60">
                <td className="py-2 pr-3 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                  {new Date(log.createdAt).toLocaleString()}
                </td>
                <td className="py-2 pr-3 font-mono text-amber-300">{log.action}</td>
                <td className="py-2 pr-3">
                  {log.status === 'success' ? (
                    <span className="inline-flex items-center gap-1 text-emerald-400">
                      <CheckCircle2 className="w-3 h-3" /> success
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-red-400">
                      <XCircle className="w-3 h-3" /> failure
                    </span>
                  )}
                </td>
                <td className="py-2 pr-3 text-slate-300">
                  {log.actorEmail || log.actorId || 'anonymous'}
                </td>
                <td className="py-2 pr-3 font-mono text-[11px] text-slate-400">
                  {log.targetType ? `${log.targetType}:${log.targetId || '-'}` : '-'}
                </td>
                <td className="py-2 font-mono text-[11px] text-slate-500">{log.ipAddress || '-'}</td>
              </tr>
            ))}
            {logs.length === 0 && !loading && (
              <tr>
                <td colSpan={6} className="py-6 text-center text-slate-500">
                  No audit events recorded yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default AdminSecurityPanel;
