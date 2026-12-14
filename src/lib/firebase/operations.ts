import {
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  type Firestore,
  getDocs,
  query,
  runTransaction,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { checkVenueDoubleBooking } from '@/lib/booking-validation';
import { db, getSecondaryAuth } from '@/lib/firebase/config';
import {
  computeDailyLedgerFromTransactions,
  createEmptyDailySummary,
} from '@/lib/summary-utils';
import type {
  DailySummary,
  DailyUpdate,
  FunctionTimeSlot,
  HotelFunction,
  HotelUser,
  MasterOption,
  NewTransactionInput,
  Reservation,
  Room,
  RoomStatus,
  RoomType,
  Transaction,
  TransactionBase,
  UserRole,
} from '@/types/hotel';

export type MasterOptionCollection =
  | 'venues'
  | 'expense_categories'
  | 'event_types'
  | 'booking_sources';

export interface AuditActor {
  name: string;
  email?: string;
}

function normalizeActor(actor: string | AuditActor): AuditActor {
  if (typeof actor === 'string') {
    return { name: actor };
  }
  return {
    name: actor.name || 'Staff',
    email: actor.email || undefined,
  };
}

function requireDb(): Firestore {
  if (!db) {
    throw new Error(
      'Firebase Firestore is not configured. Add NEXT_PUBLIC_FIREBASE_* values to .env.local.'
    );
  }
  return db;
}

function applyTransactionToSummary(
  current: DailySummary,
  tx: Pick<TransactionBase, 'category' | 'amount' | 'paymentMethod'>,
  direction: 1 | -1,
  actor: AuditActor,
  actionLabel: string
): DailySummary {
  const delta = tx.amount * direction;
  const next: DailySummary = {
    ...current,
    changeLogs: [...(current.changeLogs ?? [])],
  };

  switch (tx.category) {
    case 'petty_cash':
      next.totalPettyCashSpent = Math.max(0, next.totalPettyCashSpent + delta);
      next.totalExpenses = Math.max(0, next.totalExpenses + delta);
      break;
    case 'credit_expense':
      next.totalCreditExpenses = Math.max(0, next.totalCreditExpenses + delta);
      next.totalExpenses = Math.max(0, next.totalExpenses + delta);
      break;
    case 'advance':
      if (tx.paymentMethod === 'Cash') {
        next.totalAdvancesCash = Math.max(0, next.totalAdvancesCash + delta);
      } else {
        next.totalAdvancesBankCard = Math.max(
          0,
          next.totalAdvancesBankCard + delta
        );
      }
      break;
    case 'sale_restaurant':
      next.salesRestaurant = Math.max(0, next.salesRestaurant + delta);
      next.totalIncome = Math.max(0, next.totalIncome + delta);
      if (tx.paymentMethod === 'Cash') {
        next.cashSalesTotal = Math.max(0, (next.cashSalesTotal ?? 0) + delta);
      }
      break;
    case 'sale_pub':
      next.salesPub = Math.max(0, next.salesPub + delta);
      next.totalIncome = Math.max(0, next.totalIncome + delta);
      if (tx.paymentMethod === 'Cash') {
        next.cashSalesTotal = Math.max(0, (next.cashSalesTotal ?? 0) + delta);
      }
      break;
    case 'sale_event':
      next.salesEvent = Math.max(0, next.salesEvent + delta);
      next.totalIncome = Math.max(0, next.totalIncome + delta);
      if (tx.paymentMethod === 'Cash') {
        next.cashSalesTotal = Math.max(0, (next.cashSalesTotal ?? 0) + delta);
      }
      break;
    case 'sale_room':
      next.salesRoom = Math.max(0, next.salesRoom + delta);
      next.totalIncome = Math.max(0, next.totalIncome + delta);
      if (tx.paymentMethod === 'Cash') {
        next.cashSalesTotal = Math.max(0, (next.cashSalesTotal ?? 0) + delta);
      }
      break;
  }

  if (current.approvalStatus === 'approved') {
    next.approvalStatus = 'reapproval_needed';
    next.changeLogs = [
      ...(next.changeLogs ?? []),
      {
        timestamp: new Date().toISOString(),
        actor: actor.name,
        ...(actor.email ? { actorEmail: actor.email } : {}),
        description: actionLabel,
      },
    ];
  }

  return next;
}

/**
 * Atomically records a financial transaction and updates daily_summaries/{date}.
 * If the day was already approved, automatically flips status to 'reapproval_needed' and logs the change.
 */
export async function recordTransaction(
  input: NewTransactionInput,
  actorInput: string | AuditActor
): Promise<string> {
  if (input.amount <= 0 || !Number.isFinite(input.amount)) {
    throw new Error('Amount must be greater than 0.00.');
  }

  const actor = normalizeActor(actorInput);
  const firestore = requireDb();
  const txRef = doc(collection(firestore, 'transactions'));
  const summaryRef = doc(firestore, 'daily_summaries', input.date);

  await runTransaction(firestore, async (transaction) => {
    const summarySnap = await transaction.get(summaryRef);
    const currentSummary: DailySummary = summarySnap.exists()
      ? (summarySnap.data() as DailySummary)
      : createEmptyDailySummary(input.date);

    let bookingRefPath: { col: 'functions' | 'reservations'; id: string } | null =
      null;
    let currentAdvancePaid = 0;

    if (input.category === 'advance' && input.referenceId) {
      bookingRefPath = {
        col: input.bookingType === 'function' ? 'functions' : 'reservations',
        id: input.referenceId,
      };
      const targetSnap = await transaction.get(
        doc(firestore, bookingRefPath.col, bookingRefPath.id)
      );
      if (targetSnap.exists()) {
        currentAdvancePaid = Number(targetSnap.data().advancePaid ?? 0);
      }
    }

    const nextSummary = applyTransactionToSummary(
      currentSummary,
      input,
      1,
      actor,
      `Added ${input.category} entry (${input.amount.toFixed(2)} LKR)`
    );

    const newTxPayload = {
      ...input,
      id: txRef.id,
      createdBy: input.createdBy || actor.name,
      ...(input.createdByEmail || actor.email
        ? { createdByEmail: input.createdByEmail || actor.email }
        : {}),
      createdAt: Timestamp.now(),
    };

    transaction.set(txRef, newTxPayload);
    transaction.set(summaryRef, nextSummary);

    if (bookingRefPath) {
      transaction.update(doc(firestore, bookingRefPath.col, bookingRefPath.id), {
        advancePaid: currentAdvancePaid + input.amount,
      });
    }
  });

  return txRef.id;
}

export async function updateOpeningPettyCash(
  date: string,
  openingPettyCash: number,
  actorInput: string | AuditActor
): Promise<void> {
  if (openingPettyCash < 0 || !Number.isFinite(openingPettyCash)) {
    throw new Error('Opening petty cash cannot be negative.');
  }

  const actor = normalizeActor(actorInput);
  const firestore = requireDb();
  const summaryRef = doc(firestore, 'daily_summaries', date);
  await runTransaction(firestore, async (transaction) => {
    const snap = await transaction.get(summaryRef);
    const current = snap.exists()
      ? (snap.data() as DailySummary)
      : createEmptyDailySummary(date);

    const next: DailySummary = {
      ...current,
      openingPettyCash,
      openingFloatUpdatedBy: actor.name,
      ...(actor.email ? { openingFloatUpdatedByEmail: actor.email } : {}),
      openingFloatUpdatedAt: Timestamp.now(),
    };
    if (current.approvalStatus === 'approved') {
      next.approvalStatus = 'reapproval_needed';
      next.changeLogs = [
        ...(current.changeLogs ?? []),
        {
          timestamp: new Date().toISOString(),
          actor: actor.name,
          ...(actor.email ? { actorEmail: actor.email } : {}),
          description: `Updated opening petty cash float to ${openingPettyCash.toFixed(2)} LKR`,
        },
      ];
    }
    transaction.set(summaryRef, next);
  });
}

export async function toggleCreditExpenseSettled(
  tx: Transaction,
  isSettled: boolean,
  actorInput: string | AuditActor
): Promise<void> {
  if (tx.category !== 'credit_expense') return;

  const actor = normalizeActor(actorInput);
  const firestore = requireDb();
  const txRef = doc(firestore, 'transactions', tx.id);
  const summaryRef = doc(firestore, 'daily_summaries', tx.date);
  await runTransaction(firestore, async (transaction) => {
    const summarySnap = await transaction.get(summaryRef);
    transaction.update(txRef, {
      isSettled,
      settledBy: actor.name,
      ...(actor.email ? { settledByEmail: actor.email } : {}),
      settledAt: Timestamp.now(),
    });
    if (summarySnap.exists()) {
      const current = summarySnap.data() as DailySummary;
      if (current.approvalStatus === 'approved') {
        transaction.update(summaryRef, {
          approvalStatus: 'reapproval_needed',
          changeLogs: [
            ...(current.changeLogs ?? []),
            {
              timestamp: new Date().toISOString(),
              actor: actor.name,
              ...(actor.email ? { actorEmail: actor.email } : {}),
              description: `Marked credit expense (${tx.supplier}) as ${isSettled ? 'Settled' : 'Unsettled'}`,
            },
          ],
        });
      }
    }
  });
}

export async function deleteTransaction(
  tx: Transaction,
  actorInput: string | AuditActor
): Promise<void> {
  const actor = normalizeActor(actorInput);
  const firestore = requireDb();
  const txRef = doc(firestore, 'transactions', tx.id);
  const summaryRef = doc(firestore, 'daily_summaries', tx.date);

  await runTransaction(firestore, async (transaction) => {
    const summarySnap = await transaction.get(summaryRef);
    const currentSummary = summarySnap.exists()
      ? (summarySnap.data() as DailySummary)
      : createEmptyDailySummary(tx.date);

    let bookingRefPath: { col: 'functions' | 'reservations'; id: string } | null =
      null;
    let currentAdvancePaid = 0;

    if (tx.category === 'advance' && tx.referenceId) {
      bookingRefPath = {
        col: tx.bookingType === 'function' ? 'functions' : 'reservations',
        id: tx.referenceId,
      };
      const targetSnap = await transaction.get(
        doc(firestore, bookingRefPath.col, bookingRefPath.id)
      );
      if (targetSnap.exists()) {
        currentAdvancePaid = Number(targetSnap.data().advancePaid ?? 0);
      }
    }

    const nextSummary = applyTransactionToSummary(
      currentSummary,
      tx,
      -1,
      actor,
      `Deleted ${tx.category} entry (${tx.amount.toFixed(2)} LKR)`
    );

    transaction.delete(txRef);
    transaction.set(summaryRef, nextSummary);

    if (bookingRefPath) {
      transaction.update(doc(firestore, bookingRefPath.col, bookingRefPath.id), {
        advancePaid: Math.max(0, currentAdvancePaid - tx.amount),
      });
    }
  });
}

export async function approveDailySummary(
  date: string,
  approverInput: string | AuditActor
): Promise<void> {
  const approver = normalizeActor(approverInput);
  const firestore = requireDb();
  const summaryRef = doc(firestore, 'daily_summaries', date);
  await runTransaction(firestore, async (transaction) => {
    const snap = await transaction.get(summaryRef);
    const current = snap.exists()
      ? (snap.data() as DailySummary)
      : createEmptyDailySummary(date);

    transaction.set(summaryRef, {
      ...current,
      approvalStatus: 'approved',
      approvedBy: approver.name,
      ...(approver.email ? { approvedByEmail: approver.email } : {}),
      approvedAt: Timestamp.now(),
    });
  });
}

/**
 * Rebuilds daily_summaries/{date} totals directly from the current transactions
 * in Firestore (fixes stale summary totals if records were deleted in Firebase Console).
 */
export async function recalculateDailySummary(date: string): Promise<void> {
  const firestore = requireDb();
  const txSnap = await getDocs(
    query(collection(firestore, 'transactions'), where('date', '==', date))
  );
  const dayTransactions = txSnap.docs.map((d) => ({
    ...(d.data() as Transaction),
    id: d.id,
  }));
  const computed = computeDailyLedgerFromTransactions(dayTransactions);

  const summaryRef = doc(firestore, 'daily_summaries', date);
  await runTransaction(firestore, async (transaction) => {
    const snap = await transaction.get(summaryRef);
    const current = snap.exists()
      ? (snap.data() as DailySummary)
      : createEmptyDailySummary(date);

    transaction.set(summaryRef, {
      ...current,
      ...computed,
    });
  });
}

/**
 * Automatic Double-Booking Prevention before saving a new confirmed function.
 */
export async function createConfirmedFunction(
  input: Omit<HotelFunction, 'id' | 'status'>
): Promise<string> {
  const firestore = requireDb();
  const q = query(
    collection(firestore, 'functions'),
    where('eventDate', '==', input.eventDate),
    where('venueId', '==', input.venueId),
    where('status', '==', 'Confirmed')
  );
  const snap = await getDocs(q);
  const existing = snap.docs.map((d) => ({
    ...(d.data() as HotelFunction),
    id: d.id,
  }));

  const check = checkVenueDoubleBooking(
    existing,
    input.venueId,
    input.eventDate,
    input.timeSlot as FunctionTimeSlot
  );
  if (check.hasConflict) {
    throw new Error(check.reason);
  }

  const fnRef = doc(collection(firestore, 'functions'));
  await setDoc(fnRef, {
    ...input,
    id: fnRef.id,
    status: 'Confirmed',
    createdAt: Timestamp.now(),
  });
  return fnRef.id;
}

export async function cancelConfirmedFunction(
  functionId: string,
  actorInput?: string | AuditActor
): Promise<void> {
  const firestore = requireDb();
  const actor = actorInput ? normalizeActor(actorInput) : undefined;
  await updateDoc(doc(firestore, 'functions', functionId), {
    status: 'Cancelled',
    ...(actor
      ? {
          cancelledBy: actor.name,
          ...(actor.email ? { cancelledByEmail: actor.email } : {}),
          cancelledAt: Timestamp.now(),
        }
      : {}),
  });
}

export async function updateRoomStatus(
  roomId: string,
  status: RoomStatus,
  currentReservationId?: string,
  actorInput?: string | AuditActor
): Promise<void> {
  const firestore = requireDb();
  const actor = actorInput ? normalizeActor(actorInput) : undefined;
  await updateDoc(doc(firestore, 'rooms', roomId), {
    status,
    ...(currentReservationId !== undefined
      ? { currentReservationId }
      : status === 'Vacant'
        ? { currentReservationId: '' }
        : {}),
    ...(actor
      ? {
          statusUpdatedBy: actor.name,
          ...(actor.email ? { statusUpdatedByEmail: actor.email } : {}),
          statusUpdatedAt: Timestamp.now(),
        }
      : {}),
  });
}

export async function upsertReservation(
  input: Omit<Reservation, 'id'> & { id?: string },
  actorInput?: string | AuditActor
): Promise<string> {
  const firestore = requireDb();
  const actor = actorInput ? normalizeActor(actorInput) : undefined;
  const isEdit = Boolean(input.id);
  const resRef = input.id
    ? doc(firestore, 'reservations', input.id)
    : doc(collection(firestore, 'reservations'));

  const now = Timestamp.now();
  const payload: Record<string, unknown> = {
    ...input,
    id: resRef.id,
  };

  if (actor) {
    if (!isEdit) {
      payload.createdBy = actor.name;
      if (actor.email) payload.createdByEmail = actor.email;
      payload.createdAt = now;
    }
    payload.updatedBy = actor.name;
    if (actor.email) payload.updatedByEmail = actor.email;
    payload.updatedAt = now;
  }

  await setDoc(resRef, payload, { merge: true });
  return resRef.id;
}

export async function deleteReservation(reservationId: string): Promise<void> {
  const firestore = requireDb();
  await deleteDoc(doc(firestore, 'reservations', reservationId));
}

export async function addDailyUpdate(
  input: Pick<DailyUpdate, 'date' | 'task' | 'action' | 'contactNumber'>,
  actorInput: string | AuditActor
): Promise<string> {
  const actor = normalizeActor(actorInput);
  const firestore = requireDb();
  const ref = await addDoc(collection(firestore, 'updates'), {
    ...input,
    isCompleted: false,
    createdBy: actor.name,
    ...(actor.email ? { createdByEmail: actor.email } : {}),
    createdAt: Timestamp.now(),
  });
  await updateDoc(ref, { id: ref.id });
  return ref.id;
}

export async function toggleDailyUpdateCompletion(
  updateId: string,
  isCompleted: boolean,
  actorInput: string | AuditActor
): Promise<void> {
  const actor = normalizeActor(actorInput);
  const firestore = requireDb();
  await updateDoc(doc(firestore, 'updates', updateId), {
    isCompleted,
    completedBy: isCompleted ? actor.name : '',
    completedByEmail: isCompleted ? actor.email || '' : '',
    completedAt: isCompleted ? Timestamp.now() : null,
  });
}

export async function deleteDailyUpdate(updateId: string): Promise<void> {
  const firestore = requireDb();
  await deleteDoc(doc(firestore, 'updates', updateId));
}

// System Admin Master Options CRUD (Venues, Expense Categories, Event Types, Booking Sources)
export async function addMasterOption(
  collectionName: MasterOptionCollection,
  name: string
): Promise<string> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Name is required.');

  const firestore = requireDb();
  const ref = doc(collection(firestore, collectionName));
  const payload: MasterOption = {
    id: ref.id,
    name: trimmed,
    isActive: true,
  };
  await setDoc(ref, payload);
  return ref.id;
}

