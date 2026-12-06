import { Router } from "express";
import {
  createSlot,
  getAvailableSlots,
} from "../controllers/appointment.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { authorizeRoles } from "../middleware/authorize.js";

export const slotRouter = Router();

// Patients can browse free slots without logging in.
slotRouter.get("/", getAvailableSlots);

// Only a doctor/counselor can publish a new working time.
slotRouter.post(
  "/",
  authenticate,
  authorizeRoles("COUNSELOR"),
  createSlot
);
