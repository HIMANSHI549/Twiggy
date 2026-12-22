import { createApp } from "./app.js";
import { prisma } from "@twiggy/database";

const port = Number(process.env.PORT ?? 4000);
const app = createApp();
const server = app.listen(port, () => {
  console.log(`Twiggy Commerce API listening on port ${port}`);
});

async function shutdown() {
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
