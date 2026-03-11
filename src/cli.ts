import process from "process";
import fs from "fs";
import tty from "tty";
import { loadConfig, ConfigLoadError } from "./config/loader.js";
import { getStagedChanges } from "./git/staged.js";
import { createProvider } from "./providers/index.js";
import { reviewStagedFiles } from "./review/reviewer.js";
import {
  runInteractiveReview,
  printSkipped,
  printError,
  printInfo,
} from "./ui/interactive.js";
import { installHook, uninstallHook, type HookMode } from "./installer/install.js";
import chalk from "chalk";

const cwd = process.cwd();
const args = process.argv.slice(2);
const command = args[0] ?? "run";

/**
 * Git hooks inherit stdin as /dev/null, so interactive prompts get immediate
 * EOF. This mirrors the classic bash hook trick `exec < /dev/tty`:
 * reopen process.stdin from the controlling terminal so that
 * @inquirer/prompts (which reads process.stdin by default) works normally.
 *
 * Returns true if the reassignment succeeded, false in non-interactive
 * environments (CI, piped input) where /dev/tty is unavailable.
 */
function reopenStdinFromTty(): boolean {
  try {
    const fd = fs.openSync("/dev/tty", "r+");
    const ttyStream = new tty.ReadStream(fd);
    Object.defineProperty(process, "stdin", {
      value: ttyStream,
      writable: true,
      configurable: true,
    });
    return true;
  } catch {
    return false;
  }
}

async function runReview(): Promise<void> {
  let config;
  try {
    config = await loadConfig(cwd);
  } catch (err) {
    if (err instanceof ConfigLoadError) {
      printError(err.message);
      process.exit(1);
    }
    throw err;
  }

  if (!config.enabled) {
    printSkipped("AI review is disabled in config (enabled: false)");
    process.exit(0);
  }

  if (process.env.SKIP_AI_REVIEW === "1" || process.env.SKIP_AI_REVIEW === "true") {
    printSkipped("SKIP_AI_REVIEW env var is set");
    process.exit(0);
  }

  printInfo(`Running AI code review with ${config.provider} (${config.model})...`);

  let staged;
  try {
    staged = await getStagedChanges(
      cwd,
      config.ignorePaths,
      config.maxFilesPerCommit,
      config.maxDiffLinesPerFile
    );
  } catch (err) {
    printError(`Failed to get staged files: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }

  if (staged.files.length === 0) {
    printSkipped("No staged files to review");
    process.exit(0);
  }

  const reviewableFiles = staged.files.filter(
    (f) => f.status !== "deleted" && f.diff.trim().length > 0
  );

  if (reviewableFiles.length === 0) {
    printSkipped("No reviewable changes (only deletions or empty diffs)");
    process.exit(0);
  }

  printInfo(
    `Reviewing ${reviewableFiles.length} file(s) (+${staged.totalAdditions}/-${staged.totalDeletions} lines)...`
  );

  const provider = createProvider(config.provider);

  let review;
  try {
    review = await reviewStagedFiles(staged.files, provider, config, (progress) => {
      process.stdout.write(
        `\r${chalk.dim(`  [${progress.current}/${progress.total}] ${progress.file}`.padEnd(80))}`
      );
    });
    process.stdout.write("\r" + " ".repeat(80) + "\r");
  } catch (err) {
    printError(`Review failed: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }

  // Redirect process.stdin to /dev/tty so prompts work inside Git hooks.
  // Git hooks run with stdin as /dev/null — this is the Node equivalent of
  // the bash hook trick `exec < /dev/tty`.
  reopenStdinFromTty();

  const result = await runInteractiveReview(review, config.blockOn, cwd);

  if (!result.proceed) {
    process.exit(1);
  }

  process.exit(0);
}

async function runInstall(): Promise<void> {
  let mode: HookMode = "auto";

  if (args.includes("--husky")) {
    mode = "husky";
  } else if (args.includes("--native")) {
    mode = "native";
  }

  await installHook({ mode, cwd });
}

async function runUninstall(): Promise<void> {
  await uninstallHook(cwd);
}

function printHelp(): void {
  console.log(`
${chalk.bold("pre-commit-ai-review")} — AI-powered code review as a pre-commit hook

${chalk.bold("Usage:")}
  npx pre-commit-ai-review <command> [options]

${chalk.bold("Commands:")}
  run           Run AI code review on staged files (default)
  install       Install the pre-commit hook
  uninstall     Remove the pre-commit hook
  help          Show this help message

${chalk.bold("Install Options:")}
  --husky       Install as a Husky hook
  --native      Install as a native .git/hooks/pre-commit hook
  (default: auto-detect based on project setup)

${chalk.bold("Environment Variables:")}
  OPENAI_API_KEY      API key for OpenAI
  ANTHROPIC_API_KEY   API key for Anthropic
  GEMINI_API_KEY      API key for Google Gemini
  SKIP_AI_REVIEW=1    Skip review (useful in CI or emergencies)

${chalk.bold("Configuration:")}
  Create a .aireviewrc.json file in your project root.
  Run 'npx pre-commit-ai-review install' to generate a default config.

${chalk.bold("Examples:")}
  npx pre-commit-ai-review install
  npx pre-commit-ai-review install --husky
  npx pre-commit-ai-review install --native
  npx pre-commit-ai-review run
  SKIP_AI_REVIEW=1 git commit -m "skip review"
`);
}

async function main(): Promise<void> {
  switch (command) {
    case "run":
      await runReview();
      break;
    case "install":
      await runInstall();
      break;
    case "uninstall":
      await runUninstall();
      break;
    case "help":
    case "--help":
    case "-h":
      printHelp();
      process.exit(0);
      break;
    default:
      printError(`Unknown command: ${command}`);
      printHelp();
      process.exit(1);
  }
}

main().catch((err) => {
  printError(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
