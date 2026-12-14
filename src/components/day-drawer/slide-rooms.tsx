'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { BedDouble, Edit3, Trash2 } from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { useHotelData } from '@/context/hotel-data-context';
import { createEmptyDailySummary } from '@/lib/summary-utils';
import {
  deleteReservation,
  updateRoomStatus,
  upsertReservation,
} from '@/lib/firebase/operations';
import { formatLKR, formatTimestamp } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Alert, AlertDescription } from '@/components/ui/alert';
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
import type {
  MealBasis,
  Reservation,
  RoomStatus,
  RoomType,
} from '@/types/hotel';

const ROOM_STATUS_STYLES: Record<RoomStatus, string> = {
  Vacant: 'border-emerald-400 bg-emerald-50 text-emerald-900',
  Occupied: 'border-rose-400 bg-rose-50 text-rose-900',
  'Cleaning in Progress': 'border-amber-400 bg-amber-50 text-amber-900',
};

export function SlideRooms({ dateKey }: { dateKey: string }) {
  const { user, permissions } = useAuth();
  const { bookingSources, dailySummaries, reservations, rooms } = useHotelData();
  const actor = { name: user?.name || 'Staff', email: user?.email };

  const activeBookingSources = useMemo(
    () => bookingSources.filter((s) => s.isActive),
    [bookingSources]
  );

  const summary = dailySummaries[dateKey] ?? createEmptyDailySummary(dateKey);
  const isUnapprovedForAudit =
    permissions.isReadOnlyAudit && summary.approvalStatus !== 'approved';
  const readOnly = !permissions.canMutateOperations;

  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [guestName, setGuestName] = useState('');
  const [roomNumber, setRoomNumber] = useState(rooms[0]?.roomNumber ?? '');
  const [roomType, setRoomType] = useState<RoomType>(rooms[0]?.roomType ?? 'Double');
  const [pax, setPax] = useState('2');
  const [checkIn, setCheckIn] = useState(dateKey);
  const [checkOut, setCheckOut] = useState(dateKey);
  const [status, setStatus] = useState<RoomStatus>('Occupied');
  const [basis, setBasis] = useState<MealBasis>('BB');
  const [bookingSource, setBookingSource] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [advancePaid, setAdvancePaid] = useState('0');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCheckIn(dateKey);
    setCheckOut(dateKey);
  }, [dateKey]);

  useEffect(() => {
    if (!roomNumber && rooms.length > 0) {
      setRoomNumber(rooms[0].roomNumber);
      setRoomType(rooms[0].roomType);
    }
  }, [rooms, roomNumber]);

  useEffect(() => {
    if (!bookingSource && activeBookingSources.length > 0) {
      setBookingSource(activeBookingSources[0].name);
    }
  }, [activeBookingSources, bookingSource]);

  const sortedRooms = useMemo(
    () =>
      [...rooms].sort((a, b) =>
        a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true })
      ),
    [rooms]
  );

  const resetForm = () => {
    setEditingId(undefined);
    setGuestName('');
    setPax('2');
    setCheckIn(dateKey);
    setCheckOut(dateKey);
    setStatus('Occupied');
    setBasis('BB');
    setBookingSource(activeBookingSources[0]?.name ?? '');
    setTotalAmount('');
    setAdvancePaid('0');
  };

  const startEdit = (res: Reservation) => {
    setEditingId(res.id);
    setGuestName(res.guestName);
    setRoomNumber(res.roomNumber);
    setRoomType(res.roomType);
    setPax(String(res.pax));
    setCheckIn(res.checkIn);
    setCheckOut(res.checkOut);
    setStatus(res.status);
    setBasis(res.basis);
    setBookingSource(res.bookingSource);
    setTotalAmount(String(res.totalAmount));
    setAdvancePaid(String(res.advancePaid));
  };

  const handleRoomCycle = async (roomId: string, nextStatus: RoomStatus) => {
    if (readOnly) return;
    setError(null);
    try {
      await updateRoomStatus(roomId, nextStatus, undefined, actor);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update room status.');
    }
  };

  const handleSubmitReservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    setError(null);
    if (!roomNumber.trim()) {
      setError('Please select a room (add rooms in System Settings first if none appear).');
      return;
    }
    if (!bookingSource.trim()) {
      setError(
        'Please select a booking source (add booking sources in System Settings and publish updated firestore.rules).'
      );
      return;
    }
    setBusy(true);
    try {
      const resId = await upsertReservation(
        {
          id: editingId,
          guestName: guestName.trim(),
          roomNumber: roomNumber.trim(),
          roomType,
          pax: Number(pax || 1),
          checkIn,
          checkOut,
          status,
          basis,
          bookingSource,
          totalAmount: Number(totalAmount || 0),
          advancePaid: Number(advancePaid || 0),
        },
        actor
      );

      const matchedRoom = rooms.find((r) => r.roomNumber === roomNumber.trim());
      if (matchedRoom) {
        await updateRoomStatus(matchedRoom.id, status, resId, actor);
      }

      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save reservation.');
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
            <span>Head Office Read-Only Audit View: Room &amp; reservation records.</span>
          </AlertDescription>
        </Alert>
      )}

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Room Tile Grid */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <BedDouble className="h-4 w-4 text-blue-600" />
              Live Master Room Status Grid ({sortedRooms.length})
            </CardTitle>
            <div className="flex flex-wrap gap-2 text-xs">
              <Badge variant="success">Vacant</Badge>
              <Badge variant="destructive">Occupied</Badge>
              <Badge variant="warning">Cleaning in Progress</Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {sortedRooms.length === 0 ? (
            <p className="text-xs text-slate-500">
              No rooms configured. System Admin can add rooms in System Settings.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {sortedRooms.map((room) => (
                <div
                  key={room.id}
                  className={cn(
                    'flex flex-col justify-between rounded-xl border-2 p-3 transition-all',
                    ROOM_STATUS_STYLES[room.status]
                  )}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-base font-bold">#{room.roomNumber}</span>
                      <span className="text-[11px] font-semibold uppercase opacity-80">
                        {room.roomType}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-medium">{room.status}</p>
                    {room.statusUpdatedBy && (
                      <p className="mt-0.5 truncate text-[10px] opacity-75">
                        {room.statusUpdatedBy} • {formatTimestamp(room.statusUpdatedAt)}
                      </p>
                    )}
                  </div>

                  {!readOnly && (
                    <Select
                      aria-label={`Change status for room ${room.roomNumber}`}
                      value={room.status}
                      onChange={(e) =>
                        handleRoomCycle(room.id, e.target.value as RoomStatus)
                      }
                      className="mt-2 h-7 bg-white/90 px-2 text-xs text-slate-900"
                    >
                      <option value="Vacant">Vacant</option>
                      <option value="Occupied">Occupied</option>
                      <option value="Cleaning in Progress">Cleaning in Progress</option>
                    </Select>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Reservations Form */}
      {!readOnly && (
        <Card>
          <CardHeader>
            <CardTitle>
              {editingId ? 'Edit Room Reservation' : 'Add Room Reservation'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {(rooms.length === 0 || activeBookingSources.length === 0) && (
              <Alert variant="warning">
                <AlertDescription>
                  {rooms.length === 0 && 'No rooms found — add rooms in System Settings. '}
                  {activeBookingSources.length === 0 &&
                    'No active Booking Sources found — add them in System Settings → Booking Sources.'}
                </AlertDescription>
              </Alert>
            )}
            <form
              onSubmit={handleSubmitReservation}
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
            >
              <div className="space-y-1">
                <Label>Guest Name</Label>
                <Input
                  required
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Enter guest name"
                />
              </div>

              <div className="space-y-1">
                <Label>Room Number</Label>
                <Select
                  required
                  value={roomNumber}
                  onChange={(e) => {
                    const num = e.target.value;
                    setRoomNumber(num);
                    const matched = rooms.find((r) => r.roomNumber === num);
                    if (matched) setRoomType(matched.roomType);
                  }}
                >
                  <option value="">-- Select Room --</option>
                  {sortedRooms.map((r) => (
                    <option key={r.id} value={r.roomNumber}>
                      Room {r.roomNumber} ({r.roomType})
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1">
                <Label>Room Type</Label>
                <Select
                  value={roomType}
                  onChange={(e) => setRoomType(e.target.value as RoomType)}
                >
                  <option value="Single">Single</option>
                  <option value="Double">Double</option>
                  <option value="Triple">Triple</option>
                  <option value="Family">Family</option>
                </Select>
              </div>

              <div className="space-y-1">
                <Label>Number of Pax</Label>
                <Input
                  type="number"
                  min="1"
                  required
                  value={pax}
                  onChange={(e) => setPax(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <Label>Check-In</Label>
                <Input
                  type="date"
                  required
                  value={checkIn}
                  onChange={(e) => setCheckIn(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <Label>Check-Out</Label>
                <Input
                  type="date"
                  required
                  value={checkOut}
                  onChange={(e) => setCheckOut(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <Label>Status</Label>
                <Select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as RoomStatus)}
                >
                  <option value="Occupied">Occupied</option>
                  <option value="Vacant">Vacant</option>
                  <option value="Cleaning in Progress">Cleaning in Progress</option>
                </Select>
              </div>

              <div className="space-y-1">
                <Label>Meal Basis</Label>
                <Select
                  value={basis}
                  onChange={(e) => setBasis(e.target.value as MealBasis)}
                >
                  <option value="RO">RO (Room Only)</option>
                  <option value="BB">BB (Bed &amp; Breakfast)</option>
                  <option value="HB">HB (Half Board)</option>
                  <option value="FB">FB (Full Board)</option>
                </Select>
              </div>

              <div className="space-y-1">
                <Label>Booking Source</Label>
                <Select
                  required
                  value={bookingSource}
                  onChange={(e) => setBookingSource(e.target.value)}
                >
                  <option value="">
                    {activeBookingSources.length === 0
                      ? 'Add sources in System Settings'
                      : '-- Select Source --'}
                  </option>
                  {activeBookingSources.map((src) => (
                    <option key={src.id} value={src.name}>
                      {src.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1">
                <Label>Total Amount (LKR)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={totalAmount}
                  onChange={(e) => setTotalAmount(e.target.value)}
                  placeholder="48000.00"
                />
              </div>

              <div className="space-y-1">
                <Label>Advance Paid (LKR)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={advancePaid}
                  onChange={(e) => setAdvancePaid(e.target.value)}
                />
              </div>

              <div className="flex items-end gap-2">
                <Button
                  type="submit"
                  disabled={busy}
                  className="w-full"
                >
                  {editingId ? 'Update Reservation' : 'Save Reservation'}
                </Button>
                {editingId && (
                  <Button type="button" variant="outline" onClick={resetForm}>
                    Cancel
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Reservations Table */}
      <Card>
        <CardHeader>
          <CardTitle>Reservations ({reservations.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Guest Name</TableHead>
                <TableHead>Room</TableHead>
                <TableHead>Pax</TableHead>
                <TableHead>Dates</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Basis</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>Total / Balance</TableHead>
                <TableHead>Entered / Updated By</TableHead>
                {!readOnly && <TableHead>Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {reservations.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="text-center text-slate-400">
                    No reservations recorded yet.
                  </TableCell>
                </TableRow>
              ) : (
                reservations.map((res) => (
                  <TableRow key={res.id}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-1.5">
                        {res.guestName}
                        {isUnapprovedForAudit && (
                          <Badge variant="warning">Unapproved</Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      #{res.roomNumber} ({res.roomType})
                    </TableCell>
                    <TableCell>{res.pax}</TableCell>
                    <TableCell className="text-xs whitespace-nowrap">
                      {res.checkIn} → {res.checkOut}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          res.status === 'Vacant'
                            ? 'success'
                            : res.status === 'Occupied'
                              ? 'destructive'
                              : 'warning'
                        }
                      >
                        {res.status}
                      </Badge>
                    </TableCell>
                    <TableCell>{res.basis}</TableCell>
                    <TableCell>{res.bookingSource}</TableCell>
                    <TableCell className="text-xs whitespace-nowrap">
                      <div className="font-semibold">{formatLKR(res.totalAmount)}</div>
                      <div className="text-slate-500">
                        Paid: {formatLKR(res.advancePaid)}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">
                      <div className="font-medium text-slate-700">
                        {res.updatedBy || res.createdBy || '—'}
                      </div>
                      {(res.updatedByEmail || res.createdByEmail) && (
                        <div className="text-[11px] text-slate-500">
                          {res.updatedByEmail || res.createdByEmail}
                        </div>
                      )}
                      <div className="text-[11px] text-slate-400">
                        {formatTimestamp(res.updatedAt || res.createdAt)}
                      </div>
                    </TableCell>
                    {!readOnly && (
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            onClick={() => startEdit(res)}
                            aria-label="Edit reservation"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </Button>
                          {permissions.canDeleteFinancialOrOps && (
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-rose-600"
                              onClick={() => deleteReservation(res.id)}
                              aria-label="Delete reservation"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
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
