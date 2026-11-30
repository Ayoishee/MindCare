import { Router } from "express";
import { getAppointments } from "../controllers/appointment.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { authorizeRoles } from "../middleware/authorize.js";

export const appointmentRouter = Router();

// Express runs these functions from top to bottom:
// 1. authenticate checks the token.
// 2. authorizeRoles checks the role.
// 3. getAppointments sends the response.
appointmentRouter.get(
  "/appointments",
  authenticate,
  authorizeRoles("ADMIN"),
  getAppointments
);
