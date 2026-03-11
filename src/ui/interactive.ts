import chalk, { type ChalkInstance } from "chalk";
import Table from "cli-table3";
import { select, input, confirm } from "@inquirer/prompts";
import type { ReviewComment, CategorizedReview } from "../review/categorizer.js";
import type { Severity } from "../config/schema.js";
import path from "path";
import fs from "fs";

export interface OverrideRecord {
  file: string;
  line: number | null;
  severity: Severity;
  category: string;
  message: string;
  reason: string;
  overriddenAt: string;
}

export interface InteractiveResult {
  proceed: boolean;
  overrides: OverrideRecord[];
}

const SEVERITY_COLORS: Record<Severity, ChalkInstance> = {
  error: chalk.red.bold,
  warning: chalk.yellow.bold,
  info: chalk.cyan,
};

const SEVERITY_ICONS: Record<Severity, string> = {
  error: "✖",
  warning: "⚠",
  info: "ℹ",
};

/**
 * Wraps any @inquirer/prompts call and converts ExitPromptError (Ctrl+C /
 * EOF) into a clean null return instead of an unhandled crash.
 */
async function safePrompt<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch (err) {
    if (
      err instanceof Error &&
      (err.name === "ExitPromptError" ||
        err.name === "AbortPromptError" ||
        err.message.includes("force closed"))
    ) {
      return null;
    }
    throw err;
  }
}

function formatSeverity(severity: Severity): string {
  const color = SEVERITY_COLORS[severity];
  const icon = SEVERITY_ICONS[severity];
  return color(`${icon} ${severity.toUpperCase()}`);
}

function printSummaryTable(review: CategorizedReview): void {
  console.log("\n" + chalk.bold("━━━ AI Code Review Results ━━━") + "\n");

  const summary = new Table({
    head: [chalk.bold("Severity"), chalk.bold("Count")],
    style: { head: [], border: [] },
  });

  summary.push(
    [chalk.red.bold("✖ ERROR"), chalk.red.bold(String(review.errors.length))],
    [chalk.yellow.bold("⚠ WARNING"), chalk.yellow.bold(String(review.warnings.length))],
    [chalk.cyan("ℹ INFO"), chalk.cyan(String(review.infos.length))]
  );

  console.log(summary.toString());
}

function printFileComments(file: string, comments: ReviewComment[]): void {
  console.log("\n" + chalk.underline.bold(`📄 ${file}`));

  for (const comment of comments) {
    const severityStr = formatSeverity(comment.severity);
    const lineStr = comment.line ? chalk.dim(` (line ${comment.line})`) : "";
    const categoryStr = chalk.magenta(`[${comment.category}]`);

    console.log(`  ${severityStr}${lineStr} ${categoryStr}`);
    console.log(`  ${chalk.white(comment.message)}`);
    if (comment.suggestion) {
      console.log(`  ${chalk.dim("→")} ${chalk.green(comment.suggestion)}`);
    }
    console.log();
  }
}

function printAllComments(review: CategorizedReview): void {
  for (const [file, comments] of review.byFile) {
    printFileComments(file, comments);
  }
}

async function promptOverrideReason(comment: ReviewComment): Promise<string | null> {
  const locationStr = comment.line ? ` (line ${comment.line})` : "";
  console.log(
    chalk.red(`\n  ✖ ERROR in ${comment.file}${locationStr}: `) + chalk.white(comment.message)
  );

  const action = await safePrompt(() =>
    select({
      message: "What would you like to do?",
      choices: [
        { name: "Override — commit anyway (requires reason)", value: "override" },
        { name: "Abort — cancel the commit", value: "abort" },
      ],
    })
  );

  if (action === null || action === "abort") {
    return null;
  }

  const reason = await safePrompt(() =>
    input({
      message: "Enter your override reason:",
      validate: (val) => (val.trim().length > 0 ? true : "Reason cannot be empty"),
    })
  );

  return reason;
}

async function handleErrors(
  errors: ReviewComment[],
  blockingSeverities: Severity[]
): Promise<{ proceed: boolean; overrides: OverrideRecord[] }> {
  const blockingErrors = errors.filter((e) => blockingSeverities.includes(e.severity));

  if (blockingErrors.length === 0) {
    return { proceed: true, overrides: [] };
  }

  console.log(
    chalk.red.bold(
      `\n⛔ Found ${blockingErrors.length} blocking issue(s) that must be resolved before committing.\n`
    )
  );

  const overrides: OverrideRecord[] = [];

  for (const error of blockingErrors) {
    const reason = await promptOverrideReason(error);

    if (reason === null) {
      console.log(chalk.red("\n✖ Commit aborted.\n"));
      return { proceed: false, overrides };
    }

    overrides.push({
      file: error.file,
      line: error.line,
      severity: error.severity,
      category: error.category,
      message: error.message,
      reason,
      overriddenAt: new Date().toISOString(),
    });

    console.log(chalk.green("  ✓ Override recorded.\n"));
  }

  return { proceed: true, overrides };
}

function saveOverrides(overrides: OverrideRecord[], cwd: string): void {
  if (overrides.length === 0) return;

  const overridesPath = path.join(cwd, ".aireview-overrides.json");
  let existing: OverrideRecord[] = [];

  if (fs.existsSync(overridesPath)) {
    try {
      existing = JSON.parse(fs.readFileSync(overridesPath, "utf-8")) as OverrideRecord[];
    } catch {
      existing = [];
    }
  }

  const updated = [...existing, ...overrides];
  fs.writeFileSync(overridesPath, JSON.stringify(updated, null, 2), "utf-8");
}

export async function runInteractiveReview(
  review: CategorizedReview,
  blockingSeverities: Severity[],
  cwd: string
): Promise<InteractiveResult> {
  printSummaryTable(review);

  if (review.all.length === 0) {
    console.log(chalk.green("\n✓ No issues found. Proceeding with commit.\n"));
    return { proceed: true, overrides: [] };
  }

  printAllComments(review);

  const blockingComments = review.all.filter((c) => blockingSeverities.includes(c.severity));

  if (blockingComments.length === 0) {
    console.log(
      chalk.yellow(
        `\n⚠ Found ${review.warnings.length} warning(s) and ${review.infos.length} info(s). No blocking issues.\n`
      )
    );

    const shouldProceed = await safePrompt(() =>
      confirm({ message: "Proceed with commit?", default: true })
    );

    if (shouldProceed === null) {
      console.log(chalk.red("\n✖ Commit aborted.\n"));
      return { proceed: false, overrides: [] };
    }

    return { proceed: shouldProceed, overrides: [] };
  }

  const { proceed, overrides } = await handleErrors(blockingComments, blockingSeverities);

  if (proceed && overrides.length > 0) {
    saveOverrides(overrides, cwd);
    console.log(chalk.dim(`  Overrides saved to .aireview-overrides.json\n`));
  }

  if (proceed) {
    console.log(chalk.green("✓ All issues resolved. Proceeding with commit.\n"));
  }

  return { proceed, overrides };
}

export function printSkipped(reason: string): void {
  console.log(chalk.dim(`[ai-review] Skipped: ${reason}`));
}

export function printError(message: string): void {
  console.log(chalk.red(`[ai-review] Error: ${message}`));
}

export function printInfo(message: string): void {
  console.log(chalk.cyan(`[ai-review] ${message}`));
}
