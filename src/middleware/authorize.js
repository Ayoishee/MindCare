// Authentication answers "Who is making this request?"
// Authorization answers "Is that user allowed to do this?"
export function authorizeRoles(...allowedRoles) {
  return function authorize(req, res, next) {
    // This guard is normally placed after authenticate. Keep this check so a
    // route cannot accidentally turn a missing login into a 403 response.
    if (!req.auth) {
      return res.status(401).json({
        message: "Login required.",
      });
    }

    if (!allowedRoles.includes(req.auth.role)) {
      return res.status(403).json({
        message: "You do not have permission to access this resource.",
      });
    }

    next();
  };
}
