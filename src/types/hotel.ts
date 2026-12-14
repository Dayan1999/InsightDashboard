import type { Timestamp } from 'firebase/firestore';

export type UserRole =
  | 'front_office'
  | 'hotel_manager'
  | 'head_office'
  | 'system_admin';

export interface HotelUser {
  uid: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface MasterOption {
  id: string;
  name: string;
  isActive: boolean;
}

export type Venue = MasterOption;
export type ExpenseCategoryOption = MasterOption;
export type EventTypeOption = MasterOption;
export type BookingSourceOption = MasterOption;

export type RoomType = 'Single' | 'Double' | 'Triple' | 'Family';
export type RoomStatus = 'Vacant' | 'Occupied' | 'Cleaning in Progress';

export interface Room {
  id: string;
  roomNumber: string;
  roomType: RoomType;
  status: RoomStatus;
  currentReservationId?: string;
  statusUpdatedBy?: string;
  statusUpdatedByEmail?: string;
  statusUpdatedAt?: Timestamp;
}

export type MealBasis = 'RO' | 'BB' | 'HB' | 'FB';

export interface Reservation {
  id: string;
  guestName: string;
  roomNumber: string;
  roomType: RoomType;
  pax: number;
  checkIn: string; // YYYY-MM-DD
  checkOut: string; // YYYY-MM-DD
  status: RoomStatus;
  basis: MealBasis;
  bookingSource: string;
  totalAmount: number;
  advancePaid: number;
  createdBy?: string;
  createdByEmail?: string;
  createdAt?: Timestamp;
  updatedBy?: string;
  updatedByEmail?: string;
  updatedAt?: Timestamp;
}

export type FunctionTimeSlot = 'Morning' | 'Day' | 'Night' | 'Full Day';
export type FunctionStatus = 'Confirmed' | 'Cancelled';

export interface HotelFunction {
  id: string;
  name: string;
  eventDate: string; // YYYY-MM-DD
  venueId: string;
  venueName: string;
  timeSlot: FunctionTimeSlot;
  eventType: string;
  pax: number;
  totalPackageAmount: number;
  advancePaid: number;
  status: FunctionStatus;
  createdBy: string;
  createdByEmail?: string;
  createdAt?: Timestamp;
  cancelledBy?: string;
  cancelledByEmail?: string;
  cancelledAt?: Timestamp;
}

export type TransactionCategory =
  | 'petty_cash'
  | 'credit_expense'
  | 'advance'
  | 'sale_restaurant'
  | 'sale_pub'
  | 'sale_event'
  | 'sale_room';

export type PaymentMethod =
  | 'Cash'
  | 'Card'
  | 'Bank Transfer'
  | 'Credit'
  | 'Room Charge';

export interface TransactionBase {
  id: string;
  date: string; // YYYY-MM-DD
  createdAt: Timestamp;
  createdBy: string;
  createdByEmail?: string;
  category: TransactionCategory;
  amount: number;
  paymentMethod: PaymentMethod;
}

export interface PettyCashTransaction extends TransactionBase {
  category: 'petty_cash';
  reason: string;
  handoverTo: string;
  expenseCategory: string;
}

export interface CreditExpenseTransaction extends TransactionBase {
  category: 'credit_expense';
  supplier: string;
  product: string;
  dueDate: string; // YYYY-MM-DD
  isSettled: boolean;
  settledBy?: string;
  settledByEmail?: string;
  settledAt?: Timestamp;
}

export interface AdvanceTransaction extends TransactionBase {
  category: 'advance';
  bookingType: 'function' | 'room';
  referenceId: string;
  referenceName: string;
}

export interface RestaurantSaleTransaction extends TransactionBase {
  category: 'sale_restaurant';
}

export interface PubSaleTransaction extends TransactionBase {
  category: 'sale_pub';
}

export interface EventSaleTransaction extends TransactionBase {
  category: 'sale_event';
  functionId: string;
  eventName: string;
}

export interface RoomSaleTransaction extends TransactionBase {
  category: 'sale_room';
  roomType: RoomType;
  roomNumber: string;
  guestName: string;
  pax: number;
  roomStatus: string;
}

export type Transaction =
  | PettyCashTransaction
  | CreditExpenseTransaction
  | AdvanceTransaction
  | RestaurantSaleTransaction
  | PubSaleTransaction
  | EventSaleTransaction
  | RoomSaleTransaction;

export type NewTransactionInput =
  | Omit<PettyCashTransaction, 'id' | 'createdAt'>
  | Omit<CreditExpenseTransaction, 'id' | 'createdAt'>
  | Omit<AdvanceTransaction, 'id' | 'createdAt'>
  | Omit<RestaurantSaleTransaction, 'id' | 'createdAt'>
  | Omit<PubSaleTransaction, 'id' | 'createdAt'>
  | Omit<EventSaleTransaction, 'id' | 'createdAt'>
  | Omit<RoomSaleTransaction, 'id' | 'createdAt'>;

export interface DailyUpdate {
  id: string;
  date: string; // YYYY-MM-DD
  task: string;
  action: string;
  contactNumber: string;
  isCompleted: boolean;
  createdBy?: string;
  createdByEmail?: string;
  completedBy?: string;
  completedByEmail?: string;
  completedAt?: Timestamp;
  createdAt: Timestamp;
}

export type ApprovalStatus = 'pending' | 'approved' | 'reapproval_needed';

export interface SummaryChangeLog {
  timestamp: string;
  actor: string;
  actorEmail?: string;
  description: string;
}

export interface DailySummary {
  date: string; // YYYY-MM-DD
  approvalStatus: ApprovalStatus;
  approvedBy?: string;
  approvedByEmail?: string;
  approvedAt?: Timestamp;
  openingPettyCash: number;
  openingFloatUpdatedBy?: string;
  openingFloatUpdatedByEmail?: string;
  openingFloatUpdatedAt?: Timestamp;
  totalPettyCashSpent: number;
  totalCreditExpenses: number;
  totalAdvancesCash: number;
  totalAdvancesBankCard: number;
  salesRestaurant: number;
  salesPub: number;
  salesEvent: number;
  salesRoom: number;
  totalIncome: number;
  totalExpenses: number;
  cashSalesTotal?: number;
  changeLogs?: SummaryChangeLog[];
}

export const ROLE_LABELS: Record<UserRole, string> = {
  front_office: 'Front Office',
  hotel_manager: 'Hotel Manager',
  head_office: 'Head Office',
  system_admin: 'System Admin',
};
