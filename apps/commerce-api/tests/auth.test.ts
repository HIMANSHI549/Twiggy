import { afterAll, afterEach, describe, expect, it } from "vitest";
import request from "supertest";
import { prisma } from "@twiggy/database";
import { createApp } from "../src/app.js";

const app = createApp();
const createdUserIds: string[] = [];

async function register(email: string) {
  const response = await request(app).post("/api/auth/register").send({
    email,
    password: "A-strong-password-123",
    name: "Test User",
    diet: "veg",
    allergens: [],
    city: "Bengaluru",
  });
  if (response.status === 201) createdUserIds.push(response.body.user.id);
  return response;
}

afterEach(async () => {
  if (createdUserIds.length) {
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds.splice(0) } } });
  }
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("authentication and profiles", () => {
  it("keeps the health check and public restaurant endpoints unauthenticated", async () => {
    expect((await request(app).get("/health")).status).toBe(200);
    expect((await request(app).get("/api/restaurants")).status).toBe(200);
  });

  it("registers with a hashed password and returns a usable bearer token", async () => {
    const response = await register(`auth-${crypto.randomUUID()}@example.test`);
    expect(response.status).toBe(201);
    expect(response.body.token).toEqual(expect.any(String));
    expect(response.body.user.profile.diet).toBe("VEG");
    const stored = await prisma.user.findUnique({ where: { id: response.body.user.id } });
    expect(stored?.passwordHash).not.toBe("A-strong-password-123");

    const profile = await request(app)
      .get("/api/profile")
      .set("Authorization", `Bearer ${response.body.token}`);
    expect(profile.status).toBe(200);
  });

  it("logs in with a correct password and rejects incorrect credentials", async () => {
    const email = `login-${crypto.randomUUID()}@example.test`;
    await register(email);

    const success = await request(app).post("/api/auth/login").send({
      email,
      password: "A-strong-password-123",
    });
    expect(success.status).toBe(200);

    const failure = await request(app).post("/api/auth/login").send({
      email,
      password: "wrong-password",
    });
    expect(failure.status).toBe(401);
  });

  it("creates a fresh evaluation user on each valid request and returns only a token", async () => {
    const body = { diet: "veg", allergens: ["peanuts"], city: "Jaipur", budget: 500 };
    const invalid = await request(app).post("/api/eval/token").send({
      diet: "veg",
      allergens: [],
      city: "Jaipur",
    });
    expect(invalid.status).toBe(400);

    const first = await request(app).post("/api/eval/token").send(body);
    const second = await request(app).post("/api/eval/token").send(body);
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(Object.keys(first.body)).toEqual(["token"]);

    const [firstPayload, secondPayload] = [first.body.token, second.body.token];
    const firstProfile = await request(app).get("/api/profile").set("Authorization", `Bearer ${firstPayload}`);
    const secondProfile = await request(app).get("/api/profile").set("Authorization", `Bearer ${secondPayload}`);
    createdUserIds.push(firstProfile.body.data.id, secondProfile.body.data.id);
    expect(firstProfile.body.data.id).not.toBe(secondProfile.body.data.id);
    expect(firstProfile.body.data.profile).toMatchObject({
      diet: "VEG",
      allergens: ["peanuts"],
      city: "Jaipur",
      defaultBudget: 500,
    });
  });

  it("rejects malformed or missing bearer tokens", async () => {
    expect((await request(app).get("/api/profile")).status).toBe(401);
    expect((await request(app).get("/api/profile").set("Authorization", "Bearer invalid")).status).toBe(401);
  });

  it("updates a user's profile", async () => {
    const registered = await register(`profile-${crypto.randomUUID()}@example.test`);
    const response = await request(app)
      .patch("/api/profile")
      .set("Authorization", `Bearer ${registered.body.token}`)
      .send({
        diet: "jain",
        allergens: ["dairy"],
        deliveryAddress: "1 Test Road",
        latitude: 12.9716,
        longitude: 77.5946,
        defaultBudget: 800,
      });
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      diet: "JAIN",
      allergens: ["dairy"],
      deliveryAddress: "1 Test Road",
      defaultBudget: 800,
    });
  });
});
