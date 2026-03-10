import { cosmiconfig } from "cosmiconfig";
import { ConfigSchema, Config, DEFAULT_MODELS } from "./schema.js";
import { ZodError } from "zod";

const explorer = cosmiconfig("aireview", {
  searchPlaces: [
    ".aireviewrc",
    ".aireviewrc.json",
    ".aireviewrc.yaml",
    ".aireviewrc.yml",
    ".aireviewrc.js",
    ".aireviewrc.cjs",
    "aireview.config.js",
    "aireview.config.cjs",
  ],
});

export class ConfigLoadError extends Error {
  constructor(
    message: string,
    public readonly cause?: unknown
  ) {
    super(message);
    this.name = "ConfigLoadError";
  }
}

export async function loadConfig(cwd?: string): Promise<Config> {
  try {
    const result = await explorer.search(cwd);
    const raw = result?.config ?? {};

    const parsed = ConfigSchema.parse(raw);

    // Resolve model defaults
    if (!parsed.model) {
      parsed.model = DEFAULT_MODELS[parsed.provider];
    }

    // Resolve API key from environment if not set in config
    if (!parsed.apiKey) {
      parsed.apiKey = resolveApiKeyFromEnv(parsed.provider);
    }

    return parsed;
  } catch (err) {
    if (err instanceof ZodError) {
      const messages = err.errors
        .map((e) => `  ${e.path.join(".")}: ${e.message}`)
        .join("\n");
      throw new ConfigLoadError(
        `Invalid configuration:\n${messages}`,
        err
      );
    }
    throw new ConfigLoadError(
      `Failed to load configuration: ${err instanceof Error ? err.message : String(err)}`,
      err
    );
  }
}

function resolveApiKeyFromEnv(provider: Config["provider"]): string | undefined {
  const envVarMap: Record<Config["provider"], string> = {
    openai: "OPENAI_API_KEY",
    anthropic: "ANTHROPIC_API_KEY",
    gemini: "GEMINI_API_KEY",
  };
  return process.env[envVarMap[provider]];
}
