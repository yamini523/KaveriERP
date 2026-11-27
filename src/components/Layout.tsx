import React, { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart3,
  Bell,
  Boxes,
  Calculator,
  ClipboardCheck,
  Database,
  Factory,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  ReceiptIndianRupee,
  ShoppingBag,
  ShoppingCart,
  Wallet,
  X,
} from 'lucide-react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatRole } from '../utils/formatters';
import type { UserRole } from '../types/erp';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, roles: ['ADMIN', 'OWNER', 'PRODUCTION_SUPERVISOR', 'SALESMAN'] },
  { to: '/sales', label: 'Sales Orders', icon: ShoppingBag, roles: ['ADMIN', 'OWNER', 'SALESMAN'] },
  { to: '/invoicing', label: 'GST Invoicing', icon: ReceiptIndianRupee, roles: ['ADMIN', 'OWNER', 'SALESMAN'] },
  { to: '/payments', label: 'Payments & Ageing', icon: Wallet, roles: ['ADMIN', 'OWNER'] },
  { to: '/purchases', label: 'Purchases', icon: ShoppingCart, roles: ['ADMIN', 'OWNER', 'PRODUCTION_SUPERVISOR'] },
  { to: '/inventory', label: 'Inventory & Ledger', icon: Boxes, roles: ['ADMIN', 'OWNER', 'PRODUCTION_SUPERVISOR'] },
  { to: '/production', label: 'BOM & Production', icon: Factory, roles: ['ADMIN', 'OWNER', 'PRODUCTION_SUPERVISOR'] },
  { to: '/costing', label: 'Batch Costing', icon: Calculator, roles: ['ADMIN', 'OWNER', 'PRODUCTION_SUPERVISOR'] },
  { to: '/masters', label: 'Master Data', icon: Database, roles: ['ADMIN', 'OWNER', 'PRODUCTION_SUPERVISOR', 'SALESMAN'] },
  { to: '/reports', label: 'Reports & Exports', icon: FileSpreadsheet, roles: ['ADMIN', 'OWNER', 'PRODUCTION_SUPERVISOR'] },
  { to: '/audit', label: 'Audit Trail', icon: History, roles: ['ADMIN', 'OWNER'] },
  { to: '/benchmark', label: 'Benchmark Suite', icon: ClipboardCheck, roles: ['ADMIN'] },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => user && item.roles.includes(user.role));
  const currentTitle = visibleNav.find((n) => n.to === location.pathname)?.label || 'Workspace';

  const { data: summary } = useQuery({
    queryKey: ['dashboard-summary-header'],
    queryFn: async () => (await apiClient.get('/dashboard/summary/')).data,
    refetchInterval: 30000,
    enabled: Boolean(user),
  });

  const alerts: Array<{ title: string; detail: string; to: string }> = [];
  if (summary?.kpis?.pending_orders > 0) {
    alerts.push({
      title: `${summary.kpis.pending_orders} Pending Sales Order(s)`,
      detail: 'Awaiting stock verification & Admin approval',
      to: '/sales',
    });
  }
  if (summary?.kpis?.flagged_production_runs > 0 || summary?.kpis?.variance_flagged_runs > 0) {
    const cnt = summary.kpis.flagged_production_runs || summary.kpis.variance_flagged_runs;
    alerts.push({
      title: `${cnt} Variance-Flagged Production Run(s)`,
      detail: 'Yield or material variance exceeded 3% tolerance',
      to: '/production',
    });
  }
  if (summary?.kpis?.low_stock_count > 0) {
    alerts.push({
      title: `${summary.kpis.low_stock_count} Low-Stock Reorder Alert(s)`,
      detail: 'Material or finished-good balance is at or below reorder threshold',
      to: '/inventory',
    });
  }

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900 print:block print:bg-white">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-slate-900 text-slate-100 border-r border-slate-800 print:hidden no-print">
        <div className="h-16 px-5 flex items-center border-b border-slate-800">
          <Link to="/" className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
            KaveriERP
          </Link>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-amber-700 text-white'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
        <div className="p-4 border-t border-slate-800 text-xs text-slate-400">
          <a
            href="/api/v1/docs/"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-2 text-slate-300 hover:text-white transition-colors"
          >
            <BarChart3 className="w-4 h-4 shrink-0" />
            <span>OpenAPI / Swagger Docs</span>
          </a>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex print:hidden no-print">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-64 max-w-full bg-slate-900 text-slate-100 flex flex-col z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800">
              <span className="font-display text-lg font-bold text-white">KaveriERP</span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white"
                aria-label="Close navigation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors ${
                        isActive ? 'bg-amber-700 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30 print:hidden no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 rounded-md border border-slate-200"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline">Kaveri Traditional Foods</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h1 className="font-display font-semibold text-slate-900 truncate">{currentTitle}</h1>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            {/* Real ERP Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                className="relative p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                aria-label="Operational alerts"
              >
                <Bell className="w-5 h-5" />
                {alerts.length > 0 && (
                  <span className="absolute top-1 right-1 px-1 min-w-[16px] h-4 text-[10px] font-semibold bg-amber-700 text-white rounded flex items-center justify-center tabular-nums">
                    {alerts.length}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-lg shadow-lg z-40 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900">Operational Alerts</span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-slate-500 hover:text-slate-800"
                    >
                      Close
                    </button>
                  </div>
                  {alerts.length === 0 ? (
                    <div className="p-4 text-sm text-slate-500">No pending operational exceptions.</div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {alerts.map((al, i) => (
                        <Link
                          key={i}
                          to={al.to}
                          onClick={() => setNotifOpen(false)}
                          className="block px-4 py-3 hover:bg-slate-50 transition-colors"
                        >
                          <div className="text-sm font-medium text-slate-900">{al.title}</div>
                          <div className="text-xs text-slate-500 mt-0.5">{al.detail}</div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="hidden sm:flex items-center gap-2 text-sm text-slate-700 border-l border-slate-200 pl-4">
              <span className="font-medium text-slate-900 whitespace-nowrap">{user?.full_name}</span>
              <span className="text-slate-300">·</span>
              <span className="text-slate-500 whitespace-nowrap">{user?.role_display || formatRole(user?.role)}</span>
            </div>

            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 lg:p-8 max-w-[1440px] w-full mx-auto print:p-0 print:max-w-none">{children}</main>
      </div>
    </div>
  );
}
