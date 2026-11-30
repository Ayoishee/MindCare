// This controller runs only after both security checks have passed.
export function getOrders(req, res) {
  res.json({
    message: "Order data retrieved successfully.",
    requestedBy: req.user.id,
    orders: [
      { id: "order-1001", status: "pending" },
      { id: "order-1002", status: "completed" },
    ],
  });
}
