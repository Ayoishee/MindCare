// This controller runs only after both security checks have passed.
export function getAppointments(req, res) {
  res.json({
    message: "Appointment data retrieved successfully.",
    requestedBy: req.user.id,
    appointments: [
      {
        id: "appointment-1001",
        counselor: "Dr. Samira Khan",
        scheduledFor: "2026-12-05T10:00:00.000Z",
        status: "scheduled",
      },
      {
        id: "appointment-1002",
        counselor: "Dr. Rahim Ahmed",
        scheduledFor: "2026-12-06T14:30:00.000Z",
        status: "confirmed",
      },
    ],
  });
}
