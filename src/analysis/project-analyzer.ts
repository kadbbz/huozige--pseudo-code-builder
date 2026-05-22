import { type Dirent } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { exists } from "../core/fs-utils.js";
import { safeJsonParse } from "../core/json-utils.js";
import type {
  DatabaseArtifact,
  ProjectAnalysis,
  ServerCommandDefinition,
  TableDefinition,
  TableRelation,
} from "../core/types.js";
import { extractControls, mapColumnType, parseParameter, summarizeCommands } from "./page-command-analyzer.js";
import type {
  RawCustomLibrariesFile,
  RawPageFile,
  RawServerCommandFile,
  RawTableFile,
} from "./project-raw-types.js";

const execFileAsync = promisify(execFile);

async function analyzeTables(sourceDir: string): Promise<TableDefinition[]> {
  const tablesDir = path.join(sourceDir, "Tables");
  if (!(await exists(tablesDir))) {
    return [];
  }

  const files = await collectJsonFilesRecursively(tablesDir);
  const tables: TableDefinition[] = [];

  for (const filePath of files) {
    const raw = await fs.readFile(filePath, "utf8");
    const json = safeJsonParse<RawTableFile>(raw, filePath);
    const relations: TableRelation[] = (json.Relations ?? [])
      .filter((relation) => relation.PrimaryTable && relation.ForeignTable)
      .map((relation) => ({
        primaryTable: relation.PrimaryTable ?? "",
        primaryColumn: relation.PrimaryColumn ?? "",
        foreignTable: relation.ForeignTable ?? "",
        foreignColumn: relation.ForeignColumn ?? "",
      }));

    tables.push({
      name: json.Name ?? path.basename(filePath, ".json"),
      columns: (json.Columns ?? []).map((column) => ({
        name: column.Name ?? "unnamed",
        columnType: mapColumnType(column.ColumnType, column.DatabaseColumnType),
        databaseColumnType: column.DatabaseColumnType,
        required: column.Required,
        unique: column.Unique,
        autoIncrement: column.AutoIncrement,
        formula: column.Formula,
      })),
      primaryKey: json.PrimaryKey ?? [],
      relations,
    });
  }

  return tables.sort((a, b) => a.name.localeCompare(b.name, "zh-Hans-CN"));
}

async function analyzeServerCommands(sourceDir: string): Promise<ServerCommandDefinition[]> {
  const commandsDir = path.join(sourceDir, "ServerCommands");
  if (!(await exists(commandsDir))) {
    return [];
  }

  const files = await collectJsonFilesRecursively(commandsDir);
  const commands: ServerCommandDefinition[] = [];

  for (const filePath of files) {
    const raw = await fs.readFile(filePath, "utf8");
    const json = safeJsonParse<RawServerCommandFile>(raw, filePath);
    const triggers = json.Triggers?.$values ?? [];

    commands.push({
      name: json.Name ?? path.basename(filePath, ".json"),
      groupPath:
        path.dirname(filePath) === commandsDir
          ? ""
          : path.relative(commandsDir, path.dirname(filePath)).split(path.sep).join("/"),
      description: json.Description,
      triggers: triggers.map((trigger) => trigger.$type?.split(".").pop()?.split(",")[0] ?? "Trigger"),
      parameters: triggers.flatMap((trigger) => (trigger.Parameters?.$values ?? []).map(parseParameter)),
      returnProperties: (json.ReturnProperties?.$values ?? [])
        .map((item) => item.Name)
        .filter((name): name is string => Boolean(name)),
    });
  }

  return commands.sort((a, b) => a.name.localeCompare(b.name, "zh-Hans-CN"));
}

async function analyzePages(sourceDir: string) {
  const pagesDir = path.join(sourceDir, "Pages");
  if (!(await exists(pagesDir))) {
    return [];
  }

  const pageFiles = await collectJsonFilesRecursively(pagesDir);
  const pages = [];

  for (const filePath of pageFiles) {
    const raw = await fs.readFile(filePath, "utf8");
    const json = safeJsonParse<RawPageFile>(raw, filePath);
    const { controls, namedBindings, listViews } = extractControls(json.AttachInfos);
    const permissions =
      json.PageInfo?.PermissionData?.permissionBindings
        ?.flatMap((binding) => binding.roleNames ?? [])
        .filter(Boolean) ?? [];

    pages.push({
      name: path.basename(filePath, ".json"),
      masterPageName: json.PageInfo?.MasterPageName,
      permissions,
      pageLoadedCommands: summarizeCommands(json.PageInfo?.PageLoadedCommandList),
      controls,
      namedBindings,
      listViews,
    });
  }

  return pages.sort((a, b) => a.name.localeCompare(b.name, "zh-Hans-CN"));
}

