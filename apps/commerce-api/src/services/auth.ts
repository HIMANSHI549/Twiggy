import bcrypt from "bcryptjs";
import jwt, { type SignOptions } from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import { Diet, prisma } from "@twiggy/database";
import { jwtExpiresIn, jwtSecret } from "../config.js";
import { HttpError } from "../errors.js";

const bcryptRounds = 12;

const dietMap: Record<string, Diet> = {
  veg: Diet.VEG,
  vegan: Diet.VEGAN,
  nonveg: Diet.NONVEG,
  jain: Diet.JAIN,
  eggetarian: Diet.EGGETARIAN,
};

export function createAccessToken(userId: string): string {
  return jwt.sign({}, jwtSecret(), {
    subject: userId,
    expiresIn: jwtExpiresIn() as SignOptions["expiresIn"],
  });
}

export async function registerUser(input: {
  email: string;
  password: string;
  name: string;
  diet: string;
  allergens: string[];
  city?: string;
  deliveryAddress?: string;
  latitude?: number;
  longitude?: number;
  defaultBudget?: number;
}) {
  const passwordHash = await bcrypt.hash(input.password, bcryptRounds);
  const user = await prisma.user.create({
    data: {
      email: input.email.trim().toLowerCase(),
      passwordHash,
      name: input.name.trim(),
      profile: {
        create: {
          diet: dietMap[input.diet],
          allergens: input.allergens,
          city: input.city,
          deliveryAddress: input.deliveryAddress,
          latitude: input.latitude,
          longitude: input.longitude,
          defaultBudget: input.defaultBudget,
        },
      },
    },
    select: { id: true },
  });

  return { userId: user.id, token: createAccessToken(user.id) };
}

export async function loginUser(email: string, password: string) {
  const user = await prisma.user.findUnique({
    where: { email: email.trim().toLowerCase() },
    select: { id: true, passwordHash: true },
  });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new HttpError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
  }
  return { userId: user.id, token: createAccessToken(user.id) };
}

export async function createEvaluationUser(input: {
  diet: "veg" | "vegan" | "jain" | "eggetarian" | "nonveg";
  allergens: string[];
  city: string;
  budget: number;
}): Promise<string> {
  const nonce = randomUUID();
  const passwordHash = await bcrypt.hash(randomUUID(), bcryptRounds);
  const user = await prisma.user.create({
    data: {
      email: `eval-${nonce}@twiggy.local`,
      passwordHash,
      name: "Evaluation User",
      profile: {
        create: {
          diet: dietMap[input.diet],
          allergens: input.allergens,
          city: input.city,
          defaultBudget: input.budget,
        },
      },
    },
    select: { id: true },
  });
  return createAccessToken(user.id);
}

export async function getProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      name: true,
      createdAt: true,
      profile: true,
    },
  });
  if (!user) throw new HttpError(404, "USER_NOT_FOUND", "User was not found.");
  return user;
}
