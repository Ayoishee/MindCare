import {
  beforeAll,
  beforeEach,
  afterAll,
  describe,
  it,
  expect,
} from "vitest";

import request from "supertest";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

let app;
let prisma;
let loginWithGoogle;
let testDirectory;

const account = {
  name: "Asshifa",
  email: "asshifa@example.com",
  password: "Learning123!",
};

function applyTestMigrations(databasePath) {
  const migrationsPath = fileURLToPath(
    new URL("../prisma/migrations/", import.meta.url)
  );
  const migrationNames = readdirSync(migrationsPath, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  // Run the migration SQL on the temporary database inside the test worker.
  const database = new DatabaseSync(databasePath);
  try {
    for (const name of migrationNames) {
      const sql = readFileSync(path.join(migrationsPath, name, "migration.sql"), "utf8");
      database.exec(sql);
    }
  } finally {
    database.close();
  }
}

beforeAll(async () => {
  testDirectory = mkdtempSync(
    path.join(tmpdir(), "mindcare-test-")
  );

  const databasePath = path
    .join(testDirectory, "test.db")
    .replaceAll("\\", "/");

  // Override the development settings before importing the app.
  process.env.DATABASE_URL = `file:${databasePath}`;
  process.env.JWT_SECRET =
    "test-only-mindcare-secret-at-least-32-characters";
  process.env.NODE_ENV = "test";
  process.env.PASSWORD_RESET_DEBUG_CODE = "true";

  applyTestMigrations(databasePath);
  ({ app } = await import("../src/app.js"));
  ({ prisma } = await import("../src/config/database.js"));
  ({ loginWithGoogle } = await import("../src/services/account.service.js"));
}, 60000);

beforeEach(async () => {
  // This Prisma client connects only to the temporary database.
  await prisma.user.deleteMany();
});

afterAll(async () => {
  await prisma?.$disconnect();

  if (testDirectory) {
    rmSync(testDirectory, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 100,
    });
  }
});

async function registerAndLogin(input = account) {
  const registration = await request(app)
    .post("/api/auth/register")
    .send(input)
    .expect(201);

  const login = await request(app)
    .post("/api/auth/login")
    .send({
      email: input.email,
      password: input.password,
    })
    .expect(200);

  return {
    user: registration.body.user,
    token: login.body.token,
  };
}

