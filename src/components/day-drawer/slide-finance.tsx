'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Trash2, Wallet } from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { useHotelData } from '@/context/hotel-data-context';
import { createEmptyDailySummary } from '@/lib/summary-utils';
import {
  deleteTransaction,
  recordTransaction,
  toggleCreditExpenseSettled,
  updateOpeningPettyCash,
} from '@/lib/firebase/operations';
import { formatLKR, formatTimestamp } from '@/lib/format';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { PaymentMethod, RoomStatus, RoomType, Transaction } from '@/types/hotel';

export function SlideFinance({ dateKey }: { dateKey: string }) {
  const { user, permissions } = useAuth();
  const {
    dailySummaries,
    expenseCategories,
    functions,
    reservations,
    rooms,
    transactions,
  } = useHotelData();

  const activeExpenseCategories = useMemo(
    () => expenseCategories.filter((c) => c.isActive),
    [expenseCategories]
  );

  const summary = dailySummaries[dateKey] ?? createEmptyDailySummary(dateKey);
  const isUnapprovedForAudit =
    permissions.isReadOnlyAudit && summary.approvalStatus !== 'approved';
  const readOnly = !permissions.canMutateOperations;

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Opening Petty Cash float state
  const [openingFloatInput, setOpeningFloatInput] = useState(
    String(summary.openingPettyCash || '')
  );

  useEffect(() => {
    setOpeningFloatInput(
      summary.openingPettyCash ? String(summary.openingPettyCash) : ''
    );
  }, [dateKey, summary.openingPettyCash]);

  // Petty Cash form
  const [pcAmount, setPcAmount] = useState('');
  const [pcReason, setPcReason] = useState('');
  const [pcHandover, setPcHandover] = useState('');
  const [pcCategory, setPcCategory] = useState('');

  useEffect(() => {
    if (!pcCategory && activeExpenseCategories.length > 0) {
      setPcCategory(activeExpenseCategories[0].name);
    }
  }, [activeExpenseCategories, pcCategory]);

  // Credit Expense form
  const [crSupplier, setCrSupplier] = useState('');
  const [crProduct, setCrProduct] = useState('');
  const [crAmount, setCrAmount] = useState('');
  const [crDueDate, setCrDueDate] = useState(dateKey);
  const [crSettled, setCrSettled] = useState(false);

  // Advance form (searchable dropdown)
  const [advSearch, setAdvSearch] = useState('');
  const [advSelectedKey, setAdvSelectedKey] = useState('');
  const [advAmount, setAdvAmount] = useState('');
  const [advMethod, setAdvMethod] = useState<PaymentMethod>('Cash');

  // Restaurant Sale categorized inputs (Cash, Card, Bank Transfer)
  const [restCashAmount, setRestCashAmount] = useState('');
  const [restCardAmount, setRestCardAmount] = useState('');
  const [restBankAmount, setRestBankAmount] = useState('');

  // Other Sales forms
  const [pubAmount, setPubAmount] = useState('');
  const [pubMethod, setPubMethod] = useState<PaymentMethod>('Cash');

  const [evFunctionId, setEvFunctionId] = useState('');
  const [evAmount, setEvAmount] = useState('');
  const [evMethod, setEvMethod] = useState<PaymentMethod>('Bank Transfer');

  const [rmType, setRmType] = useState<RoomType>('Double');
  const [rmNumber, setRmNumber] = useState('');
  const [rmGuest, setRmGuest] = useState('');
  const [rmPax, setRmPax] = useState('2');
  const [rmStatus, setRmStatus] = useState<RoomStatus>('Occupied');
  const [rmAmount, setRmAmount] = useState('');
  const [rmMethod, setRmMethod] = useState<PaymentMethod>('Card');

  const dayTransactions = useMemo(
    () => transactions.filter((tx) => tx.date === dateKey),
    [transactions, dateKey]
  );

  const pettyCashList = dayTransactions.filter((t) => t.category === 'petty_cash');
  const creditExpenseList = dayTransactions.filter((t) => t.category === 'credit_expense');
  const advanceList = dayTransactions.filter((t) => t.category === 'advance');
  const restaurantSalesList = dayTransactions.filter(
    (t) => t.category === 'sale_restaurant'
  );
  const salesList = dayTransactions.filter((t) => t.category.startsWith('sale_'));

  const restaurantBreakdown = useMemo(() => {
    let cash = 0;
    let card = 0;
    let bank = 0;
    for (const tx of restaurantSalesList) {
      if (tx.paymentMethod === 'Cash') cash += tx.amount;
      else if (tx.paymentMethod === 'Card') card += tx.amount;
      else if (tx.paymentMethod === 'Bank Transfer') bank += tx.amount;
    }
    return { cash, card, bank, total: cash + card + bank };
  }, [restaurantSalesList]);

  const confirmedFunctions = useMemo(
    () => functions.filter((fn) => fn.status === 'Confirmed'),
    [functions]
  );

  const advanceTargets = useMemo(() => {
    const fnOptions = confirmedFunctions.map((fn) => ({
      key: `function:${fn.id}`,
      bookingType: 'function' as const,
      id: fn.id,
      label: `[Function] ${fn.name} (${fn.eventDate} • ${fn.venueName})`,
      name: fn.name,
      total: fn.totalPackageAmount,
      paid: fn.advancePaid,
      remaining: Math.max(0, fn.totalPackageAmount - fn.advancePaid),
    }));

    const resOptions = reservations.map((res) => ({
      key: `room:${res.id}`,
      bookingType: 'room' as const,
      id: res.id,
      label: `[Room ${res.roomNumber}] ${res.guestName} (${res.checkIn} → ${res.checkOut})`,
      name: `Room ${res.roomNumber} - ${res.guestName}`,
      total: res.totalAmount,
      paid: res.advancePaid,
      remaining: Math.max(0, res.totalAmount - res.advancePaid),
    }));

    const all = [...fnOptions, ...resOptions];
    const q = advSearch.trim().toLowerCase();
    return q ? all.filter((item) => item.label.toLowerCase().includes(q)) : all;
  }, [confirmedFunctions, reservations, advSearch]);

  const selectedAdvanceTarget = advanceTargets.find((t) => t.key === advSelectedKey);

  const livePettyCashSpent = useMemo(
    () => pettyCashList.reduce((sum, tx) => sum + tx.amount, 0),
    [pettyCashList]
  );

  const closingPettyCash = summary.openingPettyCash - livePettyCashSpent;

  const runAction = async (fn: () => Promise<void>) => {
    setError(null);
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operation failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveOpeningFloat = () =>
    runAction(async () => {
      await updateOpeningPettyCash(
        dateKey,
        Number(openingFloatInput || 0),
        { name: user?.name || 'Staff', email: user?.email }
      );
    });

  const handleAddPettyCash = (e: React.FormEvent) => {
    e.preventDefault();
    runAction(async () => {
      if (!pcCategory) {
        throw new Error(
          'Please select an expense category (add categories in System Settings → Expense Categories).'
        );
      }
      const actor = { name: user?.name || 'Staff', email: user?.email };
      await recordTransaction(
        {
          date: dateKey,
          createdBy: actor.name,
          createdByEmail: actor.email,
          category: 'petty_cash',
          amount: Number(pcAmount),
          paymentMethod: 'Cash',
          reason: pcReason.trim(),
          handoverTo: pcHandover.trim(),
          expenseCategory: pcCategory,
        },
        actor
      );
      setPcAmount('');
      setPcReason('');
      setPcHandover('');
    });
  };

  const handleAddCreditExpense = (e: React.FormEvent) => {
    e.preventDefault();
    runAction(async () => {
      const actor = { name: user?.name || 'Staff', email: user?.email };
      await recordTransaction(
        {
          date: dateKey,
          createdBy: actor.name,
          createdByEmail: actor.email,
          category: 'credit_expense',
          amount: Number(crAmount),
          paymentMethod: 'Credit',
          supplier: crSupplier.trim(),
          product: crProduct.trim(),
          dueDate: crDueDate,
          isSettled: crSettled,
        },
        actor
      );
      setCrSupplier('');
      setCrProduct('');
      setCrAmount('');
      setCrSettled(false);
    });
  };

  const handleAddAdvance = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAdvanceTarget) {
      setError('Please select a Function or Room Reservation.');
      return;
    }
    runAction(async () => {
      const actor = { name: user?.name || 'Staff', email: user?.email };
      await recordTransaction(
        {
          date: dateKey,
          createdBy: actor.name,
          createdByEmail: actor.email,
          category: 'advance',
          amount: Number(advAmount),
          paymentMethod: advMethod,
          bookingType: selectedAdvanceTarget.bookingType,
          referenceId: selectedAdvanceTarget.id,
          referenceName: selectedAdvanceTarget.name,
        },
        actor
      );
      setAdvAmount('');
    });
  };

  const handleAddRestaurantSale = (e: React.FormEvent) => {
    e.preventDefault();
    runAction(async () => {
      const cashVal = Number(restCashAmount || 0);
      const cardVal = Number(restCardAmount || 0);
      const bankVal = Number(restBankAmount || 0);

      if (cashVal <= 0 && cardVal <= 0 && bankVal <= 0) {
        throw new Error(
          'Enter an amount greater than 0.00 in Cash, Card, or Bank Transfer.'
        );
      }

      const actor = { name: user?.name || 'Staff', email: user?.email };
      const entries: Array<{ method: PaymentMethod; amount: number }> = [];
      if (cashVal > 0) entries.push({ method: 'Cash', amount: cashVal });
      if (cardVal > 0) entries.push({ method: 'Card', amount: cardVal });
      if (bankVal > 0) entries.push({ method: 'Bank Transfer', amount: bankVal });

      for (const entry of entries) {
        await recordTransaction(
          {
            date: dateKey,
            createdBy: actor.name,
            createdByEmail: actor.email,
            category: 'sale_restaurant',
            amount: entry.amount,
            paymentMethod: entry.method,
          },
          actor
        );
      }

      setRestCashAmount('');
      setRestCardAmount('');
      setRestBankAmount('');
    });
  };

  const handleAddSale = (
    e: React.FormEvent,
    type: 'pub' | 'event' | 'room'
  ) => {
    e.preventDefault();
    runAction(async () => {
      const actor = { name: user?.name || 'Staff', email: user?.email };
      if (type === 'pub') {
        await recordTransaction(
          {
            date: dateKey,
            createdBy: actor.name,
            createdByEmail: actor.email,
            category: 'sale_pub',
            amount: Number(pubAmount),
            paymentMethod: pubMethod,
          },
          actor
        );
        setPubAmount('');
      } else if (type === 'event') {
        const fn = confirmedFunctions.find((f) => f.id === evFunctionId);
        if (!fn) throw new Error('Select a confirmed function.');
        await recordTransaction(
          {
            date: dateKey,
            createdBy: actor.name,
            createdByEmail: actor.email,
            category: 'sale_event',
            amount: Number(evAmount),
            paymentMethod: evMethod,
            functionId: fn.id,
            eventName: fn.name,
          },
          actor
        );
        setEvAmount('');
      } else if (type === 'room') {
        await recordTransaction(
          {
            date: dateKey,
            createdBy: actor.name,
            createdByEmail: actor.email,
            category: 'sale_room',
            amount: Number(rmAmount),
            paymentMethod: rmMethod,
            roomType: rmType,
            roomNumber: rmNumber.trim(),
            guestName: rmGuest.trim(),
            pax: Number(rmPax || 1),
            roomStatus: rmStatus,
          },
          actor
        );
        setRmAmount('');
        setRmGuest('');
      }
    });
  };

  const renderDeleteButton = (tx: Transaction) => {
    if (!permissions.canDeleteFinancialOrOps) return null;
    return (
      <Button
        size="icon"
        variant="ghost"
        className="h-7 w-7 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
        onClick={() =>
          runAction(() =>
            deleteTransaction(tx, {
              name: user?.name || 'Staff',
              email: user?.email,
            })
          )
        }
        aria-label="Delete entry"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </Button>
    );
  };

  return (
    <div className="space-y-4">
      {isUnapprovedForAudit && (
        <Alert variant="warning">
          <AlertDescription className="flex items-center gap-2">
            <Badge variant="warning">Unapproved</Badge>
            <span>
              Head Office Read-Only Audit View: This date is not yet approved by the Hotel Manager.
            </span>
          </AlertDescription>
        </Alert>
      )}

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <Tabs defaultValue="expenses">
        <TabsList className="w-full justify-start">
          <TabsTrigger value="expenses">Expenses (Petty &amp; Credit)</TabsTrigger>
          <TabsTrigger value="advance">Advances</TabsTrigger>
          <TabsTrigger value="restaurant_sale">Restaurant Sale</TabsTrigger>
          <TabsTrigger value="sales">Sales (Pub / Event / Room)</TabsTrigger>
        </TabsList>

        {/* (i) EXPENSES */}
        <TabsContent value="expenses" className="space-y-4">
          {/* Petty Cash Float Bar */}
          <Card className="border-blue-200 bg-blue-50/40">
            <CardContent className="flex flex-col gap-3 pt-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex flex-wrap items-end gap-2">
                <div className="space-y-1">
                  <Label htmlFor="opening-float">Opening Petty Cash Float (LKR)</Label>
                  <Input
                    id="opening-float"
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={readOnly || busy}
                    value={openingFloatInput}
                    onChange={(e) => setOpeningFloatInput(e.target.value)}
                    placeholder="50000.00"
                    className="w-44 bg-white"
                  />
                </div>
                {!readOnly && (
                  <Button size="sm" onClick={handleSaveOpeningFloat} disabled={busy}>
                    Save Float
                  </Button>
                )}
              </div>

              <div className="flex flex-wrap gap-4 text-xs sm:text-sm">
                <div>
                  <span className="text-slate-500">Spent: </span>
                  <span className="font-bold text-rose-700">
                    {formatLKR(livePettyCashSpent)}
                  </span>
                </div>
                <div>
                  <span className="flex items-center gap-1 text-slate-500">
                    <Wallet className="h-3.5 w-3.5" />
                    Live Closing Cash:
                  </span>
                  <span className="font-bold text-blue-800">{formatLKR(closingPettyCash)}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Petty Cash Entry */}
            <Card>
              <CardHeader>
                <CardTitle>Petty Cash Expense</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {!readOnly && (
                  <form onSubmit={handleAddPettyCash} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label>Amount (LKR)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={pcAmount}
                        onChange={(e) => setPcAmount(e.target.value)}
                        placeholder="2500.00"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Category</Label>
                      <Select
                        required
                        value={pcCategory}
                        onChange={(e) => setPcCategory(e.target.value)}
                      >
                        <option value="">
                          {activeExpenseCategories.length === 0
                            ? 'Add categories in System Settings'
                            : '-- Select Category --'}
                        </option>
                        {activeExpenseCategories.map((cat) => (
                          <option key={cat.id} value={cat.name}>
                            {cat.name}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label>Handover to (Person)</Label>
                      <Input
                        required
                        value={pcHandover}
                        onChange={(e) => setPcHandover(e.target.value)}
                        placeholder="Enter recipient name"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Reason</Label>
                      <Input
                        required
                        value={pcReason}
                        onChange={(e) => setPcReason(e.target.value)}
                        placeholder="Enter expense reason"
                      />
                    </div>
                    <Button
                      type="submit"
                      disabled={busy}
                      className="sm:col-span-2"
                    >
                      Add Petty Cash Entry
                    </Button>
                  </form>
                )}

                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Reason</TableHead>
                      <TableHead>Handover</TableHead>
                      <TableHead>Logged By</TableHead>
                      <TableHead>Amount</TableHead>
                      {permissions.canDeleteFinancialOrOps && <TableHead />}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pettyCashList.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center text-slate-400">
                          No petty cash entries for {dateKey}.
                        </TableCell>
                      </TableRow>
                    ) : (
                      pettyCashList.map((tx) => {
                        if (tx.category !== 'petty_cash') return null;
                        return (
                          <TableRow key={tx.id}>
                            <TableCell>
                              <div className="font-medium">{tx.reason}</div>
                              <div className="text-[11px] text-slate-500">{tx.expenseCategory}</div>
                            </TableCell>
                            <TableCell>{tx.handoverTo}</TableCell>
                            <TableCell className="text-xs">
                              <div className="font-medium text-slate-700">{tx.createdBy}</div>
                              {tx.createdByEmail && (
                                <div className="text-[11px] text-slate-500">
                                  {tx.createdByEmail}
                                </div>
                              )}
                              <div className="text-[11px] text-slate-400">
                                {formatTimestamp(tx.createdAt)}
                              </div>
                            </TableCell>
                            <TableCell className="font-semibold text-rose-700">
                              {formatLKR(tx.amount)}
                            </TableCell>
                            {permissions.canDeleteFinancialOrOps && (
                              <TableCell>{renderDeleteButton(tx)}</TableCell>
                            )}
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            {/* Credit Expense Entry */}
            <Card>
              <CardHeader>
                <CardTitle>Credit Cash / Supplier Expense</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {!readOnly && (
                  <form onSubmit={handleAddCreditExpense} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label>Supplier</Label>
                      <Input
                        required
                        value={crSupplier}
                        onChange={(e) => setCrSupplier(e.target.value)}
                        placeholder="Enter supplier name"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Product</Label>
                      <Input
                        required
                        value={crProduct}
                        onChange={(e) => setCrProduct(e.target.value)}
                        placeholder="Enter product description"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Amount (LKR)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={crAmount}
                        onChange={(e) => setCrAmount(e.target.value)}
                        placeholder="45000.00"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Due Date</Label>
                      <Input
                        type="date"
                        required
                        value={crDueDate}
                        onChange={(e) => setCrDueDate(e.target.value)}
                      />
                    </div>
                    <div className="flex items-center gap-2 sm:col-span-2">
                      <Switch checked={crSettled} onCheckedChange={setCrSettled} id="cr-settled" />
                      <Label htmlFor="cr-settled">Already Settled</Label>
                    </div>
                    <Button type="submit" disabled={busy} className="sm:col-span-2">
                      Add Credit Expense
                    </Button>
                  </form>
                )}

                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Supplier / Product</TableHead>
                      <TableHead>Due</TableHead>
                      <TableHead>Logged By</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Settled</TableHead>
                      {permissions.canDeleteFinancialOrOps && <TableHead />}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {creditExpenseList.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center text-slate-400">
                          No credit expenses for {dateKey}.
                        </TableCell>
                      </TableRow>
                    ) : (
                      creditExpenseList.map((tx) => {
                        if (tx.category !== 'credit_expense') return null;
                        return (
                          <TableRow key={tx.id}>
                            <TableCell>
                              <div className="font-medium">{tx.supplier}</div>
                              <div className="text-[11px] text-slate-500">{tx.product}</div>
                            </TableCell>
                            <TableCell className="text-xs">{tx.dueDate}</TableCell>
                            <TableCell className="text-xs">
                              <div className="font-medium text-slate-700">{tx.createdBy}</div>
                              {tx.createdByEmail && (
                                <div className="text-[11px] text-slate-500">
                                  {tx.createdByEmail}
                                </div>
                              )}
                              <div className="text-[11px] text-slate-400">
                                {formatTimestamp(tx.createdAt)}
                              </div>
                            </TableCell>
                            <TableCell className="font-semibold text-rose-700">
                              {formatLKR(tx.amount)}
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-2">
                                <Switch
                                  disabled={readOnly || busy}
                                  checked={tx.isSettled}
                                  onCheckedChange={(checked) =>
                                    runAction(() =>
                                      toggleCreditExpenseSettled(
                                        tx,
                                        checked,
                                        {
                                          name: user?.name || 'Staff',
                                          email: user?.email,
                                        }
                                      )
                                    )
                                  }
                                />
                                <span className="text-xs">
                                  {tx.isSettled ? 'Yes' : 'No'}
                                </span>
                              </div>
                              {tx.isSettled && tx.settledBy && (
                                <div className="mt-0.5 text-[10px] text-slate-500">
                                  {tx.settledBy} • {formatTimestamp(tx.settledAt)}
                                </div>
                              )}
                            </TableCell>
                            {permissions.canDeleteFinancialOrOps && (
                              <TableCell>{renderDeleteButton(tx)}</TableCell>
                            )}
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* (ii) ADVANCE */}
        <TabsContent value="advance" className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Record Booking Advance</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {readOnly ? (
                  <p className="text-xs text-slate-500">Read-only mode active for Head Office.</p>
                ) : (
                  <form onSubmit={handleAddAdvance} className="space-y-3">
                    <div className="space-y-1">
                      <Label>Search Functions &amp; Room Reservations</Label>
                      <Input
                        value={advSearch}
                        onChange={(e) => setAdvSearch(e.target.value)}
                        placeholder="Search guest, event name, or room..."
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Select Function or Reservation</Label>
                      <Select
                        required
                        value={advSelectedKey}
                        onChange={(e) => setAdvSelectedKey(e.target.value)}
                      >
                        <option value="">-- Choose booking --</option>
                        {advanceTargets.map((item) => (
                          <option key={item.key} value={item.key}>
                            {item.label}
                          </option>
                        ))}
                      </Select>
                    </div>

                    {selectedAdvanceTarget && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3 text-xs">
                        <div className="flex justify-between">
                          <span>Total Package / Booking:</span>
                          <span className="font-semibold">
                            {formatLKR(selectedAdvanceTarget.total)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>Already Paid:</span>
                          <span className="font-semibold">
                            {formatLKR(selectedAdvanceTarget.paid)}
                          </span>
                        </div>
                        <div className="mt-1 flex justify-between border-t border-amber-200 pt-1 text-sm font-bold text-amber-900">
                          <span>Remaining Balance:</span>
                          <span>{formatLKR(selectedAdvanceTarget.remaining)}</span>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label>Advance Amount (LKR)</Label>
                        <Input
                          type="number"
                          step="0.01"
                          min="0.01"
                          required
                          value={advAmount}
                          onChange={(e) => setAdvAmount(e.target.value)}
                          placeholder="25000.00"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>Payment Method</Label>
                        <Select
                          value={advMethod}
                          onChange={(e) => setAdvMethod(e.target.value as PaymentMethod)}
                        >
                          <option value="Cash">Cash</option>
                          <option value="Card">Card</option>
                          <option value="Bank Transfer">Bank Transfer</option>
                        </Select>
                      </div>
                    </div>

                    <Button type="submit" disabled={busy} className="w-full">
                      Record Advance Payment
                    </Button>
                  </form>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Advances Collected on {dateKey}</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Booking</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead>Logged By</TableHead>
                      <TableHead>Amount</TableHead>
                      {permissions.canDeleteFinancialOrOps && <TableHead />}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {advanceList.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center text-slate-400">
                          No advances recorded on {dateKey}.
                        </TableCell>
                      </TableRow>
                    ) : (
                      advanceList.map((tx) => {
                        if (tx.category !== 'advance') return null;
                        return (
                          <TableRow key={tx.id}>
                            <TableCell>
                              <div className="font-medium">{tx.referenceName}</div>
                              <div className="text-[11px] uppercase text-slate-500">
                                {tx.bookingType}
                              </div>
                            </TableCell>
                            <TableCell>{tx.paymentMethod}</TableCell>
                            <TableCell className="text-xs">
                              <div className="font-medium text-slate-700">{tx.createdBy}</div>
                              {tx.createdByEmail && (
                                <div className="text-[11px] text-slate-500">
                                  {tx.createdByEmail}
                                </div>
                              )}
                              <div className="text-[11px] text-slate-400">
                                {formatTimestamp(tx.createdAt)}
                              </div>
                            </TableCell>
                            <TableCell className="font-semibold text-blue-700">
                              {formatLKR(tx.amount)}
                            </TableCell>
                            {permissions.canDeleteFinancialOrOps && (
                              <TableCell>{renderDeleteButton(tx)}</TableCell>
                            )}
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* (iii) RESTAURANT SALE */}
        <TabsContent value="restaurant_sale" className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="border-emerald-200 bg-emerald-50/40">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-slate-500">
                  Cash Payments
                </CardTitle>
              </CardHeader>
              <CardContent className="text-lg font-bold text-emerald-700">
                {formatLKR(restaurantBreakdown.cash)}
              </CardContent>
            </Card>
            <Card className="border-blue-200 bg-blue-50/40">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-slate-500">
                  Card Payments
                </CardTitle>
              </CardHeader>
              <CardContent className="text-lg font-bold text-blue-700">
                {formatLKR(restaurantBreakdown.card)}
              </CardContent>
            </Card>
            <Card className="border-violet-200 bg-violet-50/40">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-slate-500">
                  Bank Transfers
                </CardTitle>
              </CardHeader>
              <CardContent className="text-lg font-bold text-violet-700">
                {formatLKR(restaurantBreakdown.bank)}
              </CardContent>
            </Card>
            <Card className="border-slate-300 bg-slate-50">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-slate-500">
                  Total Restaurant Sale
                </CardTitle>
              </CardHeader>
              <CardContent className="text-lg font-bold text-slate-900">
                {formatLKR(restaurantBreakdown.total)}
              </CardContent>
            </Card>
          </div>

          {!readOnly && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">
                  Add Restaurant Sale (Cash, Card &amp; Bank Transfer)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={handleAddRestaurantSale}
                  className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
                >
                  <div className="space-y-1">
                    <Label htmlFor="rest-cash">Cash Payments (LKR)</Label>
                    <Input
                      id="rest-cash"
                      type="number"
                      step="0.01"
                      min="0"
                      value={restCashAmount}
                      onChange={(e) => setRestCashAmount(e.target.value)}
                      placeholder="0.00"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="rest-card">Card Payments (LKR)</Label>
                    <Input
                      id="rest-card"
                      type="number"
                      step="0.01"
                      min="0"
                      value={restCardAmount}
                      onChange={(e) => setRestCardAmount(e.target.value)}
                      placeholder="0.00"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="rest-bank">Bank Transfers (LKR)</Label>
                    <Input
                      id="rest-bank"
                      type="number"
                      step="0.01"
                      min="0"
                      value={restBankAmount}
                      onChange={(e) => setRestBankAmount(e.target.value)}
                      placeholder="0.00"
                    />
                  </div>
                  <div className="flex items-end">
                    <Button type="submit" disabled={busy} className="w-full">
                      Add Restaurant Sale
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>
                Restaurant Sale Entries on {dateKey} ({restaurantSalesList.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Payment Category</TableHead>
                    <TableHead>Logged By</TableHead>
                    <TableHead>Amount</TableHead>
                    {permissions.canDeleteFinancialOrOps && <TableHead />}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {restaurantSalesList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-slate-400">
                        No restaurant sales recorded for {dateKey}.
                      </TableCell>
                    </TableRow>
                  ) : (
                    restaurantSalesList.map((tx) => (
                      <TableRow key={tx.id}>
                        <TableCell>
                          <Badge
                            variant={
                              tx.paymentMethod === 'Cash'
                                ? 'success'
                                : tx.paymentMethod === 'Card'
                                  ? 'default'
                                  : 'secondary'
                            }
                          >
                            {tx.paymentMethod === 'Cash'
                              ? 'Cash Payment'
                              : tx.paymentMethod === 'Card'
                                ? 'Card Payment'
                                : tx.paymentMethod === 'Bank Transfer'
                                  ? 'Bank Transfer'
                                  : tx.paymentMethod}
                          </Badge>
                          {isUnapprovedForAudit && (
                            <Badge variant="warning" className="ml-1.5">
                              Unapproved
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-xs">
                          <div className="font-medium text-slate-700">{tx.createdBy}</div>
                          {tx.createdByEmail && (
                            <div className="text-[11px] text-slate-500">
                              {tx.createdByEmail}
                            </div>
                          )}
                          <div className="text-[11px] text-slate-400">
                            {formatTimestamp(tx.createdAt)}
                          </div>
                        </TableCell>
                        <TableCell className="font-semibold text-emerald-700">
                          {formatLKR(tx.amount)}
                        </TableCell>
                        {permissions.canDeleteFinancialOrOps && (
                          <TableCell>{renderDeleteButton(tx)}</TableCell>
                        )}
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* (iv) SALES */}
        <TabsContent value="sales" className="space-y-4">
          {!readOnly && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">

              {/* Pub Sales */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Pub &amp; Bar Sale</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={(e) => handleAddSale(e, 'pub')} className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={pubAmount}
                        onChange={(e) => setPubAmount(e.target.value)}
                        placeholder="Amount (LKR)"
                      />
                      <Select
                        value={pubMethod}
                        onChange={(e) => setPubMethod(e.target.value as PaymentMethod)}
                      >
                        <option value="Cash">Cash</option>
                        <option value="Card">Card</option>
                        <option value="Bank Transfer">Bank Transfer</option>
                        <option value="Room Charge">Room Charge</option>
                      </Select>
                    </div>
                    <Button type="submit" size="sm" disabled={busy} className="w-full">
                      Add Pub Sale
                    </Button>
                  </form>
                </CardContent>
              </Card>

              {/* Event Sales */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Event (Hall &amp; Outdoor) Sale</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={(e) => handleAddSale(e, 'event')} className="space-y-2">
                    <Select
                      required
                      value={evFunctionId}
                      onChange={(e) => setEvFunctionId(e.target.value)}
                    >
                      <option value="">-- Select Confirmed Function --</option>
                      {confirmedFunctions.map((fn) => (
                        <option key={fn.id} value={fn.id}>
                          {fn.name} ({fn.eventDate} • {fn.venueName})
                        </option>
                      ))}
                    </Select>
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={evAmount}
                        onChange={(e) => setEvAmount(e.target.value)}
                        placeholder="Amount (LKR)"
                      />
                      <Select
                        value={evMethod}
                        onChange={(e) => setEvMethod(e.target.value as PaymentMethod)}
                      >
                        <option value="Bank Transfer">Bank Transfer</option>
                        <option value="Cash">Cash</option>
                        <option value="Card">Card</option>
                      </Select>
                    </div>
                    <Button type="submit" size="sm" disabled={busy} className="w-full">
                      Add Event Sale
                    </Button>
                  </form>
                </CardContent>
              </Card>

              {/* Room Sales */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Room Sale</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={(e) => handleAddSale(e, 'room')} className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <Select
                        value={rmType}
                        onChange={(e) => setRmType(e.target.value as RoomType)}
                      >
                        <option value="Single">Single</option>
                        <option value="Double">Double</option>
                        <option value="Triple">Triple</option>
                        <option value="Family">Family</option>
                      </Select>
                      <Select
                        required
                        value={rmNumber}
                        onChange={(e) => {
                          const num = e.target.value;
                          setRmNumber(num);
                          const matched = rooms.find((r) => r.roomNumber === num);
                          if (matched) setRmType(matched.roomType);
                        }}
                      >
                        <option value="">Room #</option>
                        {rooms.map((r) => (
                          <option key={r.id} value={r.roomNumber}>
                            Room {r.roomNumber} ({r.roomType})
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <Input
                        required
                        value={rmGuest}
                        onChange={(e) => setRmGuest(e.target.value)}
                        placeholder="Guest Name"
                        className="col-span-2"
                      />
                      <Input
                        type="number"
                        min="1"
                        required
                        value={rmPax}
                        onChange={(e) => setRmPax(e.target.value)}
                        placeholder="Pax"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <Select
                        value={rmStatus}
                        onChange={(e) => setRmStatus(e.target.value as RoomStatus)}
                      >
                        <option value="Occupied">Occupied</option>
                        <option value="Vacant">Vacant</option>
                        <option value="Cleaning in Progress">Cleaning</option>
                      </Select>
                      <Input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={rmAmount}
                        onChange={(e) => setRmAmount(e.target.value)}
                        placeholder="Amount"
                      />
                      <Select
                        value={rmMethod}
                        onChange={(e) => setRmMethod(e.target.value as PaymentMethod)}
                      >
                        <option value="Card">Card</option>
                        <option value="Cash">Cash</option>
                        <option value="Bank Transfer">Bank</option>
                      </Select>
                    </div>
                    <Button type="submit" size="sm" disabled={busy} className="w-full">
                      Add Room Sale
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </div>
          )}

          {/* Sales Ledger Table */}
          <Card>
            <CardHeader>
              <CardTitle>Daily Sales Entries ({salesList.length})</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Department / Details</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead>Logged By</TableHead>
                    <TableHead>Amount</TableHead>
                    {permissions.canDeleteFinancialOrOps && <TableHead />}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {salesList.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-slate-400">
                        No sales recorded for {dateKey}.
                      </TableCell>
                    </TableRow>
                  ) : (
                    salesList.map((tx) => (
                      <TableRow key={tx.id}>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1.5 font-medium">
                            <Badge variant="outline">
                              {tx.category.replace('sale_', '').toUpperCase()}
                            </Badge>
                            {isUnapprovedForAudit && (
                              <Badge variant="warning">Unapproved</Badge>
                            )}
                            {tx.category === 'sale_event' && <span>{tx.eventName}</span>}
                            {tx.category === 'sale_room' && (
                              <span>
                                Room {tx.roomNumber} ({tx.roomType}) • {tx.guestName} ({tx.pax} Pax)
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {formatTimestamp(tx.createdAt)}
                          </div>
                        </TableCell>
                        <TableCell>{tx.paymentMethod}</TableCell>
                        <TableCell className="text-xs">
                          <div className="font-medium text-slate-700">{tx.createdBy}</div>
                          {tx.createdByEmail && (
                            <div className="text-[11px] text-slate-500">
                              {tx.createdByEmail}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="font-semibold text-emerald-700">
                          {formatLKR(tx.amount)}
                        </TableCell>
                        {permissions.canDeleteFinancialOrOps && (
                          <TableCell>{renderDeleteButton(tx)}</TableCell>
                        )}
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
