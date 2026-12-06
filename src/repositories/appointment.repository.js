import { prisma } from "../config/database.js";

const slotDetails = {
  counselor: {
    select: {
      id: true,
      name: true,
      counselorProfile: {
        select: { specialty: true },
      },
    },
  },
};

const appointmentDetails = {
  slot: true,
  client: {
    select: { id: true, name: true, email: true },
  },
  counselor: {
    select: { id: true, name: true },
  },
};

export function createAvailabilitySlot(counselorId, startsAt, endsAt) {
  return prisma.availabilitySlot.create({
    data: { counselorId, startsAt, endsAt },
    include: slotDetails,
  });
}

export function findOverlappingSlot(counselorId, startsAt, endsAt) {
  return prisma.availabilitySlot.findFirst({
    where: {
      counselorId,
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt },
    },
  });
}

export function listAvailableSlots(counselorId) {
  return prisma.availabilitySlot.findMany({
    where: {
      ...(counselorId ? { counselorId } : {}),
      endsAt: { gt: new Date() },
      appointment: null,
    },
    include: slotDetails,
    orderBy: { startsAt: "asc" },
  });
}

export function findSlotForBooking(slotId) {
  return prisma.availabilitySlot.findUnique({
    where: { id: slotId },
    include: { appointment: true },
  });
}

export function createAppointment(clientId, slot) {
  return prisma.appointment.create({
    data: {
      slotId: slot.id,
      clientId,
      counselorId: slot.counselorId,
    },
    include: appointmentDetails,
  });
}

export function listClientAppointments(clientId) {
  return prisma.appointment.findMany({
    where: { clientId },
    include: appointmentDetails,
    orderBy: { slot: { startsAt: "asc" } },
  });
}

export function listCounselorAppointments(counselorId) {
  return prisma.appointment.findMany({
    where: { counselorId },
    include: appointmentDetails,
    orderBy: { slot: { startsAt: "asc" } },
  });
}

export function listEveryAppointment() {
  return prisma.appointment.findMany({
    include: appointmentDetails,
    orderBy: { slot: { startsAt: "asc" } },
  });
}