describe("Account API integration tests", () => {
  it("creates an account and stores a hashed password", async () => {
    const response = await request(app)
      .post("/api/auth/register")
      .send(account)
      .expect(201);

    expect(response.body.user.email).toBe(account.email);
    expect(response.body.user.role).toBe("CLIENT");
    expect(response.body.user).not.toHaveProperty("password");
    expect(response.body.user).not.toHaveProperty("passwordHash");

    const stored = await prisma.user.findUnique({
      where: { email: account.email },
    });

    expect(stored.passwordHash).not.toBe(account.password);

    const matches = await bcrypt.compare(
      account.password,
      stored.passwordHash
    );

    expect(matches).toBe(true);
  });

  it("allows counselor registration", async () => {
    const response = await request(app)
      .post("/api/auth/register")
      .send({ ...account, role: "COUNSELOR" })
      .expect(201);

    expect(response.body.user.role).toBe("COUNSELOR");
  });

  it("rejects duplicate emails regardless of case", async () => {
    await registerAndLogin();

    await request(app)
      .post("/api/auth/register")
      .send({
        ...account,
        email: account.email.toUpperCase(),
      })
      .expect(409);

    expect(await prisma.user.count()).toBe(1);
  });

  it.each([
    { name: "" },
    { email: "invalid-email" },
    { password: "123" },
    { role: "ADMIN" },
    { password: "a".repeat(73) },
  ])("rejects invalid registration: %j", async (invalid) => {
    await request(app)
      .post("/api/auth/register")
      .send({ ...account, ...invalid })
      .expect(400);

    expect(await prisma.user.count()).toBe(0);
  });

  it("returns a usable token that expires in one hour", async () => {
    const { user, token } = await registerAndLogin();

    const payload = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    expect(payload.sub).toBe(user.id);
    expect(payload.role).toBe(user.role);
    expect(payload.exp - payload.iat).toBe(3600);

    const response = await request(app)
      .get("/api/users/me")
      .auth(token, { type: "bearer" })
      .expect(200);

    expect(response.body.user.id).toBe(user.id);
    expect(response.body.user).not.toHaveProperty("passwordHash");
  });

  it("rejects the wrong password and unknown email", async () => {
    await registerAndLogin();

    await request(app)
      .post("/api/auth/login")
      .send({
        email: account.email,
        password: "WrongPassword123!",
      })
      .expect(401);

    await request(app)
      .post("/api/auth/login")
      .send({
        email: "missing@example.com",
        password: account.password,
      })
      .expect(401);
  });

  it.each(["get", "patch", "delete"])(
    "requires login for %s /api/users/me",
    async (method) => {
      await request(app)[method]("/api/users/me")
        .send({ name: "Changed" })
        .expect(401);
    }
  );

  it("rejects invalid and expired tokens", async () => {
    const { user } = await registerAndLogin();

    await request(app)
      .get("/api/users/me")
      .auth("invalid-token", { type: "bearer" })
      .expect(401);

    const expiredToken = jwt.sign(
      {},
      process.env.JWT_SECRET,
      {
        subject: user.id,
        expiresIn: -1,
      }
    );

    await request(app)
      .get("/api/users/me")
      .auth(expiredToken, { type: "bearer" })
      .expect(401);
  });

  it("updates the name and persists the change", async () => {
    const { token } = await registerAndLogin();

    await request(app)
      .patch("/api/users/me")
      .auth(token, { type: "bearer" })
      .send({ name: "Asshifa Updated" })
      .expect(200);

    const response = await request(app)
      .get("/api/users/me")
      .auth(token, { type: "bearer" })
      .expect(200);

    expect(response.body.user.name).toBe("Asshifa Updated");
  });

  it("updates the password and rejects the old password", async () => {
    const { token } = await registerAndLogin();

    await request(app)
      .patch("/api/users/me")
      .auth(token, { type: "bearer" })
      .send({ password: "NewPassword123!" })
      .expect(200);

    await request(app)
      .post("/api/auth/login")
      .send({
        email: account.email,
        password: account.password,
      })
      .expect(401);

    await request(app)
      .post("/api/auth/login")
      .send({
        email: account.email,
        password: "NewPassword123!",
      })
      .expect(200);
  });

  it.each([
    {},
    { role: "COUNSELOR" },
    { email: "another@example.com" },
    { password: "short" },
    { name: "" },
  ])("rejects invalid updates: %j", async (changes) => {
    const { token } = await registerAndLogin();

    await request(app)
      .patch("/api/users/me")
      .auth(token, { type: "bearer" })
      .send(changes)
      .expect(400);
  });

  it("cannot update another account by submitting its ID", async () => {
    const first = await registerAndLogin();

    const second = await registerAndLogin({
      ...account,
      name: "Other User",
      email: "other@example.com",
    });

    await request(app)
      .patch("/api/users/me")
      .auth(first.token, { type: "bearer" })
      .send({
        id: second.user.id,
        name: "Unauthorized Change",
      })
      .expect(400);

    const response = await request(app)
      .get("/api/users/me")
      .auth(second.token, { type: "bearer" })
      .expect(200);

    expect(response.body.user.name).toBe("Other User");
  });

  it("deletes only the logged-in account", async () => {
    const first = await registerAndLogin();

    const second = await registerAndLogin({
      ...account,
      email: "other@example.com",
    });

    await request(app)
      .delete("/api/users/me")
      .auth(first.token, { type: "bearer" })
      .expect(204);

    const deleted = await prisma.user.findUnique({
      where: { id: first.user.id },
    });

    expect(deleted).toBeNull();

    await request(app)
      .get("/api/users/me")
      .auth(first.token, { type: "bearer" })
      .expect(401);

    await request(app)
      .get("/api/users/me")
      .auth(second.token, { type: "bearer" })
      .expect(200);

    await request(app)
      .post("/api/auth/login")
      .send({
        email: account.email,
        password: account.password,
      })
      .expect(401);
  });

  it("completes the full create-read-update-delete lifecycle", async () => {
    // CREATE and LOGIN
    const { token } = await registerAndLogin();

    // READ
    const initial = await request(app)
      .get("/api/users/me")
      .auth(token, { type: "bearer" })
      .expect(200);

    expect(initial.body.user.name).toBe("Asshifa");

    // UPDATE
    await request(app)
      .patch("/api/users/me")
      .auth(token, { type: "bearer" })
      .send({ name: "Lifecycle Updated" })
      .expect(200);

    // Confirm the update was saved.
    const updated = await request(app)
      .get("/api/users/me")
      .auth(token, { type: "bearer" })
      .expect(200);

    expect(updated.body.user.name).toBe("Lifecycle Updated");

    // DELETE
    await request(app)
      .delete("/api/users/me")
      .auth(token, { type: "bearer" })
      .expect(204);

    // Confirm deletion in both database and API.
    expect(await prisma.user.count()).toBe(0);

    await request(app)
      .get("/api/users/me")
      .auth(token, { type: "bearer" })
      .expect(401);
  });
});

