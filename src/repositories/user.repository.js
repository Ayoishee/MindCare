import { prisma } from "../config/database.js";

// Only these fields can appear in account responses.
const publicUserFields = {
  id: true,
  name: true,
  email: true,
  role: true,
  createdAt: true,
};

export function createUser(data) {
  return prisma.user.create({
    data: data,
    select: publicUserFields,
  });
}

export function findUserByEmail(email) {
  return prisma.user.findUnique({
    where: { email: email },
  });
}

export function findUserByGoogleId(googleId) {
  return prisma.user.findUnique({
    where: { googleId },
  });
}

export function linkUserToGoogle(id, googleId) {
  return prisma.user.update({
    where: { id },
    data: { googleId },
    select: publicUserFields,
  });
}

export function createGoogleUser(data) {
  return prisma.user.create({
    data,
    select: publicUserFields,
  });
}

export function findPublicUserById(id) {
  return prisma.user.findUnique({
    where: { id: id },
    select: publicUserFields,
  });
}

export function findAuthenticatedUserById(id) {
  return prisma.user.findUnique({
    where: { id },
    select: { id: true, role: true },
  });
}

export function updateUser(id, data) {
  return prisma.user.update({
    where: { id: id },
    data: data,
    select: publicUserFields,
  });
}

export function updateUserPassword(id, passwordHash) {
  return prisma.user.update({
    where: { id },
    data: { passwordHash },
  });
}

export function deleteUser(id) {
  return prisma.user.delete({
    where: { id: id },
  });
}
