import bcrypt from "bcryptjs";
import { prisma } from "../src/config/database.js";

const demoUsers = [
  {
    name: "RBAC Admin",
    email: "admin@mindcare.test",
    password: "AdminPassword123!",
    role: "ADMIN",
  },
  {
    name: "Demo Patient",
    email: "client@mindcare.test",
    password: "ClientPassword123!",
    role: "CLIENT",
  },
  {
    name: "Dr. Samira Khan",
    email: "doctor@mindcare.test",
    password: "DoctorPassword123!",
    role: "COUNSELOR",
  },
];

try {
  const savedUsers = {};

  for (const demoUser of demoUsers) {
    const passwordHash = await bcrypt.hash(demoUser.password, 10);

    const savedUser = await prisma.user.upsert({
      where: { email: demoUser.email },
      update: {
        name: demoUser.name,
        passwordHash,
        role: demoUser.role,
      },
      create: {
        name: demoUser.name,
        email: demoUser.email,
        passwordHash,
        role: demoUser.role,
      },
    });

    savedUsers[demoUser.role] = savedUser;
  }

  const doctor = savedUsers.COUNSELOR;
  const client = savedUsers.CLIENT;

  await prisma.counselorProfile.upsert({
    where: { userId: doctor.id },
    update: {
      bio: "Demo counselor profile for appointment testing.",
      specialty: "Stress management",
      yearsOfExperience: 6,
    },
    create: {
      userId: doctor.id,
      bio: "Demo counselor profile for appointment testing.",
      specialty: "Stress management",
      yearsOfExperience: 6,
    },
  });

  // Reset only the demo appointment data so the Postman collection can be
  // run repeatedly without finding an already-booked slot.
  await prisma.appointment.deleteMany({
    where: {
      OR: [
        { clientId: client.id },
        { counselorId: doctor.id },
      ],
    },
  });
  await prisma.availabilitySlot.deleteMany({
    where: { counselorId: doctor.id },
  });

  await prisma.availabilitySlot.createMany({
    data: [
      {
        counselorId: doctor.id,
        startsAt: new Date("2035-01-15T10:00:00.000Z"),
        endsAt: new Date("2035-01-15T10:30:00.000Z"),
      },
      {
        counselorId: doctor.id,
        startsAt: new Date("2035-01-15T11:00:00.000Z"),
        endsAt: new Date("2035-01-15T11:30:00.000Z"),
      },
    ],
  });

  console.log("Created the ADMIN, CLIENT, and COUNSELOR demo workflow.");
} finally {
  await prisma.$disconnect();
}