describe("Local and Google login integration tests", () => {
  it("keeps local email and password login available", async () => {
    const { token, user } = await registerAndLogin();
    const payload = jwt.verify(token, process.env.JWT_SECRET);

    expect(payload.sub).toBe(user.id);
    expect(payload.role).toBe("CLIENT");
  });

  it("starts Google OAuth with state, PKCE, and an HttpOnly cookie", async () => {
    process.env.GOOGLE_CLIENT_ID = "example-client-id.apps.googleusercontent.com";
    process.env.GOOGLE_CLIENT_SECRET = "test-google-secret";
    process.env.GOOGLE_REDIRECT_URI =
      "http://localhost:3000/api/oauth/google/callback";

    try {
      const response = await request(app)
        .get("/api/oauth/google")
        .expect(302);

      const location = new URL(response.headers.location);
      expect(location.origin).toBe("https://accounts.google.com");
      expect(location.searchParams.get("response_type")).toBe("code");
      expect(location.searchParams.get("state")).toBeTruthy();
      expect(location.searchParams.get("code_challenge")).toBeTruthy();
      expect(location.searchParams.get("code_challenge_method")).toBe("S256");

      const [cookie] = response.headers["set-cookie"];
      expect(cookie).toContain("mindcare_google_oauth=");
      expect(cookie).toContain("HttpOnly");
      expect(cookie).toContain("SameSite=Lax");
    } finally {
      delete process.env.GOOGLE_CLIENT_ID;
      delete process.env.GOOGLE_CLIENT_SECRET;
      delete process.env.GOOGLE_REDIRECT_URI;
    }
  });

  it("reports that Google login needs configuration", async () => {
    await request(app)
      .get("/api/oauth/google")
      .expect(503, { message: "Google login is not configured." });
  });

  it("rejects an incomplete or cancelled Google callback", async () => {
    await request(app)
      .get("/api/oauth/google/callback")
      .expect(401, { message: "Invalid Google login response." });

    await request(app)
      .get("/api/oauth/google/callback?error=access_denied")
      .expect(401, { message: "Google login was cancelled." });
  });

  it("links a verified Google identity to an existing local email", async () => {
    const local = await registerAndLogin();
    const googleLogin = await loginWithGoogle({
      googleId: "google-subject-123",
      email: account.email,
      name: account.name,
    });

    expect(googleLogin.user.id).toBe(local.user.id);
    expect(googleLogin.user.role).toBe("CLIENT");

    const stored = await prisma.user.findUnique({
      where: { id: local.user.id },
    });
    expect(stored.googleId).toBe("google-subject-123");
  });

  it("creates a CLIENT account for a new verified Google identity", async () => {
    const googleLogin = await loginWithGoogle({
      googleId: "new-google-subject",
      email: "google-client@mindcare.test",
      name: "Google Client",
    });

    expect(googleLogin.user).toMatchObject({
      email: "google-client@mindcare.test",
      name: "Google Client",
      role: "CLIENT",
    });

    const payload = jwt.verify(googleLogin.token, process.env.JWT_SECRET);
    expect(payload.sub).toBe(googleLogin.user.id);
    expect(payload.role).toBe("CLIENT");
  });
});

