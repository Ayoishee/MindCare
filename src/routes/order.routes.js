import { Router } from "express";
import { getOrders } from "../controllers/order.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { authorizeRoles } from "../middleware/authorize.js";

export const orderRouter = Router();

// Express runs these functions from top to bottom:
// 1. authenticate checks the token.
// 2. authorizeRoles checks the role.
// 3. getOrders sends the response.
orderRouter.get(
  "/order",
  authenticate,
  authorizeRoles("ADMIN"),
  getOrders
);
