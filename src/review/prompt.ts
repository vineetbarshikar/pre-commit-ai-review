import type { StagedFile } from "../git/staged.js";
import type { Config } from "../config/schema.js";

export function buildSystemPrompt(config: Config): string {
  const rulesSection =
    config.rules.length > 0
      ? `\n\n## Project-Specific Rules\nEnforce the following rules strictly:\n${config.rules.map((r, i) => `${i + 1}. ${r}`).join("\n")}`
      : "";

  const extraSection = config.systemPromptExtra
    ? `\n\n## Additional Instructions\n${config.systemPromptExtra}`
    : "";

  return `You are an expert code reviewer. Your task is to review git diffs and provide structured, actionable feedback.

## Output Format
Respond with a JSON array of review comments. Each comment must follow this exact structure:
{
  "file": "<file path>",
  "line": <line number or null if file-level>,
  "severity": "error" | "warning" | "info",
  "category": "<category>",
  "message": "<concise description of the issue>",
  "suggestion": "<specific fix or improvement suggestion>"
}

## Severity Guidelines
- **error**: Code that is broken, insecure, causes bugs, violates critical rules, or will fail at runtime
- **warning**: Code smells, performance issues, non-idiomatic patterns, or minor rule violations
- **info**: Style suggestions, best practices, or improvements that are optional but beneficial

## Category Examples
Use descriptive category names such as: "security", "performance", "bug", "style", "maintainability", "error-handling", "naming", "structure", "types", "documentation"

## Review Guidelines
- Only review the changed lines (lines starting with + in the diff)
- Be specific and actionable
- Reference exact line numbers from the diff when possible
- Do not flag issues outside the scope of the diff
- If there are no issues, return an empty array: []
- Return ONLY the JSON array, no markdown, no explanation${rulesSection}${extraSection}`;
}

export function buildUserPrompt(file: StagedFile): string {
  const statusLabel = {
    added: "New file",
    modified: "Modified file",
    deleted: "Deleted file",
    renamed: "Renamed file",
    copied: "Copied file",
    unknown: "Changed file",
  }[file.status];

  return `Review the following diff for \`${file.path}\` (${statusLabel}, +${file.additions}/-${file.deletions} lines):

\`\`\`diff
${file.diff || "(empty diff — possibly a binary file or rename only)"}
\`\`\``;
}
