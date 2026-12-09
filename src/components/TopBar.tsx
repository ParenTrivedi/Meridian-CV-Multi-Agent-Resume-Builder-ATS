import { FileDown, Loader2, Menu, Printer, X } from 'lucide-react';

export type WorkspaceTab =
  | 'builder'
  | 'jobs'
  | 'tracker'
  | 'inspector'
  | 'agents'
  | 'cover-letter'
  | 'career-hub';

interface TopBarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onExportPdf: () => void;
  onExportDocx: () => void;
  exportingDocx?: boolean;
  dueRemindersCount?: number;
  mobileMenuOpen: boolean;
  onToggleMobileMenu: () => void;
}

const NAV_ITEMS: { id: WorkspaceTab; label: string }[] = [
  { id: 'builder', label: 'Builder' },
  { id: 'jobs', label: 'Job Matches' },
  { id: 'tracker', label: 'Tracker' },
  { id: 'inspector', label: 'ATS Inspector' },
  { id: 'agents', label: 'Agent Studio' },
  { id: 'cover-letter', label: 'Cover Letter' },
  { id: 'career-hub', label: 'Career Hub' },
];

export function TopBar({
  activeTab,
  onSelectTab,
  onExportPdf,
  onExportDocx,
  exportingDocx,
  dueRemindersCount = 0,
  mobileMenuOpen,
  onToggleMobileMenu,
}: TopBarProps) {
  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onToggleMobileMenu}
            aria-label={mobileMenuOpen ? 'Close workspace sidebar' : 'Open workspace sidebar'}
            aria-expanded={mobileMenuOpen}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600 lg:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              onSelectTab('builder');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            Meridian CV
          </a>
        </div>

        <nav aria-label="Primary views" className="hidden lg:flex items-center gap-5 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            const showCount = item.id === 'tracker' && dueRemindersCount > 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
                  active ? 'text-blue-700 font-semibold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{item.label}</span>
                {showCount && (
                  <span className="ml-1.5 font-mono text-[11px] font-bold text-amber-700 tabular-nums">
                    ({dueRemindersCount})
                  </span>
                )}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[13px] h-0.5 bg-blue-700"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onExportDocx}
            disabled={exportingDocx}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            {exportingDocx ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-700" aria-hidden="true" />
            ) : (
              <FileDown className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
            )}
            <span>Export DOCX</span>
          </button>

          <button
            type="button"
            onClick={onExportPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      <nav
        aria-label="Mobile views"
        className="flex items-center gap-1 overflow-x-auto border-t border-slate-100 px-4 py-1.5 lg:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                active ? 'bg-slate-100 text-blue-700 font-semibold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
              {item.id === 'tracker' && dueRemindersCount > 0 ? ` (${dueRemindersCount})` : ''}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
