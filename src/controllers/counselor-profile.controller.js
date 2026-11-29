import {
  requireCounselor,
  createCounselorProfile,
  findAllProfiles,
  findProfile,
  updateOwnProfile,
  updateOwnedProfileById,
  deleteOwnProfile,
  deleteOwnedProfileById,
} from "../services/counselor-profile.service.js";
import {
  createProfileSchema,
  updateProfileSchema,
  directoryQuerySchema,
} from "../validation/counselor-profile.validation.js";

export async function createProfile(req, res) {
  requireCounselor(req.user, "create");
  const input = createProfileSchema.parse(req.body);
  const profile = await createCounselorProfile(req.user.id, input);
  res.status(201).json({ profile });
}

export async function listProfiles(req, res) {
  const input = directoryQuerySchema.parse(req.query);
  const profiles = await findAllProfiles(input.search);
  res.json({ profiles });
}

export async function getProfile(req, res) {
  const profile = await findProfile(req.params.id);
  res.json({ profile });
}

export async function updateMyProfile(req, res) {
  requireCounselor(req.user, "update");
  const input = updateProfileSchema.parse(req.body);
  const profile = await updateOwnProfile(req.user.id, input);
  res.json({ profile });
}

export async function updateProfileById(req, res) {
  requireCounselor(req.user, "update");
  const input = updateProfileSchema.parse(req.body);
  const profile = await updateOwnedProfileById(
    req.user.id,
    req.params.id,
    input
  );
  res.json({ profile });
}

export async function deleteMyProfile(req, res) {
  requireCounselor(req.user, "delete");
  await deleteOwnProfile(req.user.id);
  res.status(204).end();
}

export async function deleteProfileById(req, res) {
  requireCounselor(req.user, "delete");
  await deleteOwnedProfileById(req.user.id, req.params.id);
  res.status(204).end();
}
