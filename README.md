# pre-commit-ai-review

AI-powered code review as a pre-commit hook. Integrates with OpenAI, Anthropic, or Google Gemini to review your staged changes before every commit, with configurable rules, severity-based categorization, and interactive override support.

## Features

- **Multi-provider support** — OpenAI (GPT-4o), Anthropic (Claude), Google Gemini
- **Configurable severity** — issues categorized as `error`, `warning`, or `info`
- **Blocking by severity** — configure which severity levels block the commit
- **Interactive overrides** — override individual blocking issues with a reason
- **Custom rules** — define plain-English project-specific rules (folder structure, coding standards, etc.)
- **Optional review** — disable globally or skip per-commit with an env var
- **Husky + native hook support** — works with both Husky and raw git hooks
- **Path filtering** — ignore files matching glob patterns

## Installation

```bash
npm install --save-dev pre-commit-ai-review
```

Then install the pre-commit hook:

```bash
# Auto-detect (uses Husky if found, otherwise native)
npx pre-commit-ai-review install

# Explicitly use Husky
npx pre-commit-ai-review install --husky

# Explicitly use native .git/hooks/pre-commit
npx pre-commit-ai-review install --native
```

This creates the hook and generates a default `.aireviewrc.json` config file.

## API Key Setup

Set the environment variable for your chosen provider:

```bash
# OpenAI
export OPENAI_API_KEY=sk-...

# Anthropic
export ANTHROPIC_API_KEY=sk-ant-...

# Google Gemini
export GEMINI_API_KEY=AIza...
```

For persistent setup, add to your shell profile (`.zshrc`, `.bashrc`, etc.) or use a `.env` file (do not commit it).

## Configuration

All configuration lives in `.aireviewrc.json` (or `.aireviewrc`, `.aireviewrc.yaml`, `aireview.config.js`) in your project root.

### Full Configuration Reference

```json
{
  "enabled": true,
  "provider": "openai",
  "model": "gpt-4o",
  "blockOn": ["error"],
  "rules": [
    "Use constants instead of magic numbers",
    "Follow the src/features/<feature-name>/ folder structure",
    "Always handle promise rejections with try/catch or .catch()",
    "Use TypeScript strict types — avoid 'any'"
  ],
  "ignorePaths": [
    "node_modules/**",
    "dist/**",
    "build/**",
    "*.lock",
    "*.min.js",
    "*.min.css",
    "coverage/**"
  ],
  "maxFilesPerCommit": 20,
  "maxDiffLinesPerFile": 500,
  "includeFullFile": false,
  "systemPromptExtra": "This is a React + TypeScript project."
}
```

### Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `enabled` | `boolean` | `true` | Enable or disable the review. When `false`, the hook exits immediately. |
| `provider` | `"openai" \| "anthropic" \| "gemini"` | `"openai"` | AI provider to use. |
| `model` | `string` | Auto per provider | Model name. Defaults: `gpt-4o`, `claude-3-5-sonnet-20241022`, `gemini-2.0-flash`. |
| `apiKey` | `string` | From env var | API key. Prefer setting via environment variable. |
| `blockOn` | `Severity[]` | `["error"]` | Which severity levels block the commit. |
| `rules` | `string[]` | `[]` | Plain-English project rules to enforce. |
| `ignorePaths` | `string[]` | See defaults | Glob patterns for files to skip. |
| `maxFilesPerCommit` | `number` | `20` | Max files to review per commit (to control token usage). |
| `maxDiffLinesPerFile` | `number` | `500` | Max diff lines per file before truncation. |
| `includeFullFile` | `boolean` | `false` | Send full file content alongside diff. |
| `systemPromptExtra` | `string` | — | Additional instructions injected into the system prompt. |

### Provider Models

| Provider | Recommended Model | Other Options |
|----------|------------------|---------------|
| OpenAI | `gpt-4o` | `gpt-4o-mini`, `gpt-4-turbo`, `o1` |
| Anthropic | `claude-3-5-sonnet-20241022` | `claude-3-5-haiku-20241022`, `claude-3-opus-20240229` |
| Gemini | `gemini-2.0-flash` | `gemini-1.5-pro`, `gemini-1.5-flash` |

## Usage

### Normal Commit

```bash
git add .
git commit -m "my changes"
```

The hook runs automatically and:
1. Gets staged file diffs
2. Sends each file to the configured AI provider
3. Displays results grouped by file and severity
4. Prompts you to override or abort for blocking issues

### Skip Review for One Commit

```bash
SKIP_AI_REVIEW=1 git commit -m "emergency fix"
```

### Disable Review Globally

Set `"enabled": false` in `.aireviewrc.json`.

## Severity Levels

| Level | Icon | Description | Blocking (default) |
|-------|------|-------------|-------------------|
| `error` | ✖ | Bugs, security issues, broken code, critical rule violations | Yes |
| `warning` | ⚠ | Code smells, performance issues, minor violations | No |
| `info` | ℹ | Style suggestions, best practices | No |

To also block on warnings:

```json
{
  "blockOn": ["error", "warning"]
}
```

## Interactive Override Flow

When blocking issues are found, you are prompted for each one:

```
  ✖ ERROR in src/auth.ts (line 42): [security]
  Using hardcoded credentials in source code
  → Move credentials to environment variables

? What would you like to do?
  ❯ Override — commit anyway (requires reason)
    Abort — cancel the commit

? Enter your override reason: Will fix in follow-up ticket AI-123
  ✓ Override recorded.
```

Overrides are saved to `.aireview-overrides.json` (gitignored) with a timestamp and reason for auditability.

## Custom Rules Examples

```json
{
  "rules": [
    "Follow the src/features/<name>/index.ts entry-point pattern for new features",
    "Use named exports only — no default exports",
    "All API calls must go through the src/api/ layer, not called directly in components",
    "Use the logger utility from src/utils/logger.ts instead of console.log",
    "Database queries must use parameterized statements to prevent SQL injection",
    "React components must have explicit return types",
    "Error boundaries must wrap route-level components"
  ]
}
```

## Uninstalling

```bash
npx pre-commit-ai-review uninstall
```

## Programmatic Usage

You can also use the package programmatically:

```typescript
import {
  loadConfig,
  getStagedChanges,
  createProvider,
  reviewStagedFiles,
  runInteractiveReview,
} from "pre-commit-ai-review";

const config = await loadConfig();
const staged = await getStagedChanges(process.cwd(), config.ignorePaths, config.maxFilesPerCommit, config.maxDiffLinesPerFile);
const provider = createProvider(config.provider);
const review = await reviewStagedFiles(staged.files, provider, config);
const result = await runInteractiveReview(review, config.blockOn, process.cwd());

if (!result.proceed) {
  process.exit(1);
}
```

## How It Works

```
git commit
    │
    ▼
pre-commit hook
    │
    ▼
Load .aireviewrc.json
    │
    ▼
Get staged file diffs (git diff --cached)
    │
    ▼
Filter by ignorePaths + maxFilesPerCommit
    │
    ▼
Send each diff to AI provider with:
  - System prompt (reviewer role + output format)
  - Custom rules from config
  - File diff as user message
    │
    ▼
Parse structured JSON response
    │
    ▼
Categorize by severity (error / warning / info)
    │
    ▼
Display results in terminal
    │
    ▼
If blocking issues found:
  → Prompt: Override (with reason) or Abort
  → Save overrides to .aireview-overrides.json
    │
    ▼
Commit proceeds or is blocked
```

## Requirements

- Node.js >= 18
- Git repository
- API key for at least one supported provider

## License

MIT