async function analyzeCustomLibraries(sourceDir: string): Promise<ProjectAnalysis["customLibraries"]> {
  const filePath = path.join(sourceDir, "CustomLibraries.json");
  if (!(await exists(filePath))) {
    return {
      jsFiles: [],
      cssFiles: [],
    };
  }

  const raw = await fs.readFile(filePath, "utf8");
  const json = safeJsonParse<RawCustomLibrariesFile>(raw, filePath);
  return {
    jsFiles: json.UserJSFileList ?? [],
    cssFiles: json.UserCSSFileList ?? [],
  };
}

async function analyzePlugins(sourceDir: string): Promise<string[]> {
  const pluginDir = path.join(sourceDir, "Plugin");
  if (!(await exists(pluginDir))) {
    return [];
  }

  const entries = await fs.readdir(pluginDir, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => path.basename(entry.name, path.extname(entry.name)))
    .sort((a, b) => a.localeCompare(b, "zh-Hans-CN"));
}

async function collectJsonFilesRecursively(rootDir: string): Promise<string[]> {
  const result: string[] = [];
  const entries = await fs.readdir(rootDir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(rootDir, entry.name);
    if (entry.isDirectory()) {
      result.push(...(await collectJsonFilesRecursively(fullPath)));
      continue;
    }

    if (entry.isFile() && entry.name.endsWith(".json")) {
      result.push(fullPath);
    }
  }

  return result.sort((a, b) => a.localeCompare(b, "zh-Hans-CN"));
}

async function loadDatabaseArtifacts(sourceDir: string): Promise<DatabaseArtifact[]> {
  const entries = await fs.readdir(sourceDir, { withFileTypes: true });
  const sqliteFiles = entries
    .filter((entry: Dirent) => entry.isFile() && entry.name.endsWith(".sqlite3"))
    .map((entry: Dirent) => path.join(sourceDir, entry.name))
    .sort((a, b) => a.localeCompare(b, "zh-Hans-CN"));

  const artifacts: DatabaseArtifact[] = [];

  for (const filePath of sqliteFiles) {
    const { stdout: tableNamesStdout } = await execFileAsync("sqlite3", [filePath, ".tables"], {
      maxBuffer: 1024 * 1024 * 8,
    });

    const tables = tableNamesStdout
      .trim()
      .split(/\s+/)
      .filter(Boolean);

    const schemas: Record<string, string> = {};
    for (const tableName of tables) {
      const { stdout: schemaStdout } = await execFileAsync("sqlite3", [filePath, `.schema ${tableName}`], {
        maxBuffer: 1024 * 1024 * 8,
      });
      schemas[tableName] = schemaStdout.trim();
    }

    artifacts.push({
      fileName: path.basename(filePath),
      tables,
      schemas,
    });
  }

  return artifacts;
}

export async function analyzeProject(sourceDir: string, projectName?: string): Promise<ProjectAnalysis> {
  const [tables, serverCommands, pages, databases, customLibraries, pluginNames] = await Promise.all([
    analyzeTables(sourceDir),
    analyzeServerCommands(sourceDir),
    analyzePages(sourceDir),
    loadDatabaseArtifacts(sourceDir),
    analyzeCustomLibraries(sourceDir),
    analyzePlugins(sourceDir),
  ]);

  for (const table of tables) {
    const matchedDatabase = databases.find((database) => database.schemas[table.name]);
    if (matchedDatabase) {
      table.schemaSql = matchedDatabase.schemas[table.name];
    }
  }

  const uiLibraries = Array.from(
    new Set(
      pages.flatMap((page) =>
        page.controls.map((control) => control.uiLibrary).filter((item): item is string => Boolean(item)),
      ),
    ),
  ).sort((a, b) => a.localeCompare(b, "zh-Hans-CN"));

  return {
    projectName: projectName ?? path.basename(sourceDir),
    sourceDir,
    tables,
    serverCommands,
    pages,
    databases,
    uiLibraries,
    customLibraries,
    pluginNames,
  };
}
