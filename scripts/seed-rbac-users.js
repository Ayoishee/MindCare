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
    name: "RBAC Customer",
    email: "customer@mindcare.test",
    password: "CustomerPassword123!",
    role: "CUSTOMER",
  },
];

try {
  for (const demoUser of demoUsers) {
    const passwordHash = await bcrypt.hash(demoUser.password, 10);

    await prisma.user.upsert({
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
  }

  console.log("Created or refreshed the ADMIN and CUSTOMER lab users.");
} finally {
  await prisma.$disconnect();
}