export async function updateMasterOption(
  collectionName: MasterOptionCollection,
  optionId: string,
  patch: Partial<Pick<MasterOption, 'name' | 'isActive'>>
): Promise<void> {
  const firestore = requireDb();
  await updateDoc(doc(firestore, collectionName, optionId), patch);
}

export async function deleteMasterOption(
  collectionName: MasterOptionCollection,
  optionId: string
): Promise<void> {
  const firestore = requireDb();
  await deleteDoc(doc(firestore, collectionName, optionId));
}

export async function addRoom(
  roomNumber: string,
  roomType: RoomType,
  status: RoomStatus = 'Vacant'
): Promise<string> {
  const trimmed = roomNumber.trim();
  if (!trimmed) throw new Error('Room number is required.');

  const firestore = requireDb();
  const ref = doc(collection(firestore, 'rooms'));
  await setDoc(ref, {
    id: ref.id,
    roomNumber: trimmed,
    roomType,
    status,
  });
  return ref.id;
}

export async function updateRoomDetails(
  roomId: string,
  patch: Partial<Pick<Room, 'roomNumber' | 'roomType' | 'status'>>
): Promise<void> {
  const firestore = requireDb();
  await updateDoc(doc(firestore, 'rooms', roomId), patch);
}

export async function deleteRoom(roomId: string): Promise<void> {
  const firestore = requireDb();
  await deleteDoc(doc(firestore, 'rooms', roomId));
}

