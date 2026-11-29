import { app } from "./app.js";
import { prisma } from "./config/database.js";

const port = Number(process.env.PORT || 3000);

// Connect to SQLite before accepting HTTP requests.
await prisma.$connect();

app.listen(port, () => {
  console.log(
    `MindCare API running at http://localhost:${port}`
  );
});
