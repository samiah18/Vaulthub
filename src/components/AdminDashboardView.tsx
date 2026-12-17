import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  Users,
  FileLock2,
  HardDrive,
  AlertTriangle,
  CreditCard,
  Activity,
  RefreshCw,
  Search,
  Trash2,
  Download,
  Lock,
  CheckCircle2,
  XCircle,
  Clock,
  Database,
  Upload,
  Eye,
  EyeOff
} from 'lucide-react';
import {
  AdminOverviewStats,
  AdminUserSummary,
  AdminActivityLogItem,
  AdminTransactionItem,
  AdminRestoreResult,
  SubscriptionPlanCode,
} from '../types';
import { adminApi } from '../api';
import { formatBytes, formatDate } from '../utils/formatters';

export type AdminTab = 'overview' | 'users' | 'activity' | 'transactions' | 'backup';

interface AdminDashboardViewProps {
  currentAdminId: string;
  onNotify: (message: string) => void;
  activeTab?: AdminTab;
  onTabChange?: (tab: AdminTab) => void;
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  currentAdminId,
  onNotify,
  activeTab: controlledTab,
  onTabChange,
}) => {
  const [internalTab, setInternalTab] = useState<AdminTab>('overview');
  const activeTab = controlledTab ?? internalTab;
  const setActiveTab = (tab: AdminTab) => {
    setInternalTab(tab);
    onTabChange?.(tab);
  };
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [overview, setOverview] = useState<AdminOverviewStats | null>(null);
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [logs, setLogs] = useState<AdminActivityLogItem[]>([]);
  const [transactions, setTransactions] = useState<AdminTransactionItem[]>([]);

  // Filters
  const [userSearch, setUserSearch] = useState('');
  const [logSearch, setLogSearch] = useState('');
  const [logFilter, setLogFilter] = useState<'ALL' | 'FLAGGED' | 'AUTH' | 'DOCUMENTS' | 'PAYMENTS' | 'ADMIN'>('ALL');
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<AdminUserSummary | null>(null);
  const [isDeletingUser, setIsDeletingUser] = useState(false);

  // Backup & Restore state
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [backupFile, setBackupFile] = useState<File | null>(null);
  const [restorePassword, setRestorePassword] = useState('');
  const [showRestorePassword, setShowRestorePassword] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [restoreResult, setRestoreResult] = useState<AdminRestoreResult | null>(null);

  const loadAllAdminData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [ov, uList, lList, tList] = await Promise.all([
        adminApi.getOverview(),
        adminApi.getUsers(),
        adminApi.getActivityLogs(),
        adminApi.getTransactions(),
      ]);
      setOverview(ov);
      setUsers(uList);
      setLogs(lList);
      setTransactions(tList);
    } catch (err: any) {
      setError(err?.message || 'Failed to load Admin Console data.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAllAdminData();
  }, [loadAllAdminData]);

  const handlePlanChange = async (user: AdminUserSummary, nextPlan: SubscriptionPlanCode) => {
    if (user.planCode === nextPlan) return;
    setUpdatingUserId(user.id);
    try {
      const updated = await adminApi.updateUserPlan(user.id, nextPlan);
      setUsers((prev) =>
        prev.map((u) =>
          u.id === user.id
            ? {
                ...u,
                planCode: updated.planCode,
                storageQuotaBytes: updated.storageQuotaBytes,
              }
            : u
        )
      );
      onNotify(`Updated ${user.fullName} to ${nextPlan.toUpperCase()} plan.`);
      const [ov, lList] = await Promise.all([adminApi.getOverview(), adminApi.getActivityLogs()]);
      setOverview(ov);
      setLogs(lList);
    } catch (err: any) {
      onNotify(err?.message || 'Failed to update storage plan.');
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!confirmDeleteUser) return;
    setIsDeletingUser(true);
    try {
      await adminApi.deleteUser(confirmDeleteUser.id);
      setUsers((prev) => prev.filter((u) => u.id !== confirmDeleteUser.id));
      onNotify(`Removed student account ${confirmDeleteUser.studentId}.`);
      setConfirmDeleteUser(null);
      await loadAllAdminData();
    } catch (err: any) {
      onNotify(err?.message || 'Failed to delete user.');
    } finally {
      setIsDeletingUser(false);
    }
  };

  const handleDownloadBackup = async () => {
    setIsBackingUp(true);
    try {
      const res = await adminApi.downloadBackup();
      onNotify(`Encrypted database backup downloaded (${res.fileName}).`);
      const lList = await adminApi.getActivityLogs();
      setLogs(lList);
    } catch (err: any) {
      onNotify(err?.message || 'Failed to generate encrypted backup.');
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleRestoreDatabase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!backupFile) {
      setRestoreError('Please choose a .vhbackup file first.');
      return;
    }
    if (!restorePassword) {
      setRestoreError('Please enter your administrator password to confirm restore.');
      return;
    }

    setRestoreError(null);
    setRestoreResult(null);
    setIsRestoring(true);
    try {
      const result = await adminApi.restoreBackup(backupFile, restorePassword);
      setRestoreResult(result);
      setBackupFile(null);
      setRestorePassword('');
      setShowRestorePassword(false);
      onNotify('Database restored successfully from verified backup!');
      await loadAllAdminData();
    } catch (err: any) {
      setRestoreError(err?.message || 'Failed to restore database.');
    } finally {
      setIsRestoring(false);
    }
  };

  const handleExportLogsCsv = () => {
    const headers = ['Timestamp', 'Status', 'Action', 'Student ID', 'Email', 'Details', 'IP Address'];
    const rows = filteredLogs.map((l) => [
      l.timestamp,
      l.status,
      l.action,
      l.userStudentId || '',
      l.userEmail || '',
      `"${(l.details || '').replace(/"/g, '""')}"`,
      l.ipAddress,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `vaulthub-admin-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const filteredUsers = users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.fullName.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.studentId.toLowerCase().includes(q) ||
      u.degreeProgram.toLowerCase().includes(q)
    );
  });

  const filteredLogs = logs.filter((l) => {
    if (logFilter === 'FLAGGED' && l.status !== 'FLAGGED') return false;
    if (
      logFilter === 'AUTH' &&
      !['USER_REGISTER', 'USER_LOGIN', 'USER_LOGOUT', 'LOGIN_FAILED', 'PASSWORD_RESET_REQUESTED', 'PASSWORD_RESET_COMPLETED'].includes(l.action)
    )
      return false;
    if (
      logFilter === 'DOCUMENTS' &&
      !['DOCUMENT_UPLOAD', 'DOCUMENT_DOWNLOAD', 'DOCUMENT_DECRYPT', 'DOCUMENT_DELETE', 'DOCUMENT_PREVIEW'].includes(l.action)
    )
      return false;
    if (
      logFilter === 'PAYMENTS' &&
      !['PAYMENT_INITIATED', 'PAYMENT_SUCCESS', 'PAYMENT_FAILED', 'SUBSCRIPTION_UPGRADE'].includes(l.action)
    )
      return false;
    if (
      logFilter === 'ADMIN' &&
      ![
        'ADMIN_PLAN_UPDATE',
        'ADMIN_USER_DELETE',
        'ADMIN_UNAUTHORIZED_ACCESS',
        'ADMIN_DB_BACKUP',
        'ADMIN_DB_RESTORE',
      ].includes(l.action)
    )
      return false;

    const q = logSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      l.action.toLowerCase().includes(q) ||
      l.details.toLowerCase().includes(q) ||
      (l.userEmail || '').toLowerCase().includes(q) ||
      (l.userStudentId || '').toLowerCase().includes(q) ||
      l.ipAddress.toLowerCase().includes(q)
    );
  });

  const flaggedRecentLogs = logs.filter((l) => l.status === 'FLAGGED').slice(0, 6);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-[11px] font-bold uppercase tracking-wider mb-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>RBAC Administrator Console</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            System Oversight & Security Monitoring
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage student quotas, monitor security audit trails, and verify payment transactions.
          </p>
        </div>

        <button
          type="button"
          onClick={loadAllAdminData}
          disabled={isLoading}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl shadow-2xs transition-colors cursor-pointer disabled:opacity-50 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh Data</span>
        </button>
      </div>

      {/* Zero Document Access Privacy Notice */}
      <div className="bg-indigo-50/80 border border-indigo-200/80 rounded-2xl px-4 py-3 flex items-start gap-3 text-xs text-indigo-900">
        <Lock className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold">Least-Privilege Privacy Boundary:</span> Administrators can monitor user accounts, storage usage, payment records, and audit logs, but{' '}
          <span className="font-semibold">cannot view, download, or decrypt any student&apos;s private AES-256-GCM documents</span> or password credentials.
        </div>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: 'overview' as AdminTab, label: 'Overview', icon: ShieldCheck },
          { id: 'users' as AdminTab, label: `Users & Storage (${users.length})`, icon: Users },
          { id: 'activity' as AdminTab, label: `Security Audit Logs (${logs.length})`, icon: Activity },
          { id: 'transactions' as AdminTab, label: `Payments (${transactions.length})`, icon: CreditCard },
          { id: 'backup' as AdminTab, label: 'Backup & Restore', icon: Database },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                active
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && overview && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Registered Students</span>
                <Users className="w-4 h-4 text-indigo-600" />
              </div>
              <div className="text-2xl font-bold text-slate-900">{overview.totalStudents}</div>
              <div className="text-[11px] text-slate-500">
                Free: {overview.planBreakdown.free} · Std: {overview.planBreakdown.standard} · Pro: {overview.planBreakdown.pro}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Encrypted Documents</span>
                <FileLock2 className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-2xl font-bold text-slate-900">{overview.totalDocuments}</div>
              <div className="text-[11px] text-slate-500">
                AES-256-GCM + SHA-256 verified
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Vault Storage Used</span>
                <HardDrive className="w-4 h-4 text-sky-600" />
              </div>
              <div className="text-2xl font-bold text-slate-900">
                {formatBytes(overview.totalStorageUsedBytes)}
              </div>
              <div className="text-[11px] text-slate-500">
                of {formatBytes(overview.totalStorageQuotaBytes)} total allocated
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Flagged Security Events</span>
                <AlertTriangle className="w-4 h-4 text-rose-600" />
              </div>
              <div className="text-2xl font-bold text-rose-600">{overview.flaggedEventsCount}</div>
              <div className="text-[11px] text-slate-500">
                Paid Upgrades: {overview.totalPaidTransactions} (₱{(overview.totalPaidRevenueCentavos / 100).toFixed(2)})
              </div>
            </div>
          </div>

          {/* Recent Flagged Security Events */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                <h2 className="text-sm font-bold text-slate-900">Recent Flagged Security Events</h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setLogFilter('FLAGGED');
                  setActiveTab('activity');
                }}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
              >
                View all logs →
              </button>
            </div>
            {flaggedRecentLogs.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No flagged security events recorded.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {flaggedRecentLogs.map((log) => (
                  <div key={log.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 font-mono text-[10px] font-bold">
                          {log.action}
                        </span>
                        <span className="font-semibold text-slate-800">
                          {log.userStudentId || log.userEmail || 'System'}
                        </span>
                      </div>
                      <p className="text-slate-600">{log.details}</p>
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono shrink-0 text-right">
                      <div>{log.ipAddress}</div>
                      <div>{formatDate(log.timestamp)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: USERS & STORAGE */}
      {activeTab === 'users' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-slate-900">Registered Accounts & Storage Quotas</h2>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search student, ID, or email..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold tracking-wider">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Files</th>
                  <th className="px-4 py-3">Storage Usage</th>
                  <th className="px-4 py-3">Plan / Quota</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.map((u) => {
                  const pct = Math.min(100, Math.round((u.usedBytes / Math.max(1, u.storageQuotaBytes)) * 100));
                  const isSelf = u.id === currentAdminId;
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{u.fullName}</div>
                        <div className="text-[11px] text-slate-500 font-mono">{u.studentId} · {u.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            u.role === 'admin'
                              ? 'bg-indigo-100 text-indigo-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700">
                        {u.role === 'admin' ? <span className="text-slate-400">—</span> : u.documentCount}
                      </td>
                      <td className="px-4 py-3 min-w-[160px]">
                        {u.role === 'admin' ? (
                          <span className="text-[11px] text-slate-400 italic">No personal vault</span>
                        ) : (
                          <>
                            <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                              <span>{formatBytes(u.usedBytes)}</span>
                              <span>{formatBytes(u.storageQuotaBytes)}</span>
                            </div>
                            <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${pct > 85 ? 'bg-rose-500' : 'bg-indigo-600'}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {u.role === 'admin' ? (
                          <span className="inline-flex px-2.5 py-1 rounded-lg bg-slate-100 text-slate-500 text-[11px] font-medium">
                            N/A (System Role)
                          </span>
                        ) : (
                          <select
                            value={u.planCode}
                            disabled={updatingUserId === u.id}
                            onChange={(e) => handlePlanChange(u, e.target.value as SubscriptionPlanCode)}
                            className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500 disabled:opacity-50 cursor-pointer"
                          >
                            <option value="free">Free (500 MB)</option>
                            <option value="standard">Standard (2 GB)</option>
                            <option value="pro">Pro (5 GB)</option>
                          </select>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {u.role === 'admin' || isSelf ? (
                          <span className="text-[11px] text-slate-400 italic">Protected</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteUser(u)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remove</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: SECURITY AUDIT LOGS */}
      {activeTab === 'activity' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
          <div className="p-4 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(['ALL', 'FLAGGED', 'AUTH', 'DOCUMENTS', 'PAYMENTS', 'ADMIN'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setLogFilter(f)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    logFilter === f
                      ? f === 'FLAGGED'
                        ? 'bg-rose-600 text-white'
                        : 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Filter by action, student, IP..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-indigo-500"
                />
              </div>
              <button
                type="button"
                onClick={handleExportLogsCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl cursor-pointer shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold tracking-wider">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Details</th>
                  <th className="px-4 py-3">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogs.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 whitespace-nowrap text-[11px] font-mono text-slate-500">
                      {formatDate(l.timestamp)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          l.status === 'FLAGGED'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {l.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] font-semibold text-slate-800 whitespace-nowrap">
                      {l.action}
                    </td>
                    <td className="px-4 py-3 text-[11px] text-slate-600 whitespace-nowrap">
                      {l.userStudentId || l.userEmail || '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-700 max-w-md">{l.details}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {l.ipAddress}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: PAYMENT TRANSACTIONS */}
      {activeTab === 'transactions' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
          <div className="p-4 border-b border-slate-100">
            <h2 className="text-sm font-bold text-slate-900">Xendit Test Mode Transactions (All Students)</h2>
          </div>

          {transactions.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No payment transactions recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Reference</th>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Plan</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transactions.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 font-mono text-[11px] font-semibold text-slate-800">
                        {t.referenceNumber}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-800">{t.userFullName || '—'}</div>
                        <div className="text-[11px] text-slate-500 font-mono">{t.userStudentId || t.userEmail || ''}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{t.planName}</td>
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                        ₱{(t.amountCentavos / 100).toFixed(2)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            t.status === 'PAID'
                              ? 'bg-emerald-100 text-emerald-700'
                              : t.status === 'PENDING'
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {t.status === 'PAID' ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : t.status === 'PENDING' ? (
                            <Clock className="w-3 h-3" />
                          ) : (
                            <XCircle className="w-3 h-3" />
                          )}
                          {t.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[11px] font-mono text-slate-500">
                        {formatDate(t.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: ENCRYPTED BACKUP & RESTORE */}
      {activeTab === 'backup' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Card 1: Create Encrypted Backup */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-2xs space-y-5 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center">
                    <Database className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Encrypted Database Backup</h2>
                    <p className="text-xs text-slate-500">
                      Export all 7 PostgreSQL tables into a tamper-evident archive
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold uppercase shrink-0">
                  AES-256-GCM
                </span>
              </div>

              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-4 space-y-2 text-xs text-slate-600">
                <p className="font-semibold text-slate-800">Included Tables (Strict FK Snapshot):</p>
                <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px] text-slate-700">
                  <span>• users</span>
                  <span>• vault_documents</span>
                  <span>• activity_logs</span>
                  <span>• subscription_plans</span>
                  <span>• user_subscriptions</span>
                  <span>• payment_transactions</span>
                  <span>• password_reset_tokens</span>
                </div>
                <p className="text-[11px] text-slate-500 pt-1">
                  Wrapped with AES-256-GCM authentication tag + SHA-256 checksum so any modification to the <span className="font-mono">.vhbackup</span> file is detected on restore.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={isBackingUp}
              onClick={handleDownloadBackup}
              className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold text-xs sm:text-sm rounded-xl shadow-xs transition-all cursor-pointer inline-flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              <span>{isBackingUp ? 'Encrypting & Exporting...' : 'Download Encrypted Backup (.vhbackup)'}</span>
            </button>
          </div>

          {/* Card 2: Restore Database */}
          <div className="bg-white border border-rose-200/80 rounded-2xl p-6 shadow-2xs space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-rose-50 border border-rose-100 text-rose-600 flex items-center justify-center">
                <Upload className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">Restore Database from Backup</h2>
                <p className="text-xs text-slate-500">
                  Atomically restores all tables after verifying integrity &amp; admin password
                </p>
              </div>
            </div>

            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                <strong>Destructive Action:</strong> Restoring replaces current PostgreSQL records with the backup snapshot inside an atomic transaction (automatically rolls back if any error occurs).
              </span>
            </div>

            {restoreError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-start gap-2">
                <XCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{restoreError}</span>
              </div>
            )}

            {restoreResult && (
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 space-y-1.5">
                <div className="flex items-center gap-1.5 font-bold text-emerald-700">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{restoreResult.detail}</span>
                </div>
                <div className="text-[11px] font-mono text-emerald-800">
                  Restored: {restoreResult.counts.users} users · {restoreResult.counts.vaultDocuments} documents · {restoreResult.counts.activityLogs} logs · {restoreResult.counts.paymentTransactions} transactions
                </div>
              </div>
            )}

            <form onSubmit={handleRestoreDatabase} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Encrypted Backup File (.vhbackup)
                </label>
                <input
                  type="file"
                  accept=".vhbackup,.json"
                  disabled={isRestoring}
                  onChange={(e) => {
                    setBackupFile(e.target.files?.[0] || null);
                    setRestoreError(null);
                  }}
                  className="w-full text-xs text-slate-700 file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200 border border-slate-200 rounded-xl p-1.5 bg-slate-50 cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Administrator Password (Required)
                </label>
                <div className="relative">
                  <input
                    type={showRestorePassword ? 'text' : 'password'}
                    required
                    disabled={isRestoring}
                    placeholder="Enter administrator password to confirm"
                    value={restorePassword}
                    onChange={(e) => {
                      setRestorePassword(e.target.value);
                      if (restoreError) setRestoreError(null);
                    }}
                    className="w-full px-3.5 py-2.5 pr-10 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-rose-500 font-mono"
                  />
                  <button
                    type="button"
                    disabled={isRestoring}
                    onClick={() => setShowRestorePassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                    title={showRestorePassword ? 'Hide password' : 'Show password'}
                  >
                    {showRestorePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isRestoring || !backupFile || !restorePassword}
                className="w-full py-3 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-xs sm:text-sm rounded-xl shadow-xs transition-all cursor-pointer inline-flex items-center justify-center gap-2"
              >
                <Lock className="w-4 h-4" />
                <span>{isRestoring ? 'Verifying & Restoring...' : 'Verify & Restore Database'}</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Delete Student Confirmation Modal */}
      {confirmDeleteUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="w-12 h-12 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <div className="text-center space-y-1">
              <h3 className="text-base font-bold text-slate-900">Remove Student Account?</h3>
              <p className="text-xs text-slate-500">
                Permanently remove <strong className="text-slate-800">{confirmDeleteUser.fullName}</strong> ({confirmDeleteUser.studentId}) and all {confirmDeleteUser.documentCount} encrypted document(s)? This cannot be undone.
              </p>
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                disabled={isDeletingUser}
                onClick={() => setConfirmDeleteUser(null)}
                className="flex-1 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingUser}
                onClick={handleConfirmDeleteUser}
                className="flex-1 py-2.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 rounded-xl cursor-pointer"
              >
                {isDeletingUser ? 'Removing...' : 'Remove Account'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
