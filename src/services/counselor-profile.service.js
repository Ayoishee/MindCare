import {
  createProfile,
  listProfiles,
  findProfileById,
  findProfileByUserId,
  updateProfile,
  deleteProfile,
} from "../repositories/counselor-profile.repository.js";
import { HttpError } from "../utils/http-error.js";

export function requireCounselor(user, action) {
  if (user.role !== "COUNSELOR") {
    throw new HttpError(403, `Only counselors can ${action} profiles.`);
  }
}

export async function createCounselorProfile(userId, input) {
  try {
    return await createProfile(userId, input);
  } catch (error) {
    // P2002 means a unique value already exists in the database.
    if (error && error.code === "P2002") {
      throw new HttpError(409, "This counselor already has a profile.");
    }

    throw error;
  }
}

export function findAllProfiles(search) {
  return listProfiles(search);
}

export async function findProfile(id) {
  const profile = await findProfileById(id);

  if (!profile) {
    throw new HttpError(404, "Counselor profile not found.");
  }

  return profile;
}

export async function updateOwnProfile(userId, input) {
  const profile = await findProfileByUserId(userId);

  if (!profile) {
    throw new HttpError(404, "Counselor profile not found.");
  }

  return updateProfile(profile.id, input);
}

export async function updateOwnedProfileById(userId, profileId, input) {
  const profile = await findProfileById(profileId);

  if (!profile) {
    throw new HttpError(404, "Counselor profile not found.");
  }

  if (profile.userId !== userId) {
    throw new HttpError(403, "You can only modify your own counselor profile.");
  }

  return updateProfile(profileId, input);
}

export async function deleteOwnProfile(userId) {
  const profile = await findProfileByUserId(userId);

  if (!profile) {
    throw new HttpError(404, "Counselor profile not found.");
  }

  await deleteProfile(profile.id);
}

export async function deleteOwnedProfileById(userId, profileId) {
  const profile = await findProfileById(profileId);

  if (!profile) {
    throw new HttpError(404, "Counselor profile not found.");
  }

  if (profile.userId !== userId) {
    throw new HttpError(403, "You can only modify your own counselor profile.");
  }

  await deleteProfile(profileId);
}
