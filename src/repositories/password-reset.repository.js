import { prisma } from "../config/database.js";

export function removeUnusedPasswordResetCodes(userId) {
  return prisma.passwordResetCode.deleteMany({
    where: { userId, usedAt: null },
  });
}

export function createPasswordResetCode(data) {
  return prisma.passwordResetCode.create({ data });
}

export function findLatestPasswordResetCode(userId) {
  return prisma.passwordResetCode.findFirst({
    where: { userId },
    orderBy: { createdAt: "desc" },
  });
}

export function increasePasswordResetAttempts(id) {
  return prisma.passwordResetCode.update({
    where: { id },
    data: { attempts: { increment: 1 } },
  });
}

export function markPasswordResetCodeUsed(id) {
  return prisma.passwordResetCode.update({
    where: { id },
    data: { usedAt: new Date() },
  });
}