describe("Password reset integration tests", () => {
  it("emails a code, resets the password, and rejects code reuse", async () => {
    await registerAndLogin();

    const forgot = await request(app)
      .post("/api/auth/forgot-password")
      .send({ email: account.email })
      .expect(200);

    expect(forgot.body.message).toContain("reset code has been sent");
    expect(forgot.body.resetCode).toMatch(/^\d{6}$/);

    const storedCode = await prisma.passwordResetCode.findFirst();
    expect(storedCode.codeHash).not.toBe(forgot.body.resetCode);

    await request(app)
      .post("/api/auth/reset-password")
      .send({
        email: account.email,
        code: forgot.body.resetCode,
        newPassword: "ResetPassword123!",
      })
      .expect(200, { message: "Password reset successfully." });

    await request(app)
      .post("/api/auth/login")
      .send({ email: account.email, password: account.password })
      .expect(401);

    await request(app)
      .post("/api/auth/login")
      .send({ email: account.email, password: "ResetPassword123!" })
      .expect(200);

    await request(app)
      .post("/api/auth/reset-password")
      .send({
        email: account.email,
        code: forgot.body.resetCode,
        newPassword: "AnotherPassword123!",
      })
      .expect(400, { message: "Invalid or expired reset code." });
  });

  it("rejects an incorrect or expired reset code", async () => {
    await registerAndLogin();

    await request(app)
      .post("/api/auth/forgot-password")
      .send({ email: account.email })
      .expect(200);

    await request(app)
      .post("/api/auth/reset-password")
      .send({
        email: account.email,
        code: "000000",
        newPassword: "ResetPassword123!",
      })
      .expect(400, { message: "Invalid or expired reset code." });

    await prisma.passwordResetCode.updateMany({
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const reset = await prisma.passwordResetCode.findFirst();
    await request(app)
      .post("/api/auth/reset-password")
      .send({
        email: account.email,
        code: "123456",
        newPassword: "ResetPassword123!",
      })
      .expect(400, { message: "Invalid or expired reset code." });

    expect(reset).toBeTruthy();
  });

  it("does not reveal whether an email is registered", async () => {
    const response = await request(app)
      .post("/api/auth/forgot-password")
      .send({ email: "unknown@example.com" })
      .expect(200);

    expect(response.body).toEqual({
      message: "If an account exists for that email, a reset code has been sent.",
    });
    expect(await prisma.passwordResetCode.count()).toBe(0);
  });
});

describe("Appointment RBAC integration tests", () => {
  async function createRoleUser(role) {
    const email = `${role.toLowerCase()}@mindcare.test`;
    const password = `${role}Password123!`;
    const passwordHash = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        name: `${role} User`,
        email,
        passwordHash,
        role,
      },
    });

    const login = await request(app)
      .post("/api/auth/login")
      .send({ email, password })
      .expect(200);

    return { user, token: login.body.token };
  }

  async function createDoctorWithSlot() {
    const doctor = await createRoleUser("COUNSELOR");

    await prisma.counselorProfile.create({
      data: {
        userId: doctor.user.id,
        bio: "Doctor profile for the appointment test.",
        specialty: "Stress management",
        yearsOfExperience: 5,
      },
    });

    const startsAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const endsAt = new Date(startsAt.getTime() + 30 * 60 * 1000);

    const response = await request(app)
      .post("/api/slots")
      .auth(doctor.token, { type: "bearer" })
      .send({
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
      })
      .expect(201);

    return { ...doctor, slot: response.body.slot };
  }

  it("completes the doctor-slot and patient-booking workflow", async () => {
    const doctor = await createDoctorWithSlot();
    const client = await createRoleUser("CLIENT");
    const admin = await createRoleUser("ADMIN");

    const available = await request(app)
      .get("/api/slots")
      .expect(200);
    expect(available.body.slots).toHaveLength(1);

    const booking = await request(app)
      .post("/api/appointments")
      .auth(client.token, { type: "bearer" })
      .send({ slotId: doctor.slot.id })
      .expect(201);
    expect(booking.body.appointment).toMatchObject({
      clientId: client.user.id,
      counselorId: doctor.user.id,
      status: "BOOKED",
    });

    const clientView = await request(app)
      .get("/api/appointments/mine")
      .auth(client.token, { type: "bearer" })
      .expect(200);
    expect(clientView.body.appointments).toHaveLength(1);

    const doctorView = await request(app)
      .get("/api/appointments/mine")
      .auth(doctor.token, { type: "bearer" })
      .expect(200);
    expect(doctorView.body.appointments[0].client.name).toBe("CLIENT User");

    const adminView = await request(app)
      .get("/api/appointments")
      .auth(admin.token, { type: "bearer" })
      .expect(200);
    expect(adminView.body.appointments).toHaveLength(1);

    const remainingSlots = await request(app)
      .get("/api/slots")
      .expect(200);
    expect(remainingSlots.body.slots).toHaveLength(0);
  });

  it("prevents two patients from booking the same slot", async () => {
    const doctor = await createDoctorWithSlot();
    const firstClient = await createRoleUser("CLIENT");
    const secondClient = await registerAndLogin({
      ...account,
      name: "Second Client",
      email: "second-client@mindcare.test",
    });

    await request(app)
      .post("/api/appointments")
      .auth(firstClient.token, { type: "bearer" })
      .send({ slotId: doctor.slot.id })
      .expect(201);

    await request(app)
      .post("/api/appointments")
      .auth(secondClient.token, { type: "bearer" })
      .send({ slotId: doctor.slot.id })
      .expect(409, { message: "This slot has already been booked." });
  });

  it("enforces the client, counselor, and admin responsibilities", async () => {
    const client = await createRoleUser("CLIENT");
    const doctor = await createRoleUser("COUNSELOR");
    const admin = await createRoleUser("ADMIN");

    await request(app)
      .post("/api/slots")
      .auth(client.token, { type: "bearer" })
      .send({})
      .expect(403);

    await request(app)
      .post("/api/appointments")
      .auth(doctor.token, { type: "bearer" })
      .send({})
      .expect(403);

    await request(app)
      .get("/api/appointments")
      .auth(client.token, { type: "bearer" })
      .expect(403);

    await request(app)
      .post("/api/appointments")
      .auth(admin.token, { type: "bearer" })
      .send({})
      .expect(403);
  });

  it("returns 401 for missing, invalid, and expired tokens", async () => {
    const { user } = await createRoleUser("ADMIN");

    await request(app).get("/api/appointments").expect(401);

    await request(app)
      .get("/api/appointments")
      .auth("not-a-jwt", { type: "bearer" })
      .expect(401);

    const expiredToken = jwt.sign(
      { role: "ADMIN" },
      process.env.JWT_SECRET,
      {
        subject: user.id,
        expiresIn: -1,
      }
    );

    await request(app)
      .get("/api/appointments")
      .auth(expiredToken, { type: "bearer" })
      .expect(401);
  });
});

