import { z } from "zod";

const serverEnvSchema = z.object({
  ORBITFLARE_RPC_URL: z.string().url("ORBITFLARE_RPC_URL must be a valid URL"),
  ORBITFLARE_WS_URL: z.string().url().optional().or(z.literal("")),
  JUPITER_API_KEY: z.string().min(1, "JUPITER_API_KEY is required"),
  PHOENIX_API_URL: z.string().url().default("https://perp-api.phoenix.trade"),
  WORLD_API_KEY: z.string().optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export interface ServerEnvStatus {
  hasOrbitFlareRpc: boolean;
  hasJupiterApiKey: boolean;
  phoenixApiUrl: string;
}

/**
 * Validates and returns required server-side API credentials.
 * Throws an explicit error if critical environment variables are missing or malformed.
 *
 * @param env - Raw environment record (defaults to `process.env`).
 * @returns Parsed and type-safe server environment configuration.
 * @throws {Error} When required RPC or Jupiter credentials are absent or invalid.
 */
export function getServerEnv(env: Record<string, string | undefined> = process.env): ServerEnv {
  // POURQUOI: Validation Zod stricte côté serveur pour détecter immédiatement
  // une clé manquante ou mal formée sans jamais exposer les secrets côté client.
  const parsed = serverEnvSchema.safeParse({
    ORBITFLARE_RPC_URL: env.ORBITFLARE_RPC_URL,
    ORBITFLARE_WS_URL: env.ORBITFLARE_WS_URL,
    JUPITER_API_KEY: env.JUPITER_API_KEY,
    PHOENIX_API_URL: env.PHOENIX_API_URL || "https://perp-api.phoenix.trade",
    WORLD_API_KEY: env.WORLD_API_KEY?.trim() || undefined,
  });

  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid Solary server environment configuration: ${issues}`);
  }

  return parsed.data;
}

/**
 * Returns non-sensitive readiness flags for UI/health checks without revealing key values.
 *
 * @param env - Raw environment record (defaults to `process.env`).
 * @returns Boolean readiness status for each external service.
 */
export function getServerEnvStatus(
  env: Record<string, string | undefined> = process.env
): ServerEnvStatus {
  return {
    hasOrbitFlareRpc: Boolean(env.ORBITFLARE_RPC_URL && env.ORBITFLARE_RPC_URL.startsWith("http")),
    hasJupiterApiKey: Boolean(env.JUPITER_API_KEY && env.JUPITER_API_KEY.trim().length > 0),
    phoenixApiUrl: env.PHOENIX_API_URL || "https://perp-api.phoenix.trade",
  };
}
