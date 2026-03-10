import type { Config } from "../config/schema.js";
import type { StagedFile } from "../git/staged.js";
import type { AIProvider } from "../providers/base.js";
import { buildSystemPrompt, buildUserPrompt } from "./prompt.js";
import {
  parseReviewResponse,
  categorizeComments,
  type ReviewComment,
  type CategorizedReview,
} from "./categorizer.js";

export interface ReviewProgress {
  current: number;
  total: number;
  file: string;
}

export type ProgressCallback = (progress: ReviewProgress) => void;

export async function reviewStagedFiles(
  files: StagedFile[],
  provider: AIProvider,
  config: Config,
  onProgress?: ProgressCallback
): Promise<CategorizedReview> {
  if (!config.apiKey) {
    throw new Error(
      `No API key found for provider "${config.provider}". ` +
        `Set the ${getEnvVarName(config.provider)} environment variable or add "apiKey" to your config.`
    );
  }

  const systemPrompt = buildSystemPrompt(config);
  const allComments: ReviewComment[] = [];

  const reviewableFiles = files.filter((f) => f.status !== "deleted" && f.diff.trim().length > 0);

  for (let i = 0; i < reviewableFiles.length; i++) {
    const file = reviewableFiles[i];
    onProgress?.({ current: i + 1, total: reviewableFiles.length, file: file.path });

    try {
      const userPrompt = buildUserPrompt(file);
      const raw = await provider.complete(
        [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        {
          model: config.model!,
          apiKey: config.apiKey,
          maxTokens: 4096,
          temperature: 0.2,
        }
      );

      const comments = parseReviewResponse(raw, file.path);
      allComments.push(...comments);
    } catch (err) {
      allComments.push({
        file: file.path,
        line: null,
        severity: "warning",
        category: "review-error",
        message: `Failed to review file: ${err instanceof Error ? err.message : String(err)}`,
        suggestion: "Check your API key and provider configuration",
      });
    }
  }

  return categorizeComments(allComments);
}

function getEnvVarName(provider: string): string {
  const map: Record<string, string> = {
    openai: "OPENAI_API_KEY",
    anthropic: "ANTHROPIC_API_KEY",
    gemini: "GEMINI_API_KEY",
  };
  return map[provider] ?? `${provider.toUpperCase()}_API_KEY`;
}
