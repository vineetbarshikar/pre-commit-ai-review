import { z } from "zod";

export const SeveritySchema = z.enum(["error", "warning", "info"]);
export type Severity = z.infer<typeof SeveritySchema>;

export const ProviderSchema = z.enum(["openai", "anthropic", "gemini"]);
export type Provider = z.infer<typeof ProviderSchema>;

export const ConfigSchema = z.object({
  /**
   * Enable or disable AI code review. When false, the hook exits immediately.
   */
  enabled: z.boolean().default(true),

  /**
   * AI provider to use for code review.
   */
  provider: ProviderSchema.default("openai"),

  /**
   * Model name to use. Defaults vary by provider:
   * - openai:    "gpt-5.4"   (also: gpt-5.4-pro, o3, o4-mini, gpt-4o)
   * - anthropic: "claude-sonnet-4-6"  (also: claude-opus-4-6, claude-haiku-4-5)
   * - gemini:    "gemini-2.5-flash"  (also: gemini-2.5-pro, gemini-3.1-pro-preview, gemini-3.1-flash-preview)
   */
  model: z.string().optional(),

  /**
   * API key for the provider. Falls back to environment variables:
   * OPENAI_API_KEY, ANTHROPIC_API_KEY, GEMINI_API_KEY
   */
  apiKey: z.string().optional(),

  /**
   * Severity levels that will block the commit.
   * Users can override individual issues interactively.
   */
  blockOn: z.array(SeveritySchema).default(["error"]),

  /**
   * Custom rules to enforce during code review.
   * Plain English descriptions. Examples:
   * - "Use constants instead of magic numbers"
   * - "Follow src/features/<feature-name>/ folder structure"
   * - "Always handle promise rejections"
   */
  rules: z.array(z.string()).default([]),

  /**
   * Glob patterns for files/directories to skip during review.
   */
  ignorePaths: z.array(z.string()).default([
    "node_modules/**",
    "dist/**",
    "build/**",
    "*.lock",
    "*.min.js",
    "*.min.css",
  ]),

  /**
   * Maximum number of files to review per commit to control token usage.
   */
  maxFilesPerCommit: z.number().int().positive().default(20),

  /**
   * Maximum number of lines of diff to send per file.
   */
  maxDiffLinesPerFile: z.number().int().positive().default(500),

  /**
   * Whether to include file context (full file) in addition to the diff.
   */
  includeFullFile: z.boolean().default(false),

  /**
   * Custom prompt prefix to inject into the system prompt.
   */
  systemPromptExtra: z.string().optional(),
});

export type Config = z.infer<typeof ConfigSchema>;

export const DEFAULT_MODELS: Record<Provider, string> = {
  openai: "gpt-5.4",
  anthropic: "claude-sonnet-4-6",
  gemini: "gemini-2.5-flash",
};
