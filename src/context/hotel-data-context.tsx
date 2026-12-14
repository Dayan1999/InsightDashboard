'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  collection,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { useAuth } from '@/context/auth-context';
import { db, isFirebaseConfigured } from '@/lib/firebase/config';
import type {
  BookingSourceOption,
  DailySummary,
  DailyUpdate,
  EventTypeOption,
  ExpenseCategoryOption,
  HotelFunction,
  HotelUser,
  Reservation,
  Room,
  Transaction,
  Venue,
} from '@/types/hotel';

interface HotelDataContextValue {
  users: HotelUser[];
  venues: Venue[];
  expenseCategories: ExpenseCategoryOption[];
  eventTypes: EventTypeOption[];
  bookingSources: BookingSourceOption[];
  rooms: Room[];
  reservations: Reservation[];
  functions: HotelFunction[];
  transactions: Transaction[];
  updates: DailyUpdate[];
  dailySummaries: Record<string, DailySummary>;
  dataLoading: boolean;
  dataError: string | null;
}

const HotelDataContext = createContext<HotelDataContextValue | null>(null);

export function HotelDataProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [users, setUsers] = useState<HotelUser[]>([]);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [expenseCategories, setExpenseCategories] = useState<ExpenseCategoryOption[]>([]);
  const [eventTypes, setEventTypes] = useState<EventTypeOption[]>([]);
  const [bookingSources, setBookingSources] = useState<BookingSourceOption[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [functions, setFunctions] = useState<HotelFunction[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [updates, setUpdates] = useState<DailyUpdate[]>([]);
  const [dailySummaries, setDailySummaries] = useState<Record<string, DailySummary>>({});
  const [dataLoading, setDataLoading] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !isFirebaseConfigured || !db) {
      setDataLoading(false);
      return;
    }

    const firestore = db;
    const unsubs: Array<() => void> = [];
    setDataError(null);

    const handleSnapError = (colName: string) => (err: Error) => {
      setDataError(
        `Firestore permission error on "${colName}": ${err.message}. Publish the latest firestore.rules in Firebase Console.`
      );
      setDataLoading(false);
    };

    unsubs.push(
      onSnapshot(
        collection(firestore, 'venues'),
        (snap) => {
          const list = snap.docs.map((d) => ({ ...(d.data() as Venue), id: d.id }));
          list.sort((a, b) => a.name.localeCompare(b.name));
          setVenues(list);
        },
        handleSnapError('venues')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(firestore, 'expense_categories'),
        (snap) => {
          const list = snap.docs.map((d) => ({
            ...(d.data() as ExpenseCategoryOption),
            id: d.id,
          }));
          list.sort((a, b) => a.name.localeCompare(b.name));
          setExpenseCategories(list);
        },
        handleSnapError('expense_categories')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(firestore, 'event_types'),
        (snap) => {
          const list = snap.docs.map((d) => ({
            ...(d.data() as EventTypeOption),
            id: d.id,
          }));
          list.sort((a, b) => a.name.localeCompare(b.name));
          setEventTypes(list);
        },
        handleSnapError('event_types')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(firestore, 'booking_sources'),
        (snap) => {
          const list = snap.docs.map((d) => ({
            ...(d.data() as BookingSourceOption),
            id: d.id,
          }));
          list.sort((a, b) => a.name.localeCompare(b.name));
          setBookingSources(list);
        },
        handleSnapError('booking_sources')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(firestore, 'rooms'),
        (snap) => {
          const list = snap.docs.map((d) => ({ ...(d.data() as Room), id: d.id }));
          list.sort((a, b) =>
            a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true })
          );
          setRooms(list);
        },
        handleSnapError('rooms')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(firestore, 'reservations'),
        (snap) => {
          setReservations(
            snap.docs.map((d) => ({ ...(d.data() as Reservation), id: d.id }))
          );
        },
        handleSnapError('reservations')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(firestore, 'functions'),
        (snap) => {
          setFunctions(
            snap.docs.map((d) => ({ ...(d.data() as HotelFunction), id: d.id }))
          );
        },
        handleSnapError('functions')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(firestore, 'transactions'), orderBy('createdAt', 'desc')),
        (snap) => {
          setTransactions(
            snap.docs.map((d) => ({ ...(d.data() as Transaction), id: d.id }))
          );
        },
        handleSnapError('transactions')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(firestore, 'updates'), orderBy('createdAt', 'desc')),
        (snap) => {
          setUpdates(
            snap.docs.map((d) => ({ ...(d.data() as DailyUpdate), id: d.id }))
          );
        },
        handleSnapError('updates')
      )
    );

    // head_office can ONLY query approved daily_summaries per Firestore Security Rules
    const summaryQuery =
      user.role === 'head_office'
        ? query(
            collection(firestore, 'daily_summaries'),
            where('approvalStatus', '==', 'approved')
          )
        : collection(firestore, 'daily_summaries');

    unsubs.push(
      onSnapshot(
        summaryQuery,
        (snap) => {
          const map: Record<string, DailySummary> = {};
          snap.docs.forEach((d) => {
            map[d.id] = d.data() as DailySummary;
          });
          setDailySummaries(map);
          setDataLoading(false);
        },
        handleSnapError('daily_summaries')
      )
    );

    if (user.role === 'system_admin') {
      unsubs.push(
        onSnapshot(
          collection(firestore, 'users'),
          (snap) => {
            setUsers(
              snap.docs.map((d) => {
                const data = d.data() as Partial<HotelUser>;
                return {
                  uid: d.id,
                  name: data.name || '',
                  email: data.email || '',
                  role: data.role || 'front_office',
                };
              })
            );
          },
          handleSnapError('users')
        )
      );
    } else {
      setUsers([user]);
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [user]);

  return (
    <HotelDataContext.Provider
      value={{
        users,
        venues,
        expenseCategories,
        eventTypes,
        bookingSources,
        rooms,
        reservations,
        functions,
        transactions,
        updates,
        dailySummaries,
        dataLoading,
        dataError,
      }}
    >
      {children}
    </HotelDataContext.Provider>
  );
}

export function useHotelData() {
  const ctx = useContext(HotelDataContext);
  if (!ctx) throw new Error('useHotelData must be used inside HotelDataProvider');
  return ctx;
}
