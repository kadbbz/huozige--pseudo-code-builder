import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { ensureDir, exists, resetDir } from "./fs-utils.js";

const execFileAsync = promisify(execFile);

export async function cloneRepository(gitUrl: string, destination: string): Promise<void> {
  if (await exists(destination)) {
    await resetDir(destination);
  } else {
    await ensureDir(destination);
  }

  await execFileAsync("git", ["clone", "--depth", "1", gitUrl, destination], {
    maxBuffer: 1024 * 1024 * 16,
  });
}
