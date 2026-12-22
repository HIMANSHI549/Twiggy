import { OrderStatus, prisma } from "@twiggy/database";

const nextStatus: Partial<Record<OrderStatus, OrderStatus>> = {
  [OrderStatus.PLACED]: OrderStatus.ACCEPTED,
  [OrderStatus.ACCEPTED]: OrderStatus.PREPARING,
  [OrderStatus.PREPARING]: OrderStatus.OUT_FOR_DELIVERY,
  [OrderStatus.OUT_FOR_DELIVERY]: OrderStatus.DELIVERED,
};

export async function advanceOrderStatus(orderId: string) {
  const current = await prisma.order.findUnique({
    where: { id: orderId },
    select: { id: true, status: true },
  });
  if (!current) return null;
  const next = nextStatus[current.status];
  if (!next) return current;

  await prisma.order.updateMany({
    where: { id: orderId, status: current.status },
    data: { status: next },
  });
  return prisma.order.findUnique({
    where: { id: orderId },
    select: { id: true, status: true },
  });
}

export async function advanceActiveOrders() {
  const activeOrders = await prisma.order.findMany({
    where: {
      status: {
        in: [
          OrderStatus.PLACED,
          OrderStatus.ACCEPTED,
          OrderStatus.PREPARING,
          OrderStatus.OUT_FOR_DELIVERY,
        ],
      },
    },
    select: { id: true },
  });
  for (const order of activeOrders) {
    await advanceOrderStatus(order.id);
  }
  return activeOrders.length;
}
