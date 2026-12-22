import path from "node:path";
import dotenv from "dotenv";

async function main() {
  dotenv.config({ path: path.resolve(process.cwd(), ".env") });
  const { prisma } = await import("@twiggy/database");
  try {
    const [restaurants, dishes, closedRestaurants] = await Promise.all([
      prisma.restaurant.count(),
      prisma.dish.count(),
      prisma.restaurant.count({ where: { isOpen: false } }),
    ]);

    console.log(JSON.stringify({ restaurants, dishes, closedRestaurants }, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
