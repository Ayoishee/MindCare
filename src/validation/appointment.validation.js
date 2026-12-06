import { z } from "zod";

export const createSlotSchema = z.object({
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }),
}).strict();

export const listSlotsQuerySchema = z.object({
  counselorId: z.string().uuid().optional(),
}).strict();

export const bookAppointmentSchema = z.object({
  slotId: z.string().uuid(),
}).strict();
