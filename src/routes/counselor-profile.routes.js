import { Router } from "express";
import {
  createProfile,
  listProfiles,
  getProfile,
  updateMyProfile,
  updateProfileById,
  deleteMyProfile,
  deleteProfileById,
} from "../controllers/counselor-profile.controller.js";
import { authenticate } from "../middleware/authenticate.js";

export const counselorProfilesRouter = Router();

// Anyone can browse the counselor directory.
counselorProfilesRouter.get("/", listProfiles);
counselorProfilesRouter.get("/:id", getProfile);

// A logged-in counselor can create and manage their own profile.
counselorProfilesRouter.post("/", authenticate, createProfile);
counselorProfilesRouter.patch("/me", authenticate, updateMyProfile);
counselorProfilesRouter.patch("/:id", authenticate, updateProfileById);
counselorProfilesRouter.delete("/me", authenticate, deleteMyProfile);
counselorProfilesRouter.delete("/:id", authenticate, deleteProfileById);
