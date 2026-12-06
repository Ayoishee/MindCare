import { Router } from "express";
import {
  bookAppointment,
  getMyAppointments,
  getAllAppointments,
} from "../controllers/appointment.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { authorizeRoles } from "../middleware/authorize.js";

export const appointmentRouter = Router();

// A patient books one of the doctor's available slots.
appointmentRouter.post(
  "/",
  authenticate,
  authorizeRoles("CLIENT"),
  bookAppointment
);

// Patients see their bookings; doctors see their patient schedule.
appointmentRouter.get(
  "/mine",
  authenticate,
  authorizeRoles("CLIENT", "COUNSELOR"),
  getMyAppointments
);

// The admin supervises all appointments but does not create them.
appointmentRouter.get(
  "/",
  authenticate,
  authorizeRoles("ADMIN"),
  getAllAppointments
);
