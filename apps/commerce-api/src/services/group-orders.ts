import { Prisma, GroupOrderStatus, prisma } from "@twiggy/database";
import { assertBudget, assertDishAllowed } from "@twiggy/guardrails";
import { HttpError } from "../errors.js";

function fail(code: string, message: string): never { throw new HttpError(409, code, message); }

async function memberGroup(tx: Prisma.TransactionClient, userId: string, id: string) {
  const group = await tx.groupOrder.findFirst({
    where: { id, members: { some: { userId } } },
    include: {
      members: { include: { user: { select: { id: true, name: true } } } },
      cartItems: { include: { dish: { include: { restaurant: true } } } },
    },
  });
  if (!group) throw new HttpError(404, "GROUP_NOT_FOUND", "Group was not found.");
  return group;
}

function requireOpen(status: GroupOrderStatus) {
  if (status !== GroupOrderStatus.OPEN) fail("GROUP_CLOSED", "This group is no longer open.");
}

export async function createGroup(userId: string, restaurantId: string) {
  const restaurant = await prisma.restaurant.findUnique({ where: { id: restaurantId } });
  if (!restaurant?.isOpen) fail("RESTAURANT_CLOSED", "Choose an open restaurant.");
  const group = await prisma.groupOrder.create({
    data: { organizerId: userId, restaurantId, members: { create: { userId } } },
  });
  return getGroup(userId, group.id);
}

