import path from "node:path";
import { analyzeProject } from "../analysis/project-analyzer.js";
import { resetDir } from "../core/fs-utils.js";
import { generateOutput } from "../generation/output-generator.js";
import { cloneRepository } from "../core/git.js";
import type { CliOptions } from "../core/types.js";

function deriveProjectName(gitUrl: string): string {
  const normalized = gitUrl.replace(/\/+$/, "");
  const lastSegment = normalized.split("/").pop() ?? "forguncy-project";
  return lastSegment.replace(/\.git$/i, "") || "forguncy-project";
}

export async function runBuilder(options: CliOptions): Promise<{
  projectName: string;
  sourceDir: string;
  outputDir: string;
}> {
  const sourceDir = path.join(options.workDir, "src");
  const outputDir = path.join(options.workDir, "result");

  await resetDir(outputDir);
  await cloneRepository(options.gitUrl, sourceDir);

  const analysis = await analyzeProject(sourceDir, deriveProjectName(options.gitUrl));
  await generateOutput(analysis, outputDir, options.packageName);

  return {
    projectName: analysis.projectName,
    sourceDir,
    outputDir,
  };
}
