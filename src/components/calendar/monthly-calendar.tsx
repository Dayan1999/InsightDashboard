'use client';

import React, { useMemo } from 'react';
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  Star,
} from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { useHotelData } from '@/context/hotel-data-context';
import { formatLKR, getTodayKey, toDateKey } from '@/lib/format';
import { computeDailyLedgerFromTransactions } from '@/lib/summary-utils';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import type { DailySummary, HotelFunction, Transaction } from '@/types/hotel';

interface MonthlyCalendarProps {
  currentMonthDate: Date;
  onMonthChange: (nextDate: Date) => void;
  onSelectDate: (dateKey: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function MonthlyCalendar({
  currentMonthDate,
  onMonthChange,
  onSelectDate,
}: MonthlyCalendarProps) {
  const { user, permissions } = useAuth();
  const { dailySummaries, functions, transactions } = useHotelData();
  const todayKey = getTodayKey();

  const year = currentMonthDate.getFullYear();
  const month = currentMonthDate.getMonth();

  const calendarDays = useMemo(() => {
    const firstOfMonth = new Date(year, month, 1);
    const startOffset = firstOfMonth.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: Array<{ dateKey: string; dayNumber: number; inCurrentMonth: boolean }> = [];

    for (let i = startOffset - 1; i >= 0; i--) {
      const d = new Date(year, month, -i);
      cells.push({
        dateKey: toDateKey(d),
        dayNumber: d.getDate(),
        inCurrentMonth: false,
      });
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(year, month, day);
      cells.push({
        dateKey: toDateKey(d),
        dayNumber: day,
        inCurrentMonth: true,
      });
    }

    const trailing = (7 - (cells.length % 7)) % 7;
    for (let i = 1; i <= trailing; i++) {
      const d = new Date(year, month + 1, i);
      cells.push({
        dateKey: toDateKey(d),
        dayNumber: d.getDate(),
        inCurrentMonth: false,
      });
    }

    return cells;
  }, [year, month]);

  const functionsByDate = useMemo(() => {
    const map: Record<string, HotelFunction[]> = {};
    for (const fn of functions) {
      if (fn.status !== 'Confirmed') continue;
      if (!map[fn.eventDate]) map[fn.eventDate] = [];
      map[fn.eventDate].push(fn);
    }
    return map;
  }, [functions]);

  const liveTotalsByDate = useMemo(() => {
    const grouped: Record<string, Transaction[]> = {};
    for (const tx of transactions) {
      if (!grouped[tx.date]) grouped[tx.date] = [];
      grouped[tx.date].push(tx);
    }
    const totals: Record<string, { income: number; expenses: number }> = {};
    for (const [dateKey, list] of Object.entries(grouped)) {
      const computed = computeDailyLedgerFromTransactions(list);
      totals[dateKey] = {
        income: computed.totalIncome,
        expenses: computed.totalExpenses,
      };
    }
    return totals;
  }, [transactions]);

  const monthlyTotals = useMemo(() => {
    const prefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
    let income = 0;
    let expenses = 0;
    let approvedDays = 0;
    let eventCount = 0;

    const allDateKeys = new Set([
      ...Object.keys(dailySummaries),
      ...Object.keys(liveTotalsByDate),
    ]);

    for (const dateKey of allDateKeys) {
      if (!dateKey.startsWith(prefix)) continue;
      const sum = dailySummaries[dateKey];
      const approvalStatus = sum?.approvalStatus ?? 'pending';
      if (permissions.canViewSummaryTotals(approvalStatus)) {
        const dayTotals = liveTotalsByDate[dateKey];
        if (dayTotals) {
          income += dayTotals.income;
          expenses += dayTotals.expenses;
        }
      }
      if (sum?.approvalStatus === 'approved') approvedDays++;
    }

    for (const [dateKey, list] of Object.entries(functionsByDate)) {
      if (dateKey.startsWith(prefix)) {
        eventCount += list.length;
      }
    }

    return {
      income,
      expenses,
      net: income - expenses,
      approvedDays,
      eventCount,
    };
  }, [year, month, dailySummaries, liveTotalsByDate, functionsByDate, permissions]);

  const goPrevMonth = () => onMonthChange(new Date(year, month - 1, 1));
  const goNextMonth = () => onMonthChange(new Date(year, month + 1, 1));
  const goToday = () => {
    const now = new Date();
    onMonthChange(new Date(now.getFullYear(), now.getMonth(), 1));
  };

  const yearOptions = [year - 2, year - 1, year, year + 1, year + 2];

  return (
    <div className="space-y-4">
      {/* Month Controls & KPI Summary Bar */}
      <div className="flex flex-col gap-3 rounded-xl border bg-white p-3 shadow-sm sm:p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" onClick={goPrevMonth} aria-label="Previous month">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="sm" onClick={goToday}>
              <CalendarIcon className="h-3.5 w-3.5" />
              Today
            </Button>
            <Button variant="outline" size="icon" onClick={goNextMonth} aria-label="Next month">
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <Select
              aria-label="Select month"
              value={String(month)}
              onChange={(e) => onMonthChange(new Date(year, Number(e.target.value), 1))}
              className="w-36 font-semibold"
            >
              {MONTHS.map((label, idx) => (
                <option key={label} value={idx}>
                  {label}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Select year"
              value={String(year)}
              onChange={(e) => onMonthChange(new Date(Number(e.target.value), month, 1))}
              className="w-24 font-semibold"
            >
              {yearOptions.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {/* Monthly Totals Strip */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-lg border bg-slate-50 px-3 py-1.5">
            <p className="text-[11px] font-medium text-slate-500">
              {user?.role === 'head_office' ? 'Approved Income' : 'Month Income'}
            </p>
            <p className="text-xs font-bold text-emerald-700 sm:text-sm">
              {user?.role === 'front_office' ? 'Restricted' : formatLKR(monthlyTotals.income)}
            </p>
          </div>
          <div className="rounded-lg border bg-slate-50 px-3 py-1.5">
            <p className="text-[11px] font-medium text-slate-500">
              {user?.role === 'head_office' ? 'Approved Expenses' : 'Month Expenses'}
            </p>
            <p className="text-xs font-bold text-rose-700 sm:text-sm">
              {user?.role === 'front_office' ? 'Restricted' : formatLKR(monthlyTotals.expenses)}
            </p>
          </div>
          <div className="rounded-lg border bg-slate-50 px-3 py-1.5">
            <p className="text-[11px] font-medium text-slate-500">Net P&amp;L</p>
            <p
              className={cn(
                'text-xs font-bold sm:text-sm',
                monthlyTotals.net >= 0 ? 'text-emerald-700' : 'text-rose-700'
              )}
            >
              {user?.role === 'front_office' ? 'Restricted' : formatLKR(monthlyTotals.net)}
            </p>
          </div>
          <div className="rounded-lg border bg-amber-50 px-3 py-1.5">
            <p className="text-[11px] font-medium text-amber-800">Confirmed Events</p>
            <p className="text-xs font-bold text-amber-900 sm:text-sm">
              ★ {monthlyTotals.eventCount} ({monthlyTotals.approvedDays} Approved)
            </p>
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-3 px-1 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded border border-emerald-500 bg-emerald-500/20" />
          Profit
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded border border-rose-500 bg-rose-500/20" />
          Loss
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded border border-amber-500 bg-amber-500/20" />
          Break-even
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded border border-slate-300 bg-slate-100" />
          Future / Unapproved
        </span>
        <span className="inline-flex items-center gap-1 font-medium text-amber-700">
          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
          Confirmed Function
        </span>
      </div>

      {/* Calendar Grid */}
      <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
        <div className="grid grid-cols-7 border-b bg-slate-100/80 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-600 sm:text-xs">
          {WEEKDAYS.map((day) => (
            <div key={day} className="py-2.5">
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-px bg-slate-200">
          {calendarDays.map(({ dateKey, dayNumber, inCurrentMonth }) => {
            const summary: DailySummary | undefined = dailySummaries[dateKey];
            const dayTotals = liveTotalsByDate[dateKey];
            const dayFunctions = functionsByDate[dateKey] ?? [];
            const isToday = dateKey === todayKey;
            const isFuture = dateKey > todayKey;
            const approvalStatus = summary?.approvalStatus ?? 'pending';

            const income = dayTotals?.income ?? 0;
            const expenses = dayTotals?.expenses ?? 0;
            const net = income - expenses;
            const hasActivity = income > 0 || expenses > 0;
            const canSeeFinancials =
              (Boolean(summary) || hasActivity) &&
              permissions.canViewSummaryTotals(approvalStatus);

            let cellTone = 'bg-slate-50/70 border-slate-200';
            if (isFuture || !canSeeFinancials || !hasActivity) {
              cellTone = 'bg-slate-50/90 border-slate-200';
            } else if (income > expenses) {
              cellTone = 'bg-emerald-500/15 border-emerald-500';
            } else if (expenses > income) {
              cellTone = 'bg-rose-500/15 border-rose-500';
            } else if (income === expenses && income > 0) {
              cellTone = 'bg-amber-500/15 border-amber-500';
            }

            return (
              <button
                key={dateKey}
                type="button"
                onClick={() => onSelectDate(dateKey)}
                className={cn(
                  'group relative flex min-h-[104px] flex-col justify-between border-2 p-1.5 text-left transition-all hover:z-10 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:min-h-[136px] sm:p-2.5',
                  cellTone,
                  !inCurrentMonth && 'opacity-45',
                  isToday && 'ring-2 ring-blue-600 ring-inset'
                )}
              >
                {/* Top Row: Date Number & Approval Badge */}
                <div className="flex w-full items-start justify-between gap-1">
                  <span
                    className={cn(
                      'inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold sm:h-7 sm:w-7 sm:text-sm',
                      isToday
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-800 group-hover:bg-white/80'
                    )}
                  >
                    {dayNumber}
                  </span>

                  {summary && (
                    <span className="shrink-0">
                      {approvalStatus === 'approved' ? (
                        <Badge variant="success" className="px-1.5 py-0 text-[10px]">
                          <Lock className="h-2.5 w-2.5" />
                          <span className="hidden md:inline">Approved</span>
                        </Badge>
                      ) : approvalStatus === 'reapproval_needed' ? (
                        <Badge variant="destructive" className="px-1.5 py-0 text-[10px]">
                          <AlertTriangle className="h-2.5 w-2.5" />
                          <span className="hidden md:inline">Re-approve</span>
                        </Badge>
                      ) : (
                        <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
                          <Clock className="h-2.5 w-2.5" />
                          <span className="hidden md:inline">Pending</span>
                        </Badge>
                      )}
                    </span>
                  )}
                </div>

                {/* Middle: Confirmed Function Highlight Badge */}
                {dayFunctions.length > 0 && (
                  <div className="my-1 flex items-center gap-1 rounded-md border border-amber-400 bg-amber-300/40 px-1.5 py-0.5 text-[10px] font-bold text-amber-950 shadow-sm sm:text-[11px]">
                    <Star className="h-3 w-3 shrink-0 fill-amber-500 text-amber-600" />
                    <span className="truncate">
                      {dayFunctions.length === 1
                        ? `${dayFunctions[0].eventType} - ${dayFunctions[0].venueName}`
                        : `${dayFunctions.length} Events`}
                    </span>
                  </div>
                )}

                {/* Bottom: Daily Financial Snapshot */}
                <div className="mt-auto w-full space-y-0.5 text-[10px] sm:text-[11px]">
                  {user?.role === 'front_office' ? (
                    <div className="rounded bg-white/70 px-1.5 py-0.5 text-center font-medium text-slate-500">
                      <span className="hidden sm:inline">Restricted</span>
                      <span className="sm:hidden">Ops</span>
                    </div>
                  ) : user?.role === 'head_office' && approvalStatus !== 'approved' ? (
                    <div className="rounded bg-white/70 px-1.5 py-0.5 text-center font-medium text-slate-500">
                      <span className="hidden sm:inline">Pending Manager Approval</span>
                      <span className="sm:hidden">Pending</span>
                    </div>
                  ) : summary && canSeeFinancials ? (
                    <div className="space-y-0.5 rounded bg-white/75 p-1 backdrop-blur-sm">
                      <div className="hidden justify-between sm:flex">
                        <span className="text-slate-500">In:</span>
                        <span className="font-semibold text-emerald-700">
                          {formatLKR(income)}
                        </span>
                      </div>
                      <div className="hidden justify-between sm:flex">
                        <span className="text-slate-500">Out:</span>
                        <span className="font-semibold text-rose-700">
                          {formatLKR(expenses)}
                        </span>
                      </div>
                      <div className="flex justify-between border-t border-slate-200/80 pt-0.5">
                        <span className="hidden font-medium text-slate-600 sm:inline">Net:</span>
                        <span
                          className={cn(
                            'w-full truncate text-right font-bold sm:w-auto',
                            net > 0
                              ? 'text-emerald-800'
                              : net < 0
                                ? 'text-rose-800'
                                : 'text-amber-800'
                          )}
                        >
                          {formatLKR(net)}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="text-[10px] text-slate-400">No entries</div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
