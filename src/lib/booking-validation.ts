import type { FunctionTimeSlot, HotelFunction } from '@/types/hotel';

export interface DoubleBookingCheckResult {
  hasConflict: boolean;
  reason?: string;
  conflictingFunction?: HotelFunction;
}

/**
 * Checks whether booking (venueId, eventDate, timeSlot) conflicts with any Confirmed function.
 * Rules:
 * 1. Exact timeSlot already booked on that venue/date.
 * 2. A 'Full Day' event is already booked on that venue/date.
 * 3. Booking 'Full Day' when 'Morning', 'Day', or 'Night' is already booked on that venue/date.
 */
export function checkVenueDoubleBooking(
  existingFunctions: HotelFunction[],
  venueId: string,
  eventDate: string,
  timeSlot: FunctionTimeSlot,
  excludeFunctionId?: string
): DoubleBookingCheckResult {
  const confirmedSameVenueDate = existingFunctions.filter(
    (fn) =>
      fn.status === 'Confirmed' &&
      fn.venueId === venueId &&
      fn.eventDate === eventDate &&
      fn.id !== excludeFunctionId
  );

  for (const existing of confirmedSameVenueDate) {
    if (existing.timeSlot === timeSlot) {
      return {
        hasConflict: true,
        conflictingFunction: existing,
        reason: `Double-booking blocked: "${existing.name}" (${existing.eventType}) is already confirmed at ${existing.venueName} for the ${timeSlot} slot on ${eventDate}.`,
      };
    }

    if (existing.timeSlot === 'Full Day') {
      return {
        hasConflict: true,
        conflictingFunction: existing,
        reason: `Double-booking blocked: "${existing.name}" already holds a Full Day reservation at ${existing.venueName} on ${eventDate}.`,
      };
    }

    if (timeSlot === 'Full Day') {
      return {
        hasConflict: true,
        conflictingFunction: existing,
        reason: `Double-booking blocked: Cannot book Full Day at ${existing.venueName} on ${eventDate} because "${existing.name}" is already booked for the ${existing.timeSlot} slot.`,
      };
    }
  }

  return { hasConflict: false };
}
