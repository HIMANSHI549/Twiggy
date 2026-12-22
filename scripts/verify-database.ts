import { prisma } from "@twiggy/database";

async function main() {
  const [restaurants, dishes, closedRestaurants] = await Promise.all([
    prisma.restaurant.count(),
    prisma.dish.count(),
    prisma.restaurant.count({ where: { isOpen: false } }),
  ]);

  console.log(JSON.stringify({ restaurants, dishes, closedRestaurants }, null, 2));
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