export async function createStaffUser(input: {
  name: string;
  email: string;
  password: string;
  role: UserRole;
}): Promise<string> {
  const firestore = requireDb();
  const secondaryAuth = getSecondaryAuth();
  const cred = await createUserWithEmailAndPassword(
    secondaryAuth,
    input.email.trim(),
    input.password
  );
  try {
    await updateProfile(cred.user, { displayName: input.name.trim() });
    await setDoc(doc(firestore, 'users', cred.user.uid), {
      name: input.name.trim(),
      email: input.email.trim(),
      role: input.role,
    });
    return cred.user.uid;
  } finally {
    await firebaseSignOut(secondaryAuth);
  }
}

export async function upsertUserRole(user: HotelUser): Promise<void> {
  const firestore = requireDb();
  await setDoc(
    doc(firestore, 'users', user.uid),
    { name: user.name, email: user.email, role: user.role },
    { merge: true }
  );
}

export async function updateUserRole(uid: string, role: UserRole): Promise<void> {
  const firestore = requireDb();
  await updateDoc(doc(firestore, 'users', uid), { role });
}

export async function updateUserProfile(
  uid: string,
  patch: { name: string; email: string; role: UserRole }
): Promise<void> {
  const firestore = requireDb();
  await updateDoc(doc(firestore, 'users', uid), {
    name: patch.name.trim(),
    email: patch.email.trim(),
    role: patch.role,
  });
}

export async function deleteUserProfile(uid: string): Promise<void> {
  const firestore = requireDb();
  await deleteDoc(doc(firestore, 'users', uid));
}