export async function joinGroup(userId: string, inviteToken: string) {
  return prisma.$transaction(async tx => {
    const group = await tx.groupOrder.findUnique({ where: { inviteToken } });
    if (!group) throw new HttpError(404, "GROUP_NOT_FOUND", "Group was not found.");
    requireOpen(group.status);
    await tx.groupMember.upsert({
      where: { groupOrderId_userId: { groupOrderId: group.id, userId } },
      create: { groupOrderId: group.id, userId }, update: {},
    });
    return { id: group.id };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function listGroups(userId: string) {
  return prisma.groupOrder.findMany({
    where: { members: { some: { userId } } },
    select: { id: true, restaurantId: true, status: true, createdAt: true, organizerId: true },
    orderBy: { createdAt: "desc" },
  });
}

export async function getGroup(userId: string, id: string) {
  const group = await memberGroup(prisma, userId, id);
  const restaurant = group.restaurantId
    ? await prisma.restaurant.findUnique({ where: { id: group.restaurantId }, select: { id: true, name: true, isOpen: true } })
    : null;
  const confirmation = group.status === GroupOrderStatus.PLACED ? await prisma.orderConfirmation.findFirst({
    where: { userId: group.organizerId, usedAt: { not: null }, snapshot: { path: ["group", "id"], equals: id } },
    select: { id: true },
  }) : null;
  const order = confirmation ? await prisma.order.findUnique({ where: { confirmationId: confirmation.id }, select: { id: true, status: true, total: true } }) : null;
  return {
    order, id: group.id, status: group.status, restaurant, organizer: group.organizerId === userId,
    organizerName: group.members.find(m => m.userId === group.organizerId)?.user.name,
    inviteToken: group.organizerId === userId ? group.inviteToken : undefined,
    members: group.members.map(m => ({ id: m.userId, name: m.user.name })),
    items: group.cartItems.map(i => ({
      ownerId: i.ownerUserId, ownerName: group.members.find(m => m.userId === i.ownerUserId)?.user.name ?? "Member",
      mine: i.ownerUserId === userId, dishId: i.dishId, name: i.dish.name,
      quantity: i.quantity, unitPrice: i.dish.price, lineTotal: i.quantity * i.dish.price,
    })),
    total: group.cartItems.reduce((sum, i) => sum + i.quantity * i.dish.price, 0),
  };
}

export async function setGroupItem(userId: string, id: string, dishId: string, quantity: number) {
  await prisma.$transaction(async tx => {
    const group = await memberGroup(tx, userId, id);
    requireOpen(group.status);
    const [dish, profile] = await Promise.all([
      tx.dish.findUnique({ where: { id: dishId }, include: { restaurant: true } }),
      tx.userProfile.findUnique({ where: { userId } }),
    ]);
    if (!dish || dish.restaurantId !== group.restaurantId) fail("GROUP_RESTAURANT_MISMATCH", "Choose a dish from the group restaurant.");
    if (!profile) fail("PROFILE_REQUIRED", "Complete your dietary profile first.");
    assertDishAllowed(profile, dish, dish.restaurant);
    const ownTotal = group.cartItems.filter(i => i.ownerUserId === userId && i.dishId !== dishId)
      .reduce((sum, i) => sum + i.quantity * i.dish.price, 0) + dish.price * quantity;
    assertBudget(profile, ownTotal);
    await tx.groupCartItem.upsert({
      where: { groupOrderId_ownerUserId_dishId: { groupOrderId: id, ownerUserId: userId, dishId } },
      create: { groupOrderId: id, ownerUserId: userId, dishId, quantity },
      update: { quantity },
    });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  return getGroup(userId, id);
}

export async function removeGroupItem(userId: string, id: string, dishId: string) {
  await prisma.$transaction(async tx => {
    const group = await memberGroup(tx, userId, id);
    requireOpen(group.status);
    await tx.groupCartItem.deleteMany({ where: { groupOrderId: id, ownerUserId: userId, dishId } });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  return getGroup(userId, id);
}

export async function getGroupOrderForCheckout(tx: Prisma.TransactionClient, userId: string, id: string) {
  const group = await memberGroup(tx, userId, id);
  requireOpen(group.status);
  if (group.organizerId !== userId) fail("ORGANIZER_REQUIRED", "Only the organizer can check out.");
  if (!group.cartItems.length) fail("GROUP_EMPTY", "Add dishes before checking out.");
  const profiles = await tx.userProfile.findMany({
    where: { userId: { in: [...new Set([userId, ...group.cartItems.map(i => i.ownerUserId)])] } },
  });
  const profile = profiles.find(p => p.userId === userId);
  if (!profile) fail("PROFILE_REQUIRED", "The organizer needs a dietary profile.");
  const totals = new Map<string, number>();
  const aggregated = new Map<string, { dishId: string; quantity: number; dish: typeof group.cartItems[number]["dish"] }>();
  for (const item of group.cartItems) {
    const member = profiles.find(p => p.userId === item.ownerUserId);
    if (!member || !group.members.some(m => m.userId === item.ownerUserId)) fail("PROFILE_REQUIRED", "A member profile is missing.");
    if (item.dish.restaurantId !== group.restaurantId) fail("GROUP_RESTAURANT_MISMATCH", "Group dishes must share a restaurant.");
    assertDishAllowed(member, item.dish, item.dish.restaurant);
    totals.set(item.ownerUserId, (totals.get(item.ownerUserId) ?? 0) + item.dish.price * item.quantity);
    const existing = aggregated.get(item.dishId);
    if (existing) existing.quantity += item.quantity;
    else aggregated.set(item.dishId, { dishId: item.dishId, quantity: item.quantity, dish: item.dish });
  }
  for (const [memberId, total] of totals) assertBudget(profiles.find(p => p.userId === memberId)!, total);
  const items = [...aggregated.values()].sort((a,b) => a.dishId.localeCompare(b.dishId));
  const subtotal = items.reduce((sum, item) => sum + item.dish.price * item.quantity, 0);
  assertBudget(profile, subtotal);
  const contributions = group.cartItems.map(i => ({
    ownerUserId: i.ownerUserId, dishId: i.dishId, quantity: i.quantity,
  })).sort((a,b) => (a.ownerUserId + ":" + a.dishId).localeCompare(b.ownerUserId + ":" + b.dishId));
  return {
    cart: { items }, profile, restaurant: items[0].dish.restaurant, subtotal,
    group: { id, contributions },
  };
}