describe("Counselor profile API integration tests", () => {
  const directory = "/api/counselor-profiles";
  const ownProfile = "/api/counselor-profiles/me";
  const profile = {
    bio: "A sample counselor profile.",
    specialty: "Stress management",
    yearsOfExperience: 5,
  };

  it("creates, lists, reads, updates, and deletes a profile by ID", async () => {
    const counselor = await registerAndLogin({
      ...account,
      role: "COUNSELOR",
    });
    const other = await registerAndLogin({
      ...account,
      name: "Other Counselor",
      email: "other-counselor@example.com",
      role: "COUNSELOR",
    });

    for (const token of [counselor.token, other.token]) {
      await request(app)
        .post(directory)
        .auth(token, { type: "bearer" })
        .send(profile)
        .expect(201);
    }

    await request(app)
      .post(directory)
      .auth(counselor.token, { type: "bearer" })
      .send(profile)
      .expect(409, { message: "This counselor already has a profile." });

    const matching = await request(app)
      .get(directory)
      .query({ search: `  ${account.name}  ` })
      .expect(200);

    expect(matching.body.profiles).toHaveLength(1);
    const [listedProfile] = matching.body.profiles;
    expect(listedProfile.user).toEqual({ name: account.name });

    const profileById = `${directory}/${listedProfile.id}`;
    const detail = await request(app).get(profileById).expect(200);
    expect(detail.body.profile).toEqual(listedProfile);

    await request(app)
      .patch(profileById)
      .auth(other.token, { type: "bearer" })
      .send({ specialty: "Attempted change" })
      .expect(403);
    await request(app)
      .delete(profileById)
      .auth(other.token, { type: "bearer" })
      .expect(403);
    await request(app).get(profileById).expect(200, detail.body);

    const updated = await request(app)
      .patch(profileById)
      .auth(counselor.token, { type: "bearer" })
      .send({ specialty: "Sleep support" })
      .expect(200);

    expect(updated.body.profile).toMatchObject({
      ...profile,
      userId: counselor.user.id,
      specialty: "Sleep support",
    });

    const matchingSpecialty = await request(app)
      .get(directory)
      .query({ search: "Sleep" })
      .expect(200);
    expect(matchingSpecialty.body.profiles.map(({ userId }) => userId))
      .toEqual([counselor.user.id]);

    await request(app)
      .delete(profileById)
      .auth(counselor.token, { type: "bearer" })
      .expect(204, "");

    const notFound = { message: "Counselor profile not found." };
    await request(app).get(profileById).expect(404, notFound);
    await request(app)
      .patch(profileById)
      .auth(counselor.token, { type: "bearer" })
      .send({ specialty: "Sleep support" })
      .expect(404, notFound);
    await request(app)
      .delete(profileById)
      .auth(counselor.token, { type: "bearer" })
      .expect(404, notFound);

    const remaining = await request(app).get(directory).expect(200);
    expect(remaining.body.profiles).toHaveLength(1);
    expect(remaining.body.profiles[0]).toMatchObject({
      ...profile,
      userId: other.user.id,
    });

    await request(app)
      .get("/api/users/me")
      .auth(counselor.token, { type: "bearer" })
      .expect(200);
  });

  it("requires a counselor login to create, update, or delete a profile", async () => {
    const { token } = await registerAndLogin();

    await request(app).post(directory).send(profile).expect(401);
    await request(app)
      .post(directory)
      .auth(token, { type: "bearer" })
      .send(profile)
      .expect(403);

    const profileById = `${directory}/missing-profile`;
    for (const method of ["patch", "delete"]) {
      await request(app)[method](profileById).expect(401);
      await request(app)[method](profileById)
        .auth(token, { type: "bearer" })
        .expect(403);
    }
  });

  it("rejects invalid fields when creating a profile", async () => {
    const { token } = await registerAndLogin({
      ...account,
      role: "COUNSELOR",
    });

    for (const fields of [
      { bio: "   " },
      { specialty: "" },
      { yearsOfExperience: -1 },
      { yearsOfExperience: 1.5 },
      { yearsOfExperience: 2_147_483_648 },
      { userId: "another-user" },
    ]) {
      await request(app)
        .post(directory)
        .auth(token, { type: "bearer" })
        .send({ ...profile, ...fields })
        .expect(400);
    }

    await request(app).get(directory).expect(200, { profiles: [] });
  });

  it("validates profile updates and reports missing profiles", async () => {
    const { token } = await registerAndLogin({
      ...account,
      role: "COUNSELOR",
    });

    for (const body of [{}, { userId: "other-user" }, { yearsOfExperience: -1 }]) {
      await request(app)
        .patch(ownProfile)
        .auth(token, { type: "bearer" })
        .send(body)
        .expect(400);
    }

    const notFound = { message: "Counselor profile not found." };
    await request(app)
      .patch(ownProfile)
      .auth(token, { type: "bearer" })
      .send({ bio: "Updated bio" })
      .expect(404, notFound);
    await request(app)
      .delete(ownProfile)
      .auth(token, { type: "bearer" })
      .expect(404, notFound);
  });

  it("still accepts /me for updating and deleting one's own profile", async () => {
    const { token } = await registerAndLogin({
      ...account,
      role: "COUNSELOR",
    });

    await request(app)
      .post(directory)
      .auth(token, { type: "bearer" })
      .send(profile)
      .expect(201);
    const updated = await request(app)
      .patch(ownProfile)
      .auth(token, { type: "bearer" })
      .send({ yearsOfExperience: 0 })
      .expect(200);
    expect(updated.body.profile.yearsOfExperience).toBe(0);
    await request(app)
      .delete(ownProfile)
      .auth(token, { type: "bearer" })
      .expect(204, "");
  });

  it("deletes a profile when its owner deletes their account", async () => {
    const { token } = await registerAndLogin({
      ...account,
      role: "COUNSELOR",
    });

    const created = await request(app)
      .post(directory)
      .auth(token, { type: "bearer" })
      .send(profile)
      .expect(201);
    const profileById = `${directory}/${created.body.profile.id}`;
    await request(app).get(profileById).expect(200);
    await request(app)
      .delete("/api/users/me")
      .auth(token, { type: "bearer" })
      .expect(204, "");
    await request(app).get(profileById).expect(404);
  });
});
