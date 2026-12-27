import { z } from "zod";

const envSchema = z.object({
  GENIE_PORT: z.coerce.number().int().min(1).max(65535).default(4002),
  MCP_SERVER_URL: z.string().url().default("http://localhost:4001/mcp"),
  GEMINI_API_KEY: z.string().trim().min(1).optional(),
  GEMINI_MODEL: z.string().trim().min(1).default("gemini-3.5-flash-lite"),
  GENIE_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(30000),
  MCP_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(30000),
  GENIE_MAX_HISTORY_MESSAGES: z.coerce.number().int().min(2).max(100).default(20),
  GENIE_CONVERSATION_TTL_MS: z.coerce.number().int().min(60000).max(86400000).default(1800000),
});

export type GenieConfig = z.infer<typeof envSchema>;

export function loadGenieConfig(env: NodeJS.ProcessEnv = process.env): GenieConfig {
  return envSchema.parse(env);
}

export function describeGeminiModel(model: string): string {
  return model.length <= 80 && /^gemini-\d+(?:\.\d+)?-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(model)
    ? model
    : "[unrecognized model name]";
}
