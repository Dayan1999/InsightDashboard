'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BedDouble,
  CheckCircle2,
  ClipboardList,
  Clock,
  Lock,
  ShieldAlert,
  Star,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { useHotelData } from '@/context/hotel-data-context';
import {
  computeDailyLedgerFromTransactions,
  createEmptyDailySummary,
} from '@/lib/summary-utils';
import {
  approveDailySummary,
  recalculateDailySummary,
} from '@/lib/firebase/operations';
import { formatLKR, formatTimestamp } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export function SlideSummary({ dateKey }: { dateKey: string }) {
  const { user, permissions } = useAuth();
  const {
    dailySummaries,
    functions,
    reservations,
    rooms,
    transactions,
    updates,
  } = useHotelData();
  const [approving, setApproving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const summary = dailySummaries[dateKey] ?? createEmptyDailySummary(dateKey);
  const approvalStatus = summary.approvalStatus;
  const canSeeTotals = permissions.canViewSummaryTotals(approvalStatus);

  const confirmedEvents = useMemo(
    () =>
      functions.filter(
        (fn) => fn.eventDate === dateKey && fn.status === 'Confirmed'
      ),
    [functions, dateKey]
  );

  const occupancyStats = useMemo(() => {
    const total = rooms.length;
    const occupied = rooms.filter((r) => r.status === 'Occupied').length;
    const pct = total > 0 ? Math.round((occupied / total) * 100) : 0;
    return { total, occupied, pct };
  }, [rooms]);

  const dayTransactions = useMemo(
    () => transactions.filter((tx) => tx.date === dateKey),
    [transactions, dateKey]
  );

  const liveLedger = useMemo(
    () => computeDailyLedgerFromTransactions(dayTransactions),
    [dayTransactions]
  );

  const summaryOutOfSync =
    summary.totalIncome !== liveLedger.totalIncome ||
    summary.totalExpenses !== liveLedger.totalExpenses ||
    summary.salesRoom !== liveLedger.salesRoom ||
    summary.salesRestaurant !== liveLedger.salesRestaurant ||
    summary.salesPub !== liveLedger.salesPub ||
    summary.salesEvent !== liveLedger.salesEvent;

  const closingPettyCash = summary.openingPettyCash - liveLedger.totalPettyCashSpent;
  const netCashInHand =
    summary.openingPettyCash +
    liveLedger.cashSalesTotal +
    liveLedger.totalAdvancesCash -
    liveLedger.totalPettyCashSpent;
  const netProfitLoss = liveLedger.totalIncome - liveLedger.totalExpenses;

  const handleApprove = async () => {
    if (!user) return;
    setApproving(true);
    setError(null);
    try {
      if (summaryOutOfSync) {
        await recalculateDailySummary(dateKey);
      }
      await approveDailySummary(dateKey, {
        name: user.name,
        email: user.email,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval failed.');
    } finally {
      setApproving(false);
    }
  };

  const handleSyncSummary = async () => {
    setApproving(true);
    setError(null);
    try {
      await recalculateDailySummary(dateKey);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sync failed.');
    } finally {
      setApproving(false);
    }
  };

  const restaurantPaymentBreakdown = useMemo(() => {
    let cash = 0;
    let card = 0;
    let bank = 0;
    for (const tx of dayTransactions) {
      if (tx.category !== 'sale_restaurant') continue;
      if (tx.paymentMethod === 'Cash') cash += tx.amount;
      else if (tx.paymentMethod === 'Card') card += tx.amount;
      else if (tx.paymentMethod === 'Bank Transfer') bank += tx.amount;
    }
    return { cash, card, bank };
  }, [dayTransactions]);

  const financialContributors = useMemo(() => {
    const map = new Map<
      string,
      { name: string; email?: string; count: number; lastTime: string }
    >();

    for (const tx of dayTransactions) {
      const key = `${tx.createdBy}|${tx.createdByEmail || ''}`;
      const existing = map.get(key);
      const timeStr = formatTimestamp(tx.createdAt);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, {
          name: tx.createdBy,
          email: tx.createdByEmail,
          count: 1,
          lastTime: timeStr,
        });
      }
    }

    if (summary.openingFloatUpdatedBy) {
      const key = `${summary.openingFloatUpdatedBy}|${summary.openingFloatUpdatedByEmail || ''}`;
      if (!map.has(key)) {
        map.set(key, {
          name: summary.openingFloatUpdatedBy,
          email: summary.openingFloatUpdatedByEmail,
          count: 1,
          lastTime: formatTimestamp(summary.openingFloatUpdatedAt),
        });
      }
    }

    return Array.from(map.values());
  }, [dayTransactions, summary]);

  const operationalEntries = useMemo(() => {
    const rows: Array<{
      id: string;
      section: string;
      detail: string;
      actorName: string;
      actorEmail?: string;
      time: string;
    }> = [];

    for (const upd of updates) {
      if (upd.date !== dateKey) continue;
      rows.push({
        id: `upd-add-${upd.id}`,
        section: 'Daily Update (Added)',
        detail: upd.task,
        actorName: upd.createdBy || 'Staff',
        actorEmail: upd.createdByEmail,
        time: formatTimestamp(upd.createdAt),
      });
      if (upd.isCompleted && upd.completedBy) {
        rows.push({
          id: `upd-done-${upd.id}`,
          section: 'Daily Update (Completed)',
          detail: upd.task,
          actorName: upd.completedBy,
          actorEmail: upd.completedByEmail,
          time: formatTimestamp(upd.completedAt),
        });
      }
    }

    for (const fn of functions) {
      if (fn.eventDate !== dateKey) continue;
      rows.push({
        id: `fn-${fn.id}`,
        section: 'Function',
        detail: `${fn.name} (${fn.venueName} • ${fn.timeSlot})`,
        actorName: fn.createdBy,
        actorEmail: fn.createdByEmail,
        time: formatTimestamp(fn.createdAt),
      });
      if (fn.status === 'Cancelled' && fn.cancelledBy) {
        rows.push({
          id: `fn-cancel-${fn.id}`,
          section: 'Function (Cancelled)',
          detail: fn.name,
          actorName: fn.cancelledBy,
          actorEmail: fn.cancelledByEmail,
          time: formatTimestamp(fn.cancelledAt),
        });
      }
    }

    for (const res of reservations) {
      if (res.checkIn !== dateKey) continue;
      rows.push({
        id: `res-${res.id}`,
        section: 'Room Reservation',
        detail: `Room #${res.roomNumber} — ${res.guestName} (${res.status})`,
        actorName: res.updatedBy || res.createdBy || 'Staff',
        actorEmail: res.updatedByEmail || res.createdByEmail,
        time: formatTimestamp(res.updatedAt || res.createdAt),
      });
    }

    for (const rm of rooms) {
      if (!rm.statusUpdatedBy) continue;
      rows.push({
        id: `rm-${rm.id}`,
        section: 'Room Status',
        detail: `Room #${rm.roomNumber} → ${rm.status}`,
        actorName: rm.statusUpdatedBy,
        actorEmail: rm.statusUpdatedByEmail,
        time: formatTimestamp(rm.statusUpdatedAt),
      });
    }

    return rows;
  }, [updates, functions, reservations, rooms, dateKey]);

  return (
    <div className="space-y-5">
      {/* Top Approval Status Banner */}
      <div
        className={cn(
          'flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between',
          approvalStatus === 'approved'
            ? 'border-emerald-300 bg-emerald-50'
            : approvalStatus === 'reapproval_needed'
              ? 'border-rose-300 bg-rose-50'
              : 'border-amber-300 bg-amber-50'
        )}
      >
        <div className="flex items-start gap-3">
          {approvalStatus === 'approved' ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
          ) : approvalStatus === 'reapproval_needed' ? (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />
          ) : (
            <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          )}
          <div>
            <h4 className="text-sm font-bold text-slate-900">
              {approvalStatus === 'approved'
                ? 'Day Summary Approved & Published'
                : approvalStatus === 'reapproval_needed'
                  ? 'Re-approval Needed — Financial Entry Modified After Approval'
                  : 'Pending Hotel Manager End-of-Day Approval'}
            </h4>
            <p className="text-xs text-slate-700">
              {approvalStatus === 'approved'
                ? `Approved by ${summary.approvedBy ?? 'Manager'}${summary.approvedByEmail ? ` (${summary.approvedByEmail})` : ''} at ${formatTimestamp(summary.approvedAt)}`
                : approvalStatus === 'reapproval_needed'
                  ? 'A ledger entry was added or changed after manager sign-off. Head Office visibility is paused until re-approved.'
                  : 'Head Office cannot view P&L totals for this date until the Hotel Manager approves and publishes.'}
            </p>
          </div>
        </div>

        {permissions.canApproveDay && (
          <Button
            onClick={handleApprove}
            disabled={approving || approvalStatus === 'approved'}
            className={cn(
              'shrink-0',
              approvalStatus === 'approved'
                ? 'bg-emerald-700 text-white'
                : 'bg-slate-900 text-white hover:bg-slate-800'
            )}
          >
            <Lock className="h-4 w-4" />
            {approving
              ? 'Publishing...'
              : approvalStatus === 'approved'
                ? 'Approved & Published'
                : approvalStatus === 'reapproval_needed'
                  ? 'Re-approve & Publish Summary'
                  : 'Approve & Publish Day Summary'}
          </Button>
        )}
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {summaryOutOfSync && permissions.canApproveDay && (
        <Alert variant="warning">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <div>
              <AlertTitle>Stored Summary Differs From Live Transactions</AlertTitle>
              <AlertDescription>
                Showing live totals from current transactions. Click Sync to update the stored Firestore summary document.
              </AlertDescription>
            </div>
            <Button
              size="sm"
              variant="outline"
              disabled={approving}
              onClick={handleSyncSummary}
            >
              Sync Stored Summary
            </Button>
          </div>
        </Alert>
      )}

      {/* Post-Approval Change Log Alert */}
      {summary.changeLogs && summary.changeLogs.length > 0 && canSeeTotals && (
        <Alert variant="warning">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <div>
            <AlertTitle>Post-Approval Modification Audit Log</AlertTitle>
            <AlertDescription>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
                {summary.changeLogs.map((log, i) => (
                  <li key={`${log.timestamp}-${i}`}>
                    <span className="font-semibold">
                      {log.actor}
                      {log.actorEmail ? ` (${log.actorEmail})` : ''}:
                    </span>{' '}
                    {log.description} ({new Date(log.timestamp).toLocaleString()})
                  </li>
                ))}
              </ul>
            </AlertDescription>
          </div>
        </Alert>
      )}

      {/* Role Gate for Slide 1 Sales Totals */}
      {!canSeeTotals ? (
        <Card className="border-slate-300 bg-slate-50">
          <CardContent className="flex flex-col items-center justify-center py-10 text-center">
            <ShieldAlert className="mb-3 h-10 w-10 text-amber-600" />
            <h3 className="text-base font-bold text-slate-900">
              {user?.role === 'front_office'
                ? 'Restricted — Awaiting Manager Approval'
                : 'Waiting for Hotel Manager End-of-Day Approval'}
            </h3>
            <p className="mt-1 max-w-md text-xs sm:text-sm text-slate-600">
              {user?.role === 'front_office'
                ? 'Front Office staff cannot view approved sales totals or daily P&L figures on Slide 1. Use Slides 2–5 to enter daily operations.'
                : 'This date has not been approved and published by the Hotel Manager yet. Sales totals and P&L will appear here once approved.'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* KPI Top Row */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="border-emerald-200 bg-emerald-50/40">
              <CardHeader className="pb-2">
                <CardDescription>Total Revenue</CardDescription>
                <CardTitle className="text-xl text-emerald-700">
                  {formatLKR(liveLedger.totalIncome)}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-600">
                Restaurant + Pub + Events + Rooms
              </CardContent>
            </Card>

            <Card className="border-rose-200 bg-rose-50/40">
              <CardHeader className="pb-2">
                <CardDescription>Total Expenses</CardDescription>
                <CardTitle className="text-xl text-rose-700">
                  {formatLKR(liveLedger.totalExpenses)}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-600">
                Petty Cash ({formatLKR(liveLedger.totalPettyCashSpent)}) + Credit (
                {formatLKR(liveLedger.totalCreditExpenses)})
              </CardContent>
            </Card>

            <Card
              className={cn(
                netProfitLoss >= 0
                  ? 'border-emerald-300 bg-emerald-50/60'
                  : 'border-rose-300 bg-rose-50/60'
              )}
            >
              <CardHeader className="pb-2">
                <CardDescription>Net Profit / Loss</CardDescription>
                <CardTitle
                  className={cn(
                    'text-xl',
                    netProfitLoss >= 0 ? 'text-emerald-800' : 'text-rose-800'
                  )}
                >
                  {formatLKR(netProfitLoss)}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-600">
                {netProfitLoss > 0
                  ? 'Profitable Day'
                  : netProfitLoss < 0
                    ? 'Operating Loss'
                    : 'Break-even'}
              </CardContent>
            </Card>

            <Card className="border-blue-200 bg-blue-50/40">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-1">
                  <Wallet className="h-3.5 w-3.5" />
                  Net Cash in Hand
                </CardDescription>
                <CardTitle className="text-xl text-blue-800">
                  {formatLKR(netCashInHand)}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-600">
                Closing Petty Float: {formatLKR(closingPettyCash)}
              </CardContent>
            </Card>
          </div>

          {/* Department Breakdown & Cash Drawer Details */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Department Revenue Breakdown</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 text-sm">
                <div className="border-b pb-2">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Restaurant Sales</span>
                    <span className="font-semibold">{formatLKR(liveLedger.salesRestaurant)}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-slate-500">
                    <span>Cash: {formatLKR(restaurantPaymentBreakdown.cash)}</span>
                    <span>Card: {formatLKR(restaurantPaymentBreakdown.card)}</span>
                    <span>Bank Transfer: {formatLKR(restaurantPaymentBreakdown.bank)}</span>
                  </div>
                </div>
                <div className="flex items-center justify-between border-b pb-2">
                  <span className="text-slate-600">Pub &amp; Bar Sales</span>
                  <span className="font-semibold">{formatLKR(liveLedger.salesPub)}</span>
                </div>
                <div className="flex items-center justify-between border-b pb-2">
                  <span className="text-slate-600">Event / Banquet Sales</span>
                  <span className="font-semibold">{formatLKR(liveLedger.salesEvent)}</span>
                </div>
                <div className="flex items-center justify-between border-b pb-2">
                  <span className="text-slate-600">Room Revenue</span>
                  <span className="font-semibold">{formatLKR(liveLedger.salesRoom)}</span>
                </div>
                <div className="flex items-center justify-between pt-1 font-bold text-slate-900">
                  <span>Total Daily Income</span>
                  <span className="text-emerald-700">{formatLKR(liveLedger.totalIncome)}</span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Cash Float &amp; Advances</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 text-sm">
                <div className="flex items-center justify-between border-b pb-2">
                  <span className="text-slate-600">Opening Petty Cash Float</span>
                  <span className="font-semibold">{formatLKR(summary.openingPettyCash)}</span>
                </div>
                <div className="flex items-center justify-between border-b pb-2">
                  <span className="text-slate-600">Petty Cash Spent</span>
                  <span className="font-semibold text-rose-700">
                    -{formatLKR(liveLedger.totalPettyCashSpent)}
                  </span>
                </div>
                <div className="flex items-center justify-between border-b pb-2">
                  <span className="text-slate-600">Cash Sales + Cash Advances</span>
                  <span className="font-semibold text-emerald-700">
                    {formatLKR(liveLedger.cashSalesTotal + liveLedger.totalAdvancesCash)}
                  </span>
                </div>
                <div className="flex items-center justify-between border-b pb-2">
                  <span className="text-slate-600">Advances (Bank / Card)</span>
                  <span className="font-semibold">{formatLKR(liveLedger.totalAdvancesBankCard)}</span>
                </div>
                <div className="flex items-center justify-between pt-1 font-bold text-slate-900">
                  <span>Net Cash in Hand</span>
                  <span className="text-blue-700">{formatLKR(netCashInHand)}</span>
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      )}

      {/* Operational Snapshot (Visible to all roles) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BedDouble className="h-4 w-4 text-blue-600" />
              Live Room Occupancy
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-2xl font-bold text-slate-900">{occupancyStats.pct}%</p>
                <p className="text-xs text-slate-500">
                  {occupancyStats.occupied} of {occupancyStats.total} rooms occupied
                </p>
              </div>
              <div className="h-3 w-40 overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full bg-blue-600 transition-all"
                  style={{ width: `${occupancyStats.pct}%` }}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
              Confirmed Functions ({confirmedEvents.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {confirmedEvents.length === 0 ? (
              <p className="text-xs text-slate-500">No confirmed events scheduled for {dateKey}.</p>
            ) : (
              <div className="space-y-2">
                {confirmedEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-bold text-slate-900">{ev.name}</p>
                      <p className="text-slate-600">
                        {ev.eventType} • {ev.venueName} • {ev.timeSlot} ({ev.pax} Pax)
                      </p>
                    </div>
                    <Badge variant="warning">Confirmed</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* End-of-Day Financial & Operational Audit Trail */}
      {canSeeTotals && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-emerald-600" />
              End-of-Day Financial Data Entry Audit ({dayTransactions.length} entries)
            </CardTitle>
            <CardDescription>
              User accounts and timestamps for all financial entries recorded on {dateKey}.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {summary.openingFloatUpdatedBy && (
              <div className="rounded-lg border border-blue-200 bg-blue-50/60 px-3 py-2 text-xs text-slate-700">
                <span className="font-semibold">Opening Petty Cash Float:</span>{' '}
                {formatLKR(summary.openingPettyCash)} • Entered by{' '}
                <span className="font-semibold">{summary.openingFloatUpdatedBy}</span>
                {summary.openingFloatUpdatedByEmail
                  ? ` (${summary.openingFloatUpdatedByEmail})`
                  : ''}{' '}
                at {formatTimestamp(summary.openingFloatUpdatedAt)}
              </div>
            )}

            {financialContributors.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {financialContributors.map((c) => (
                  <Badge
                    key={`${c.name}-${c.email || ''}`}
                    variant="secondary"
                    className="px-3 py-1 text-xs"
                  >
                    {c.name}
                    {c.email ? ` (${c.email})` : ''} — {c.count}{' '}
                    {c.count === 1 ? 'entry' : 'entries'}
                  </Badge>
                ))}
              </div>
            )}

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Category</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Method</TableHead>
                  <TableHead>Entered By (Account)</TableHead>
                  <TableHead>Time</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {dayTransactions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-slate-400">
                      No financial entries recorded on {dateKey}.
                    </TableCell>
                  </TableRow>
                ) : (
                  dayTransactions.map((tx) => (
                    <TableRow key={tx.id}>
                      <TableCell className="font-medium uppercase text-xs">
                        {tx.category.replace('_', ' ')}
                      </TableCell>
                      <TableCell className="font-semibold">
                        {formatLKR(tx.amount)}
                      </TableCell>
                      <TableCell>{tx.paymentMethod}</TableCell>
                      <TableCell className="text-xs">
                        <div className="font-medium text-slate-800">{tx.createdBy}</div>
                        {tx.createdByEmail && (
                          <div className="text-[11px] text-slate-500">
                            {tx.createdByEmail}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap text-slate-600">
                        {formatTimestamp(tx.createdAt)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-blue-600" />
            Operational &amp; Other Data Activity ({operationalEntries.length})
          </CardTitle>
          <CardDescription>
            User accounts and timestamps for Updates, Functions, Reservations, and Room Status changes.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Section</TableHead>
                <TableHead>Record / Action</TableHead>
                <TableHead>Entered By (Account)</TableHead>
                <TableHead>Time</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {operationalEntries.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-slate-400">
                    No operational entries recorded for {dateKey}.
                  </TableCell>
                </TableRow>
              ) : (
                operationalEntries.map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell>
                      <Badge variant="outline">{entry.section}</Badge>
                    </TableCell>
                    <TableCell className="font-medium">{entry.detail}</TableCell>
                    <TableCell className="text-xs">
                      <div className="font-medium text-slate-800">{entry.actorName}</div>
                      {entry.actorEmail && (
                        <div className="text-[11px] text-slate-500">
                          {entry.actorEmail}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs whitespace-nowrap text-slate-600">
                      {entry.time}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
