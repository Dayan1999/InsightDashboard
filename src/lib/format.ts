import type { Timestamp } from 'firebase/firestore';

const lkrFormatter = new Intl.NumberFormat('en-LK', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Formats an amount in Sri Lankan Rupees (Rs.) with comma separators and 2 decimal places.
 */
export function formatLKR(amount: number | undefined | null): string {
  const safe = Number.isFinite(amount) ? Number(amount) : 0;
  if (safe < 0) {
    return `-Rs. ${lkrFormatter.format(Math.abs(safe))}`;
  }
  return `Rs. ${lkrFormatter.format(safe)}`;
}

/**
 * Compact LKR representation for dense calendar cells while preserving 2 decimal places
 * when exact or keeping full clarity on desktop.
 */
export function formatLKRCompact(amount: number | undefined | null): string {
  return formatLKR(amount);
}

/**
 * Returns YYYY-MM-DD in local time for a Date object.
 */
export function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayKey(): string {
  return toDateKey(new Date());
}

export function formatReadableDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatTimestamp(ts?: Timestamp | null): string {
  if (!ts) return '—';
  try {
    const date = typeof ts.toDate === 'function' ? ts.toDate() : new Date();
    return date.toLocaleString('en-LK', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '—';
  }
}
