'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Ban, CheckCircle2, Star } from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { useHotelData } from '@/context/hotel-data-context';
import { checkVenueDoubleBooking } from '@/lib/booking-validation';
import { createEmptyDailySummary } from '@/lib/summary-utils';
import {
  cancelConfirmedFunction,
  createConfirmedFunction,
} from '@/lib/firebase/operations';
import { formatLKR, formatTimestamp } from '@/lib/format';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { FunctionTimeSlot } from '@/types/hotel';

const TIME_SLOTS: FunctionTimeSlot[] = ['Morning', 'Day', 'Night', 'Full Day'];

export function SlideFunctions({ dateKey }: { dateKey: string }) {
  const { user, permissions } = useAuth();
  const { dailySummaries, eventTypes, functions, venues } = useHotelData();

  const summary = dailySummaries[dateKey] ?? createEmptyDailySummary(dateKey);
  const isUnapprovedForAudit =
    permissions.isReadOnlyAudit && summary.approvalStatus !== 'approved';
  const readOnly = !permissions.canMutateOperations;

  const activeVenues = useMemo(
    () => venues.filter((v) => v.isActive),
    [venues]
  );

  const activeEventTypes = useMemo(
    () => eventTypes.filter((et) => et.isActive),
    [eventTypes]
  );

  const [name, setName] = useState('');
  const [eventDate, setEventDate] = useState(dateKey);
  const [venueId, setVenueId] = useState(activeVenues[0]?.id ?? '');
  const [timeSlot, setTimeSlot] = useState<FunctionTimeSlot>('Day');
  const [eventType, setEventType] = useState('');
  const [pax, setPax] = useState('100');
  const [totalPackageAmount, setTotalPackageAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setEventDate(dateKey);
  }, [dateKey]);

  useEffect(() => {
    if (!eventType && activeEventTypes.length > 0) {
      setEventType(activeEventTypes[0].name);
    }
  }, [activeEventTypes, eventType]);

  const effectiveVenueId = venueId || activeVenues[0]?.id || '';

  // Real-time double-booking check for current form selection
  const conflictCheck = useMemo(() => {
    if (!effectiveVenueId || !eventDate) return { hasConflict: false };
    return checkVenueDoubleBooking(functions, effectiveVenueId, eventDate, timeSlot);
  }, [functions, effectiveVenueId, eventDate, timeSlot]);

  // Check availability of every slot for the selected venue & date
  const slotAvailability = useMemo(() => {
    const map: Record<FunctionTimeSlot, ReturnType<typeof checkVenueDoubleBooking>> = {
      Morning: checkVenueDoubleBooking(functions, effectiveVenueId, eventDate, 'Morning'),
      Day: checkVenueDoubleBooking(functions, effectiveVenueId, eventDate, 'Day'),
      Night: checkVenueDoubleBooking(functions, effectiveVenueId, eventDate, 'Night'),
      'Full Day': checkVenueDoubleBooking(functions, effectiveVenueId, eventDate, 'Full Day'),
    };
    return map;
  }, [functions, effectiveVenueId, eventDate]);

  const dayFunctions = useMemo(
    () => functions.filter((fn) => fn.eventDate === dateKey),
    [functions, dateKey]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    setSubmitError(null);
    setSuccessMsg(null);

    const venue = activeVenues.find((v) => v.id === effectiveVenueId);
    if (!venue) {
      setSubmitError('Please select an active venue (add venues in System Settings).');
      return;
    }
    if (!eventType.trim()) {
      setSubmitError('Please select an event type (add event types in System Settings).');
      return;
    }

    setBusy(true);
    try {
      await createConfirmedFunction({
        name: name.trim(),
        eventDate,
        venueId: venue.id,
        venueName: venue.name,
        timeSlot,
        eventType: eventType.trim(),
        pax: Number(pax || 1),
        totalPackageAmount: Number(totalPackageAmount || 0),
        advancePaid: 0,
        createdBy: user?.name || 'Staff',
        ...(user?.email ? { createdByEmail: user.email } : {}),
      });
      setName('');
      setTotalPackageAmount('');
      setSuccessMsg(`Confirmed event "${name.trim()}" scheduled at ${venue.name}.`);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to book function.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async (functionId: string) => {
    if (!permissions.canCancelFunctions) return;
    setSubmitError(null);
    setBusy(true);
    try {
      await cancelConfirmedFunction(functionId, {
        name: user?.name || 'Staff',
        email: user?.email,
      });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Cancel failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {isUnapprovedForAudit && (
        <Alert variant="warning">
          <AlertDescription className="flex items-center gap-2">
            <Badge variant="warning">Unapproved</Badge>
            <span>Head Office Read-Only Audit View: Confirmed functions for {dateKey}.</span>
          </AlertDescription>
        </Alert>
      )}

      {!readOnly && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
              Add Confirmed Function (Immediate Confirmation)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {conflictCheck.hasConflict && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <div>
                  <AlertTitle>Double-Booking Conflict Detected</AlertTitle>
                  <AlertDescription>{conflictCheck.reason}</AlertDescription>
                </div>
              </Alert>
            )}

            {submitError && !conflictCheck.hasConflict && (
              <Alert variant="destructive">
                <AlertDescription>{submitError}</AlertDescription>
              </Alert>
            )}

            {successMsg && (
              <Alert variant="success">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <AlertDescription>{successMsg}</AlertDescription>
              </Alert>
            )}

            <form
              onSubmit={handleSubmit}
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
            >
              <div className="space-y-1">
                <Label>Function / Client Name</Label>
                <Input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter function or client name"
                />
              </div>

              <div className="space-y-1">
                <Label>Event Date</Label>
                <Input
                  type="date"
                  required
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <Label>Venue (Active Halls &amp; Lawns)</Label>
                <Select
                  required
                  value={effectiveVenueId}
                  onChange={(e) => setVenueId(e.target.value)}
                >
                  <option value="">
                    {activeVenues.length === 0
                      ? 'Add venues in System Settings'
                      : '-- Select Venue --'}
                  </option>
                  {activeVenues.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1">
                <Label>Time Slot</Label>
                <Select
                  value={timeSlot}
                  onChange={(e) => setTimeSlot(e.target.value as FunctionTimeSlot)}
                >
                  {TIME_SLOTS.map((slot) => {
                    const blocked = slotAvailability[slot].hasConflict;
                    return (
                      <option key={slot} value={slot}>
                        {slot} {blocked ? '(BOOKED)' : '(Available)'}
                      </option>
                    );
                  })}
                </Select>
              </div>

              <div className="space-y-1">
                <Label>Event Type</Label>
                <Select
                  required
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value)}
                >
                  <option value="">
                    {activeEventTypes.length === 0
                      ? 'Add event types in System Settings'
                      : '-- Select Event Type --'}
                  </option>
                  {activeEventTypes.map((et) => (
                    <option key={et.id} value={et.name}>
                      {et.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1">
                <Label>Pax</Label>
                <Input
                  type="number"
                  min="1"
                  required
                  value={pax}
                  onChange={(e) => setPax(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <Label>Total Package Amount (LKR)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={totalPackageAmount}
                  onChange={(e) => setTotalPackageAmount(e.target.value)}
                  placeholder="950000.00"
                />
              </div>

              <div className="flex items-end">
                <Button
                  type="submit"
                  disabled={busy || conflictCheck.hasConflict}
                  className="w-full"
                >
                  {busy ? 'Saving...' : 'Confirm & Book Function'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Functions Table for Selected Date */}
      <Card>
        <CardHeader>
          <CardTitle>Functions on {dateKey} ({dayFunctions.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Event Name</TableHead>
                <TableHead>Venue &amp; Slot</TableHead>
                <TableHead>Type / Pax</TableHead>
                <TableHead>Package / Advance</TableHead>
                <TableHead>Status</TableHead>
                {permissions.canCancelFunctions && <TableHead>Action</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {dayFunctions.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-slate-400">
                    No functions scheduled for {dateKey}.
                  </TableCell>
                </TableRow>
              ) : (
                dayFunctions.map((fn) => (
                  <TableRow key={fn.id}>
                    <TableCell className="font-semibold">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {fn.name}
                        {isUnapprovedForAudit && (
                          <Badge variant="warning">Unapproved</Badge>
                        )}
                      </div>
                      <div className="text-[11px] font-normal text-slate-500">
                        Entered by {fn.createdBy}
                        {fn.createdByEmail ? ` (${fn.createdByEmail})` : ''}
                        {fn.createdAt ? ` • ${formatTimestamp(fn.createdAt)}` : ''}
                      </div>
                      {fn.status === 'Cancelled' && fn.cancelledBy && (
                        <div className="text-[11px] font-normal text-rose-600">
                          Cancelled by {fn.cancelledBy}
                          {fn.cancelledByEmail ? ` (${fn.cancelledByEmail})` : ''} •{' '}
                          {formatTimestamp(fn.cancelledAt)}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <div>{fn.venueName}</div>
                      <Badge variant="outline" className="mt-0.5 text-[10px]">
                        {fn.timeSlot}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div>{fn.eventType}</div>
                      <div className="text-xs text-slate-500">{fn.pax} Pax</div>
                    </TableCell>
                    <TableCell className="text-xs whitespace-nowrap">
                      <div className="font-semibold">
                        {formatLKR(fn.totalPackageAmount)}
                      </div>
                      <div className="text-slate-500">
                        Adv: {formatLKR(fn.advancePaid)}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={fn.status === 'Confirmed' ? 'success' : 'destructive'}
                      >
                        {fn.status}
                      </Badge>
                    </TableCell>
                    {permissions.canCancelFunctions && (
                      <TableCell>
                        {fn.status === 'Confirmed' ? (
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={busy}
                            onClick={() => handleCancel(fn.id)}
                          >
                            <Ban className="h-3.5 w-3.5" />
                            Cancel Event
                          </Button>
                        ) : (
                          <span className="text-xs text-slate-400">Cancelled</span>
                        )}
                      </TableCell>
                    )}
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
