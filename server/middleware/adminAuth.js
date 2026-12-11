import jwt from "jsonwebtoken";

const getJwtSecret = () => process.env.JWT_SECRET || "mentorlink_quiz_secret";

export function signAdminToken(adminId) {
  return jwt.sign({ role: "admin", adminId }, getJwtSecret(), {
    expiresIn: "12h",
  });
}

export function verifyAdminToken(token) {
  if (!token || typeof token !== "string") return null;
  try {
    const decoded = jwt.verify(token, getJwtSecret());
    if (decoded?.role === "admin") return decoded;
    return null;
  } catch {
    return null;
  }
}

export function requireAdmin(req, res, next) {
  const adminToken = req.headers["x-admin-token"];
  const decoded = verifyAdminToken(adminToken);
  if (!decoded) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  req.admin = decoded;
  next();
}
