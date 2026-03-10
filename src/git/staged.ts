import { simpleGit } from "simple-git";
import { minimatch } from "minimatch";
import path from "path";

export interface StagedFile {
  path: string;
  status: "added" | "modified" | "deleted" | "renamed" | "copied" | "unknown";
  diff: string;
  additions: number;
  deletions: number;
}

export interface StagedChanges {
  files: StagedFile[];
  totalAdditions: number;
  totalDeletions: number;
}

const STATUS_MAP: Record<string, StagedFile["status"]> = {
  A: "added",
  M: "modified",
  D: "deleted",
  R: "renamed",
  C: "copied",
};

function shouldIgnore(filePath: string, ignorePaths: string[]): boolean {
  const normalized = filePath.replace(/\\/g, "/");
  return ignorePaths.some((pattern) =>
    minimatch(normalized, pattern, { matchBase: true, dot: true })
  );
}

function countDiffLines(diff: string): { additions: number; deletions: number } {
  let additions = 0;
  let deletions = 0;
  for (const line of diff.split("\n")) {
    if (line.startsWith("+") && !line.startsWith("+++")) additions++;
    else if (line.startsWith("-") && !line.startsWith("---")) deletions++;
  }
  return { additions, deletions };
}

function truncateDiff(diff: string, maxLines: number): string {
  const lines = diff.split("\n");
  if (lines.length <= maxLines) return diff;
  const truncated = lines.slice(0, maxLines);
  truncated.push(`\n... [diff truncated at ${maxLines} lines] ...`);
  return truncated.join("\n");
}

export async function getStagedChanges(
  cwd: string,
  ignorePaths: string[],
  maxFiles: number,
  maxDiffLinesPerFile: number
): Promise<StagedChanges> {
  const git = simpleGit({ baseDir: cwd });

  const statusResult = await git.status();
  const stagedEntries = statusResult.files.filter(
    (f) => f.index !== " " && f.index !== "?" && f.index !== "!"
  );

  const filteredEntries = stagedEntries.filter(
    (f) => !shouldIgnore(f.path, ignorePaths)
  );

  const limitedEntries = filteredEntries.slice(0, maxFiles);

  const files: StagedFile[] = [];
  let totalAdditions = 0;
  let totalDeletions = 0;

  for (const entry of limitedEntries) {
    const filePath = entry.path.includes(" -> ")
      ? entry.path.split(" -> ")[1]
      : entry.path;

    let diff = "";
    try {
      diff = await git.diff(["--cached", "--", path.normalize(filePath)]);
    } catch {
      diff = "";
    }

    const truncatedDiff = truncateDiff(diff, maxDiffLinesPerFile);
    const { additions, deletions } = countDiffLines(truncatedDiff);

    totalAdditions += additions;
    totalDeletions += deletions;

    const statusChar = entry.index as string;
    const status: StagedFile["status"] = STATUS_MAP[statusChar] ?? "unknown";

    files.push({
      path: filePath,
      status,
      diff: truncatedDiff,
      additions,
      deletions,
    });
  }

  return { files, totalAdditions, totalDeletions };
}
