#!/usr/bin/env node

import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { runBuilder } from "./builder/run-builder.js";
import type { CliOptions } from "./core/types.js";

export function printUsage(): void {
  console.log(`Usage: hzg-pseudo-code-builder <gitRepoUrl> --packageName <java.package> [--workDir <directory>]

Options:
  --packageName <name>   Base Java package for generated backend code
  --workDir <directory>  Output workspace containing src/ and result/
  --help                 Show usage
  --version              Show package version
`);
}

export function parseArgs(argv: string[]): CliOptions {
  const args = [...argv];
  if (args.length === 0 || args.includes("--help")) {
    return {
      gitUrl: "",
      packageName: "",
      workDir: process.cwd(),
      showHelp: true,
    };
  }

  if (args.includes("--version")) {
    return {
      gitUrl: "",
      packageName: "",
      workDir: process.cwd(),
      showVersion: true,
    };
  }

  const gitUrl = args.shift();

  if (!gitUrl || gitUrl.startsWith("-")) {
    printUsage();
    throw new Error("Missing git repository URL.");
  }

  let workDir = process.cwd();
  let packageName = "";

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--packageName") {
      const next = args[index + 1];
      if (!next) {
        throw new Error("Missing value for --packageName.");
      }
      packageName = next;
      index += 1;
      continue;
    }

    if (arg === "--workDir") {
      const next = args[index + 1];
      if (!next) {
        throw new Error("Missing value for --workDir.");
      }
      workDir = path.resolve(next);
      index += 1;
      continue;
    }

    throw new Error(`Unknown argument: ${arg}`);
  }

  if (!packageName) {
    throw new Error("Missing required --packageName.");
  }

  return {
    gitUrl,
    packageName,
    workDir,
  };
}

async function main(): Promise<void> {
  try {
    const options = parseArgs(process.argv.slice(2));
    if (options.showHelp) {
      printUsage();
      return;
    }

    if (options.showVersion) {
      console.log("0.1.0");
      return;
    }

    const result = await runBuilder(options);
    console.log(`Project analyzed: ${result.projectName}`);
    console.log(`Source repo: ${result.sourceDir}`);
    console.log(`Generated output: ${result.outputDir}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Error: ${message}`);
    process.exitCode = 1;
  }
}

const entryArg = process.argv[1];
if (entryArg && import.meta.url === pathToFileURL(entryArg).href) {
  await main();
}
