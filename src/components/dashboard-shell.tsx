'use client';

import React, { useState } from 'react';
import { AlertTriangle, Building2, LogOut, Settings, Shield } from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { useHotelData } from '@/context/hotel-data-context';
import { ROLE_LABELS } from '@/types/hotel';
import { SystemSettingsDialog } from '@/components/admin/system-settings-dialog';
import { LoginScreen } from '@/components/auth/login-screen';
import { MonthlyCalendar } from '@/components/calendar/monthly-calendar';
import { DayDrawer } from '@/components/day-drawer/day-drawer';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export function DashboardShell() {
  const { user, loading, permissions, signOut } = useAuth();
  const { dataLoading, dataError } = useHotelData();

  const [currentMonthDate, setCurrentMonthDate] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 text-sm text-slate-600">
        Loading Hotel Operations Dashboard...
      </div>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  return (
    <div className="min-h-screen bg-slate-100/80">
      {/* Top App Header */}
      <header className="sticky top-0 z-30 border-b bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-3 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                Hotel Operations &amp; P&amp;L Calendar
              </h1>
              <p className="text-xs text-slate-500">
                Real-Time Daily Financial Ledger, Rooms, Events &amp; Updates (LKR)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-lg border bg-slate-50 px-3 py-1.5 text-xs">
              <Shield className="h-3.5 w-3.5 text-blue-600" />
              <span className="font-semibold text-slate-800">{user.name}</span>
              <Badge variant="secondary">{ROLE_LABELS[user.role]}</Badge>
            </div>

            {permissions.canAccessSystemSettings && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSettingsOpen(true)}
              >
                <Settings className="h-4 w-4" />
                System Settings
              </Button>
            )}

            <Button variant="ghost" size="sm" onClick={signOut}>
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Sign Out</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content: Full-Screen Monthly Calendar */}
      <main className="mx-auto max-w-[1440px] space-y-4 px-3 py-4 sm:px-6 sm:py-6">
        {dataError && (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <div>
              <AlertTitle>Firestore Permissions Notice</AlertTitle>
              <AlertDescription>{dataError}</AlertDescription>
            </div>
          </Alert>
        )}
        {dataLoading ? (
          <div className="rounded-xl border bg-white p-8 text-center text-sm text-slate-500">
            Syncing real-time Firestore collections...
          </div>
        ) : (
          <MonthlyCalendar
            currentMonthDate={currentMonthDate}
            onMonthChange={setCurrentMonthDate}
            onSelectDate={setSelectedDate}
          />
        )}
      </main>

      {/* 5-Slide Day Drawer / Modal */}
      <DayDrawer
        selectedDate={selectedDate}
        onClose={() => setSelectedDate(null)}
      />

      {/* System Admin Settings Dialog */}
      <SystemSettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
      />
    </div>
  );
}
