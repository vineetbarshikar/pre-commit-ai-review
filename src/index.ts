export { loadConfig, ConfigLoadError } from "./config/loader.js";
export { ConfigSchema, DEFAULT_MODELS } from "./config/schema.js";
export type { Config, Provider, Severity } from "./config/schema.js";

export { getStagedChanges } from "./git/staged.js";
export type { StagedFile, StagedChanges } from "./git/staged.js";

export { createProvider } from "./providers/index.js";
export type { AIProvider, AIMessage, AIProviderOptions } from "./providers/base.js";
export { OpenAIProvider } from "./providers/openai.js";
export { AnthropicProvider } from "./providers/anthropic.js";
export { GeminiProvider } from "./providers/gemini.js";

export { reviewStagedFiles } from "./review/reviewer.js";
export { buildSystemPrompt, buildUserPrompt } from "./review/prompt.js";
export { parseReviewResponse, categorizeComments } from "./review/categorizer.js";
export type { ReviewComment, CategorizedReview } from "./review/categorizer.js";

export { runInteractiveReview } from "./ui/interactive.js";
export type { InteractiveResult, OverrideRecord } from "./ui/interactive.js";

