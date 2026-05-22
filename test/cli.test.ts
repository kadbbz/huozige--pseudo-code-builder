import test from "node:test";
import assert from "node:assert/strict";
import { parseArgs } from "../src/cli.js";

test("parseArgs handles help flag", () => {
  const result = parseArgs(["--help"]);
  assert.equal(result.showHelp, true);
});

test("parseArgs handles version flag", () => {
  const result = parseArgs(["--version"]);
  assert.equal(result.showVersion, true);
});

test("parseArgs requires packageName", () => {
  assert.throws(
    () => parseArgs(["https://example.com/repo.git"]),
    /Missing required --packageName\./,
  );
});

test("parseArgs resolves workDir", () => {
  const result = parseArgs([
    "https://example.com/repo.git",
    "--packageName",
    "com.example.generated",
    "--workDir",
    "./tmp-output",
  ]);
  assert.equal(result.gitUrl, "https://example.com/repo.git");
  assert.equal(result.packageName, "com.example.generated");
  assert.ok(result.workDir.endsWith("tmp-output"));
});
