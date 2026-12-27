import { createApp } from "./app.js";
import { prisma } from "@twiggy/database";
import { advanceActiveOrders } from "./services/order-simulator.js";

const port = Number(process.env.PORT ?? 4000);
const app = createApp();
const simulatorIntervalMs = Number(process.env.ORDER_SIMULATOR_INTERVAL_MS ?? 30000);
if (!Number.isInteger(simulatorIntervalMs) || simulatorIntervalMs < 1000) {
  throw new Error("ORDER_SIMULATOR_INTERVAL_MS must be an integer of at least 1000.");
}
const server = app.listen({ port: port, host: process.env.TWIGGY_LISTEN_HOST }, () => {
  console.log(`Twiggy Commerce API listening on port ${port}`);
});
const simulatorInterval =
  process.env.ORDER_SIMULATOR_ENABLED === "false"
    ? undefined
    : setInterval(() => {
        void advanceActiveOrders().catch((error: unknown) => {
          console.error("Order simulator tick failed", error);
        });
      }, simulatorIntervalMs);
simulatorInterval?.unref();

async function shutdown() {
  if (simulatorInterval) clearInterval(simulatorInterval);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
