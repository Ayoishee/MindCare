import { prisma } from "../config/database.js";

const counselorNameInclude = {
  user: { select: { name: true } },
};

export function createProfile(userId, data) {
  return prisma.counselorProfile.create({
    data: {
      userId: userId,
      bio: data.bio,
      specialty: data.specialty,
      yearsOfExperience: data.yearsOfExperience,
    },
  });
}

export function listProfiles(search) {
  // With no search text, return the complete directory.
  if (!search) {
    return prisma.counselorProfile.findMany({
      include: counselorNameInclude,
    });
  }

  // Otherwise match either the specialty or the counselor's name.
  return prisma.counselorProfile.findMany({
    where: {
      OR: [
        { specialty: { contains: search } },
        { user: { name: { contains: search } } },
      ],
    },
    include: counselorNameInclude,
  });
}

export function findProfileById(id) {
  return prisma.counselorProfile.findUnique({
    where: { id },
    include: counselorNameInclude,
  });
}

export function findProfileByUserId(userId) {
  return prisma.counselorProfile.findUnique({
    where: { userId: userId },
  });
}

export function updateProfile(id, data) {
  return prisma.counselorProfile.update({
    where: { id: id },
    data,
  });
}

export function deleteProfile(id) {
  return prisma.counselorProfile.delete({
    where: { id: id },
  });
}
