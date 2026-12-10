import { FileWarning, Users } from 'lucide-react';
import { useId, useState } from 'react';
import { AdminLogsTab } from '@/components/admin/AdminLogsTab';
import { AdminUsersTab } from '@/components/admin/AdminUsersTab';
import { useI18n } from '@/hooks/useI18n';

type AdminTabKey = 'users' | 'logs';

export function AdminPage() {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<AdminTabKey>('users');
  const usersTabId = useId();
  const logsTabId = useId();
  const usersPanelId = useId();
  const logsPanelId = useId();

  const tabs: {
    key: AdminTabKey;
    id: string;
    panelId: string;
    label: string;
    icon: typeof Users;
  }[] = [
    {
      key: 'users',
      id: usersTabId,
      panelId: usersPanelId,
      label: t.admin.tabs.users,
      icon: Users,
    },
    {
      key: 'logs',
      id: logsTabId,
      panelId: logsPanelId,
      label: t.admin.tabs.logs,
      icon: FileWarning,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {t.admin.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t.admin.subtitle}</p>
      </div>

      <div
        role="tablist"
        aria-label={t.admin.tabs.listAria}
        className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-2xs dark:border-slate-800 dark:bg-obsidian-900"
      >
        {tabs.map(tab => {
          const Icon = tab.icon;
          const selected = activeTab === tab.key;
          const stateClass = selected
            ? 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-obsidian-800 dark:hover:text-slate-100';

          return (
            <button
              key={tab.key}
              id={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={tab.panelId}
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${stateClass}`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'users' ? (
        <div role="tabpanel" id={usersPanelId} aria-labelledby={usersTabId}>
          <AdminUsersTab />
        </div>
      ) : (
        <div role="tabpanel" id={logsPanelId} aria-labelledby={logsTabId}>
          <AdminLogsTab />
        </div>
      )}
    </div>
  );
}
