import fs from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const execFileAsync = promisify(execFile);

type RegressionProject = {
  name: string;
  gitUrl: string;
};

const DEFAULT_PACKAGE_NAME = "com.grapecity.lab";
const TMP_ROOT = "/private/tmp/hzg-pseudo-code-builder-regression";
const FAILURE_PATTERNS = [
  "Unsupported page command",
  "Unsupported set-parameter command",
  "Missing server command definition",
];

const PROJECTS: RegressionProject[] = [
  {
    name: "hzg-ontology-demo-wms",
    gitUrl: "https://gitee.com/low-code-dev-lab/hzg-ontology-demo-wms",
  },
  {
    name: "hzg-ontology-demo-dms",
    gitUrl: "https://gitee.com/low-code-dev-lab/hzg-ontology-demo-dms",
  },
  {
    name: "hzg-demo-faiss-vkb",
    gitUrl: "https://gitee.com/low-code-dev-lab/hzg-demo-faiss-vkb",
  },
  {
    name: "hzg-demo-hazard-query",
    gitUrl: "https://gitee.com/low-code-dev-lab/hzg-demo-hazard-query",
  },
  {
    name: "hzg-demo-recursion",
    gitUrl: "https://gitee.com/low-code-dev-lab/hzg-demo-recursion",
  },
  {
    name: "pda-ble-notify-indicate",
    gitUrl: "https://gitee.com/low-code-dev-lab/pda-ble-notify-indicate",
  },
  {
    name: "offline-form-demo",
    gitUrl: "https://gitee.com/low-code-dev-lab/offline-form-demo",
  },
  {
    name: "huozige-hac-app-demo",
    gitUrl: "https://gitee.com/low-code-dev-lab/huozige-hac-app-demo",
  },
  {
    name: "hzg-ai-workstation",
    gitUrl: "https://gitee.com/low-code-dev-lab/hzg-ai-workstation",
  },
];

type RegressionSummary = {
  name: string;
  workDir: string;
  unsupportedCount: number;
  unsupportedLines: string[];
};

function getRepoRoot(): string {
  const scriptFile = fileURLToPath(import.meta.url);
  return path.resolve(path.dirname(scriptFile), "../../..");
}

function parseArgs(argv: string[]): { selectedProjectNames: Set<string> | null } {
  const selectedProjectNames = new Set<string>();

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "--project") {
      const value = argv[index + 1];
      if (!value) {
        throw new Error("--project requires a project name");
      }

      selectedProjectNames.add(value);
      index += 1;
    }
  }

  return {
    selectedProjectNames: selectedProjectNames.size > 0 ? selectedProjectNames : null,
  };
}

async function collectFilesRecursively(rootDir: string): Promise<string[]> {
  const entries = await fs.readdir(rootDir, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const fullPath = path.join(rootDir, entry.name);
      if (entry.isDirectory()) {
        return collectFilesRecursively(fullPath);
      }

      return [fullPath];
    }),
  );

  return files.flat();
}

async function scanUnsupported(resultDir: string): Promise<string[]> {
  const files = await collectFilesRecursively(resultDir);
  const hits: string[] = [];

  for (const filePath of files) {
    const stat = await fs.stat(filePath);
    if (!stat.isFile()) {
      continue;
    }

    const content = await fs.readFile(filePath, "utf8").catch(() => "");
    if (!content) {
      continue;
    }

    const lines = content.split("\n");
    lines.forEach((line, index) => {
      if (!FAILURE_PATTERNS.some((pattern) => line.includes(pattern))) {
        return;
      }

      hits.push(`${filePath}:${index + 1}:${line.trim()}`);
    });
  }

  return hits;
}

async function runProjectRegression(
  repoRoot: string,
  project: RegressionProject,
): Promise<RegressionSummary> {
  const cliPath = path.join(repoRoot, "dist", "cli.js");
  const workDir = path.join(TMP_ROOT, project.name);

  await fs.rm(workDir, { recursive: true, force: true });
  await fs.mkdir(TMP_ROOT, { recursive: true });

  await execFileAsync(
    "node",
    [
      cliPath,
      project.gitUrl,
      "--packageName",
      DEFAULT_PACKAGE_NAME,
      "--workDir",
      workDir,
    ],
    {
      cwd: repoRoot,
      maxBuffer: 10 * 1024 * 1024,
    },
  );

  const unsupportedLines = await scanUnsupported(path.join(workDir, "result"));
  return {
    name: project.name,
    workDir,
    unsupportedCount: unsupportedLines.length,
    unsupportedLines,
  };
}

function renderSummary(summary: RegressionSummary): string {
  const lines = [
    `[${summary.name}] unsupported=${summary.unsupportedCount}`,
    `workDir=${summary.workDir}`,
  ];

  if (summary.unsupportedLines.length > 0) {
    lines.push(...summary.unsupportedLines.map((line) => `  ${line}`));
  }

  return lines.join("\n");
}

async function main() {
  const { selectedProjectNames } = parseArgs(process.argv.slice(2));
  const repoRoot = getRepoRoot();
  const projects = selectedProjectNames
    ? PROJECTS.filter((project) => selectedProjectNames.has(project.name))
    : PROJECTS;

  if (projects.length === 0) {
    throw new Error("No regression projects selected");
  }

  const summaries: RegressionSummary[] = [];
  for (const project of projects) {
    console.log(`Running regression for ${project.name}`);
    summaries.push(await runProjectRegression(repoRoot, project));
  }

  console.log("");
  summaries.forEach((summary) => {
    console.log(renderSummary(summary));
    console.log("");
  });

  const failed = summaries.filter((summary) => summary.unsupportedCount > 0);
  if (failed.length > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
