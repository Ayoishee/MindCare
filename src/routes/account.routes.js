import { Router } from "express";
import {
  register,
  login,
  forgotPassword,
  resetPassword,
  getMe,
  updateMe,
  deleteMe,
} from "../controllers/account.controller.js";
import { authenticate } from "../middleware/authenticate.js";

export const accountsRouter = Router();

// Public routes: the user does not need to be logged in.
accountsRouter.post("/auth/register", register);
accountsRouter.post("/auth/login", login);
accountsRouter.post("/auth/forgot-password", forgotPassword);
accountsRouter.post("/auth/reset-password", resetPassword);

// Protected routes: authenticate runs before the controller.
accountsRouter.get("/users/me", authenticate, getMe);
accountsRouter.patch("/users/me", authenticate, updateMe);
accountsRouter.delete("/users/me", authenticate, deleteMe);
