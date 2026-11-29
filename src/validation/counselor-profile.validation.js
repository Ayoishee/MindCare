import { z } from "zod";

// Rules used when a counselor creates a complete profile.
export const createProfileSchema = z.object({
  bio: z.string().trim().min(1).max(2000),
  specialty: z.string().trim().min(1).max(100),
  yearsOfExperience: z.int32().nonnegative(),
}).strict();

function hasAProfileChange(data) {
  return data.bio !== undefined
    || data.specialty !== undefined
    || data.yearsOfExperience !== undefined;
}

// partial() makes every profile field optional during an update.
export const updateProfileSchema = createProfileSchema
  .partial()
  .refine(
    hasAProfileChange,
    "Provide a bio, specialty, or years of experience to update."
  );

export const directoryQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
}).strict();
