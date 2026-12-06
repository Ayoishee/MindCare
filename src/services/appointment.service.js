import {
  createAvailabilitySlot,
  findOverlappingSlot,
  listAvailableSlots,
  findSlotForBooking,
  createAppointment,
  listClientAppointments,
  listCounselorAppointments,
  listEveryAppointment,
} from "../repositories/appointment.repository.js";
import { findProfileByUserId } from "../repositories/counselor-profile.repository.js";
import { HttpError } from "../utils/http-error.js";

export async function publishSlot(counselorId, input) {
  const profile = await findProfileByUserId(counselorId);

  if (!profile) {
    throw new HttpError(403, "Create your counselor profile before adding slots.");
  }

  const startsAt = new Date(input.startsAt);
  const endsAt = new Date(input.endsAt);

  if (startsAt <= new Date()) {
    throw new HttpError(400, "A slot must start in the future.");
  }

  if (endsAt <= startsAt) {
    throw new HttpError(400, "The slot end time must be after its start time.");
  }

  const overlap = await findOverlappingSlot(counselorId, startsAt, endsAt);

  if (overlap) {
    throw new HttpError(409, "This slot overlaps another one of your slots.");
  }

  return createAvailabilitySlot(counselorId, startsAt, endsAt);
}

export function findAvailableSlots(counselorId) {
  return listAvailableSlots(counselorId);
}

export async function bookSlot(clientId, slotId) {
  const slot = await findSlotForBooking(slotId);

  if (!slot || slot.endsAt <= new Date()) {
    throw new HttpError(404, "Available slot not found.");
  }

  if (slot.appointment) {
    throw new HttpError(409, "This slot has already been booked.");
  }

  try {
    return await createAppointment(clientId, slot);
  } catch (error) {
    // The unique slotId database rule also prevents simultaneous double booking.
    if (error && error.code === "P2002") {
      throw new HttpError(409, "This slot has already been booked.");
    }

    throw error;
  }
}

export function findMyAppointments(user) {
  if (user.role === "CLIENT") {
    return listClientAppointments(user.id);
  }

  return listCounselorAppointments(user.id);
}

export function findAllAppointments() {
  return listEveryAppointment();
}
