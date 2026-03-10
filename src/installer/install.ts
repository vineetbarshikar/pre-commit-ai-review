import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import chalk from "chalk";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export type HookMode = "husky" | "native" | "auto";

const HOOK_COMMAND = "npx pre-commit-ai-review run";

const NATIVE_HOOK_CONTENT = `#!/bin/sh
# pre-commit-ai-review hook
# Run AI code review before committing
${HOOK_COMMAND}
`;

const HUSKY_HOOK_LINE = HOOK_COMMAND;

export interface InstallOptions {
  mode: HookMode;
  cwd: string;
}

export interface InstallResult {
  success: boolean;
  mode: "husky" | "native";
  message: string;
}

function detectHusky(cwd: string): boolean {
  const huskyDir = path.join(cwd, ".husky");
  const packageJsonPath = path.join(cwd, "package.json");

  if (fs.existsSync(huskyDir)) {
    return true;
  }

  if (fs.existsSync(packageJsonPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(packageJsonPath, "utf-8")) as {
        devDependencies?: Record<string, string>;
        dependencies?: Record<string, string>;
      };
      const deps = { ...pkg.dependencies, ...pkg.devDependencies };
      return "husky" in deps;
    } catch {
      return false;
    }
  }

  return false;
}

function installNativeHook(cwd: string): InstallResult {
  const gitDir = path.join(cwd, ".git");
  if (!fs.existsSync(gitDir)) {
    return {
      success: false,
      mode: "native",
      message: `Not a git repository: no .git directory found at ${cwd}`,
    };
  }

  const hooksDir = path.join(gitDir, "hooks");
  if (!fs.existsSync(hooksDir)) {
    fs.mkdirSync(hooksDir, { recursive: true });
  }

  const hookPath = path.join(hooksDir, "pre-commit");

  if (fs.existsSync(hookPath)) {
    const existing = fs.readFileSync(hookPath, "utf-8");
    if (existing.includes("pre-commit-ai-review")) {
      return {
        success: true,
        mode: "native",
        message: `Hook already installed at ${hookPath}`,
      };
    }
    // Append to existing hook
    const updated = existing.trimEnd() + "\n\n" + HOOK_COMMAND + "\n";
    fs.writeFileSync(hookPath, updated, { encoding: "utf-8", mode: 0o755 });
    return {
      success: true,
      mode: "native",
      message: `Appended to existing hook at ${hookPath}`,
    };
  }

  fs.writeFileSync(hookPath, NATIVE_HOOK_CONTENT, { encoding: "utf-8", mode: 0o755 });

  return {
    success: true,
    mode: "native",
    message: `Installed native git hook at ${hookPath}`,
  };
}

function installHuskyHook(cwd: string): InstallResult {
  const huskyDir = path.join(cwd, ".husky");

  if (!fs.existsSync(huskyDir)) {
    fs.mkdirSync(huskyDir, { recursive: true });
    console.log(chalk.dim(`  Created .husky/ directory`));
  }

  const hookPath = path.join(huskyDir, "pre-commit");

  if (fs.existsSync(hookPath)) {
    const existing = fs.readFileSync(hookPath, "utf-8");
    if (existing.includes("pre-commit-ai-review")) {
      return {
        success: true,
        mode: "husky",
        message: `Hook already installed at ${hookPath}`,
      };
    }
    const updated = existing.trimEnd() + "\n" + HUSKY_HOOK_LINE + "\n";
    fs.writeFileSync(hookPath, updated, { encoding: "utf-8", mode: 0o755 });
    return {
      success: true,
      mode: "husky",
      message: `Appended to existing Husky hook at ${hookPath}`,
    };
  }

  const content = `#!/usr/bin/env sh
. "$(dirname -- "$0")/_/husky.sh"

${HUSKY_HOOK_LINE}
`;
  fs.writeFileSync(hookPath, content, { encoding: "utf-8", mode: 0o755 });

  return {
    success: true,
    mode: "husky",
    message: `Installed Husky pre-commit hook at ${hookPath}`,
  };
}

function createDefaultConfig(cwd: string): void {
  const configPath = path.join(cwd, ".aireviewrc.json");
  if (fs.existsSync(configPath)) {
    return;
  }

  const templatePath = path.join(__dirname, "../../templates/.aireviewrc.json");
  if (fs.existsSync(templatePath)) {
    fs.copyFileSync(templatePath, configPath);
    console.log(chalk.dim(`  Created default config at .aireviewrc.json`));
  } else {
    const defaultConfig = {
      enabled: true,
      provider: "openai",
      model: "gpt-4o",
      blockOn: ["error"],
      rules: [],
      ignorePaths: ["node_modules/**", "dist/**", "build/**", "*.lock"],
      maxFilesPerCommit: 20,
    };
    fs.writeFileSync(configPath, JSON.stringify(defaultConfig, null, 2) + "\n", "utf-8");
    console.log(chalk.dim(`  Created default config at .aireviewrc.json`));
  }
}

export async function installHook(options: InstallOptions): Promise<void> {
  const { mode, cwd } = options;

  console.log(chalk.bold("\n🔧 Installing pre-commit-ai-review hook...\n"));

  let resolvedMode: "husky" | "native";

  if (mode === "auto") {
    resolvedMode = detectHusky(cwd) ? "husky" : "native";
    console.log(chalk.dim(`  Auto-detected mode: ${resolvedMode}`));
  } else {
    resolvedMode = mode;
  }

  const result =
    resolvedMode === "husky" ? installHuskyHook(cwd) : installNativeHook(cwd);

  if (result.success) {
    console.log(chalk.green(`  ✓ ${result.message}`));
    createDefaultConfig(cwd);
    console.log(
      chalk.bold(
        `\n✅ Installation complete!\n\n` +
          `Next steps:\n` +
          `  1. Set your API key: export OPENAI_API_KEY=your-key\n` +
          `  2. Configure .aireviewrc.json with your project rules\n` +
          `  3. Make a commit to trigger the review\n`
      )
    );
  } else {
    console.log(chalk.red(`  ✖ ${result.message}`));
    process.exit(1);
  }
}

export async function uninstallHook(cwd: string): Promise<void> {
  console.log(chalk.bold("\n🔧 Uninstalling pre-commit-ai-review hook...\n"));

  const locations = [
    path.join(cwd, ".git", "hooks", "pre-commit"),
    path.join(cwd, ".husky", "pre-commit"),
  ];

  let removed = false;

  for (const hookPath of locations) {
    if (!fs.existsSync(hookPath)) continue;

    const content = fs.readFileSync(hookPath, "utf-8");
    if (!content.includes("pre-commit-ai-review")) continue;

    const lines = content
      .split("\n")
      .filter((line) => !line.includes("pre-commit-ai-review"));
    const updated = lines.join("\n").trimEnd() + "\n";

    if (updated.trim() === "#!/bin/sh" || updated.trim() === '#!/usr/bin/env sh\n. "$(dirname -- "$0")/_/husky.sh"') {
      fs.unlinkSync(hookPath);
      console.log(chalk.green(`  ✓ Removed hook file at ${hookPath}`));
    } else {
      fs.writeFileSync(hookPath, updated, "utf-8");
      console.log(chalk.green(`  ✓ Removed entry from ${hookPath}`));
    }
    removed = true;
  }

  if (!removed) {
    console.log(chalk.yellow("  No pre-commit-ai-review hook found to remove."));
  } else {
    console.log(chalk.bold("\n✅ Uninstallation complete!\n"));
  }
}
