import { Router } from "express";
import {
  beginGoogleLogin,
  completeGoogleLogin,
} from "../controllers/oauth.controller.js";

export const oauthRouter = Router();

// Open this route in a browser to begin Google login.
oauthRouter.get("/google", beginGoogleLogin);

// Google redirects the browser here after consent.
oauthRouter.get("/google/callback", completeGoogleLogin);
