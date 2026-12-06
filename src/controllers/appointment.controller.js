import {
  publishSlot,
  findAvailableSlots,
  bookSlot,
  findMyAppointments,
  findAllAppointments,
} from "../services/appointment.service.js";
import {
  createSlotSchema,
  listSlotsQuerySchema,
  bookAppointmentSchema,
} from "../validation/appointment.validation.js";

export async function createSlot(req, res) {
  const input = createSlotSchema.parse(req.body);
  const slot = await publishSlot(req.user.id, input);
  res.status(201).json({ slot });
}

export async function getAvailableSlots(req, res) {
  const input = listSlotsQuerySchema.parse(req.query);
  const slots = await findAvailableSlots(input.counselorId);
  res.json({ slots });
}

export async function bookAppointment(req, res) {
  const input = bookAppointmentSchema.parse(req.body);
  const appointment = await bookSlot(req.user.id, input.slotId);
  res.status(201).json({ appointment });
}

export async function getMyAppointments(req, res) {
  const appointments = await findMyAppointments(req.user);
  res.json({ appointments });
}

export async function getAllAppointments(req, res) {
  const appointments = await findAllAppointments();
  res.json({ appointments });
}
