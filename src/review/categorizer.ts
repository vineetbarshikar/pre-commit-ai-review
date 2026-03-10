import type { Severity } from "../config/schema.js";

export interface ReviewComment {
  file: string;
  line: number | null;
  severity: Severity;
  category: string;
  message: string;
  suggestion: string;
}

export interface CategorizedReview {
  errors: ReviewComment[];
  warnings: ReviewComment[];
  infos: ReviewComment[];
  all: ReviewComment[];
  byFile: Map<string, ReviewComment[]>;
}

export function parseReviewResponse(raw: string, filePath: string): ReviewComment[] {
  const trimmed = raw.trim();

  // Extract JSON from markdown code fences if present
  const jsonMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/) ??
    trimmed.match(/(\[[\s\S]*\])/);
  const jsonStr = jsonMatch ? jsonMatch[1] : trimmed;

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonStr ?? trimmed);
  } catch {
    // If we can't parse JSON, return a warning about it
    return [
      {
        file: filePath,
        line: null,
        severity: "warning",
        category: "review-parse-error",
        message: "AI response could not be parsed as structured JSON",
        suggestion: "Check AI provider response format",
      },
    ];
  }

  if (!Array.isArray(parsed)) {
    return [];
  }

  return parsed
    .filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null)
    .map((item) => ({
      file: typeof item.file === "string" ? item.file : filePath,
      line: typeof item.line === "number" ? item.line : null,
      severity: isValidSeverity(item.severity) ? item.severity : "info",
      category: typeof item.category === "string" ? item.category : "general",
      message: typeof item.message === "string" ? item.message : String(item.message ?? ""),
      suggestion:
        typeof item.suggestion === "string" ? item.suggestion : String(item.suggestion ?? ""),
    }));
}

function isValidSeverity(value: unknown): value is Severity {
  return value === "error" || value === "warning" || value === "info";
}

export function categorizeComments(comments: ReviewComment[]): CategorizedReview {
  const errors = comments.filter((c) => c.severity === "error");
  const warnings = comments.filter((c) => c.severity === "warning");
  const infos = comments.filter((c) => c.severity === "info");

  const byFile = new Map<string, ReviewComment[]>();
  for (const comment of comments) {
    const existing = byFile.get(comment.file) ?? [];
    existing.push(comment);
    byFile.set(comment.file, existing);
  }

  return { errors, warnings, infos, all: comments, byFile };
}
