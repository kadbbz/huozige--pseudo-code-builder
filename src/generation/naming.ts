import type {
  PageCommand,
  PageControl,
  PageDefinition,
  ProjectAnalysis,
  ServerCommandDefinition,
  TableDefinition,
} from "../core/types.js";
import { pascalCase, slugifyFileName } from "../core/utils.js";

export interface NamingContext {
  pageAliases: Map<string, string>;
  pageViewNames: Map<string, string>;
  pageCodeNames: Map<string, string>;
  commandAliases: Map<string, string>;
  commandsByName: Map<string, ServerCommandDefinition>;
  commandEndpoints: Map<string, string>;
  tableAliases: Map<string, string>;
  controlHandlers: Map<string, string>;
  commandParams: Map<string, string>;
  commandReturns: Map<string, string>;
  tableFields: Map<string, string>;
}

function padIndex(index: number): string {
  return String(index + 1).padStart(2, "0");
}

export function toKebabFromAlias(alias: string): string {
  return alias
    .replace(/([a-zA-Z])(\d)/g, "$1-$2")
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .toLowerCase();
}

function buildUniqueName(base: string, used: Set<string>): string {
  let candidate = base;
  let suffix = 2;

  while (used.has(candidate)) {
    candidate = `${base}${suffix}`;
    suffix += 1;
  }

  used.add(candidate);
  return candidate;
}

function buildCommandClassBase(commandName: string): string {
  const candidate = pascalCase(commandName);
  if (!candidate) {
    return "GeneratedCommand";
  }

  return /^[0-9]/.test(candidate) ? `Command${candidate}` : candidate;
}

function buildCommandEndpointBase(commandName: string): string {
  return slugifyFileName(commandName) || "generated-command";
}

function buildCommandGroupBase(groupPath: string): string {
  if (!groupPath) {
    return "Default";
  }

  const parts = groupPath.split("/").filter(Boolean);
  const candidate = parts.map((part) => pascalCase(part)).join("");
  return candidate || "Default";
}

export function buildCommandGroupSlug(groupPath: string): string {
  if (!groupPath) {
    return "default";
  }

  return groupPath
    .split("/")
    .filter(Boolean)
    .map((part) => slugifyFileName(part) || "group")
    .join("/");
}

export function buildApplicationClassName(projectName: string): string {
  const candidate = pascalCase(projectName) || "Generated";
  return /^[0-9]/.test(candidate) ? `App${candidate}Application` : `${candidate}Application`;
}

export function buildAccessorName(fieldName: string): string {
  const candidate = pascalCase(fieldName);
  return candidate || "Value";
}

export function buildJavaPackage(basePackage: string, segment: string): string {
  return `${basePackage}.${segment}`;
}

export function sanitizeJavaIdentifier(value: string, fallback = "value"): string {
  const sanitized = value
    .trim()
    .replace(/[^\p{L}\p{N}_$]+/gu, "_")
    .replace(/^_+|_+$/g, "");

  if (!sanitized) {
    return fallback;
  }

  if (/^\d/.test(sanitized)) {
    return `_${sanitized}`;
  }

  return sanitized;
}

export function sanitizeTsIdentifier(value: string, fallback = "PageValue"): string {
  const sanitized = value
    .trim()
    .replace(/[^\p{L}\p{N}_$]+/gu, "_")
    .replace(/^_+|_+$/g, "");

  if (!sanitized) {
    return fallback;
  }

  if (/^\d/u.test(sanitized)) {
    return `Page${sanitized}`;
  }

  return sanitized;
}

export function buildNamingContext(analysis: ProjectAnalysis): NamingContext {
  const pageAliases = new Map<string, string>();
  const pageViewNames = new Map<string, string>();
  const pageCodeNames = new Map<string, string>();
  const commandAliases = new Map<string, string>();
  const commandsByName = new Map<string, ServerCommandDefinition>();
  const commandEndpoints = new Map<string, string>();
  const tableAliases = new Map<string, string>();
  const controlHandlers = new Map<string, string>();
  const commandParams = new Map<string, string>();
  const commandReturns = new Map<string, string>();
  const tableFields = new Map<string, string>();
  const usedPageViewNames = new Set<string>();
  const usedPageCodeNames = new Set<string>();
  const usedCommandAliases = new Set<string>();
  const usedCommandEndpoints = new Set<string>();
  const usedTableAliases = new Set<string>();

  analysis.pages.forEach((page, index) => {
    pageAliases.set(page.name, `Page${padIndex(index)}`);
    const pageBaseName = buildUniqueName(
      pascalCase(page.name) || `Page${padIndex(index)}`,
      usedPageViewNames,
    );
    pageViewNames.set(page.name, pageBaseName);
    pageCodeNames.set(
      page.name,
      buildUniqueName(sanitizeTsIdentifier(pageBaseName, `Page${padIndex(index)}`), usedPageCodeNames),
    );
    page.controls.forEach((control, controlIndex) => {
      controlHandlers.set(`${page.name}::${control.cell}`, `handleControl${padIndex(controlIndex)}`);
    });
  });

  analysis.serverCommands.forEach((command) => {
    const usedParameterNames = new Set<string>();
    const usedReturnNames = new Set<string>();

    commandsByName.set(command.name, command);
    commandAliases.set(
      command.name,
      buildUniqueName(buildCommandClassBase(command.name), usedCommandAliases),
    );
    commandEndpoints.set(
      command.name,
      buildUniqueName(buildCommandEndpointBase(command.name), usedCommandEndpoints),
    );
    command.parameters.forEach((parameter) => {
      commandParams.set(
        `${command.name}::${parameter.name}`,
        buildUniqueName(sanitizeJavaIdentifier(parameter.name, "param"), usedParameterNames),
      );
    });
    command.returnProperties.forEach((property) => {
      commandReturns.set(
        `${command.name}::${property}`,
        buildUniqueName(sanitizeJavaIdentifier(property, "result"), usedReturnNames),
      );
    });
  });

  analysis.tables.forEach((table, index) => {
    tableAliases.set(
      table.name,
      buildUniqueName(pascalCase(table.name) || `Table${padIndex(index)}`, usedTableAliases),
    );
    table.columns.forEach((column, columnIndex) => {
      tableFields.set(`${table.name}::${column.name}`, `field${padIndex(columnIndex)}`);
    });
  });

  return {
    pageAliases,
    pageViewNames,
    pageCodeNames,
    commandAliases,
    commandsByName,
    commandEndpoints,
    tableAliases,
    controlHandlers,
    commandParams,
    commandReturns,
    tableFields,
  };
}

export function getPageAlias(context: NamingContext, pageName: string): string {
  return context.pageAliases.get(pageName) ?? "Page00";
}

export function getPageViewName(context: NamingContext, pageName: string): string {
  return context.pageViewNames.get(pageName) ?? getPageAlias(context, pageName);
}

export function getPageCodeName(context: NamingContext, pageName: string): string {
  return context.pageCodeNames.get(pageName) ?? sanitizeTsIdentifier(getPageViewName(context, pageName), "Page00");
}

export function getCommandAlias(context: NamingContext, commandName: string): string {
  return context.commandAliases.get(commandName) ?? buildCommandClassBase(commandName);
}

export function getCommandDefinition(
  context: NamingContext,
  commandName?: string,
): ServerCommandDefinition | undefined {
  return commandName ? context.commandsByName.get(commandName) : undefined;
}

export function getPageRoutePath(context: NamingContext, pageName?: string): string | null {
  if (!pageName) {
    return null;
  }

  return `/${toKebabFromAlias(getPageAlias(context, pageName))}`;
}

export function getTableAlias(context: NamingContext, tableName: string): string {
  return context.tableAliases.get(tableName) ?? "Table00";
}

export function getControlHandler(context: NamingContext, pageName: string, control: PageControl): string {
  return context.controlHandlers.get(`${pageName}::${control.cell}`) ?? "handleControl";
}

export function getCommandParameterAlias(
  context: NamingContext,
  commandName: string,
  parameterName: string,
): string {
  return context.commandParams.get(`${commandName}::${parameterName}`) ?? sanitizeJavaIdentifier(parameterName, "param");
}

export function getCommandReturnAlias(
  context: NamingContext,
  commandName: string,
  propertyName: string,
): string {
  return context.commandReturns.get(`${commandName}::${propertyName}`) ?? sanitizeJavaIdentifier(propertyName, "result");
}

export function getTableFieldAlias(context: NamingContext, tableName: string, columnName: string): string {
  return context.tableFields.get(`${tableName}::${columnName}`) ?? sanitizeJavaIdentifier(columnName, "field");
}

export function buildCommandRequestClassName(
  context: NamingContext,
  command: ServerCommandDefinition,
): string {
  return `${getCommandAlias(context, command.name)}Request`;
}

export function buildCommandResponseClassName(
  context: NamingContext,
  command: ServerCommandDefinition,
): string {
  return `${getCommandAlias(context, command.name)}Response`;
}

export function buildCommandServiceClassName(
  context: NamingContext,
  command: ServerCommandDefinition,
): string {
  return `${getCommandAlias(context, command.name)}Service`;
}

export function buildCommandControllerClassName(groupPath: string): string {
  return `${buildCommandGroupBase(groupPath)}Controller`;
}

export function buildCommandEndpoint(context: NamingContext, command: ServerCommandDefinition): string {
  const groupSlug = buildCommandGroupSlug(command.groupPath);
  return `/api/commands/${groupSlug}/${context.commandEndpoints.get(command.name) ?? "generated-command"}`;
}

export function buildTableRecordClassName(context: NamingContext, table: TableDefinition): string {
  return `${getTableAlias(context, table.name)}Record`;
}

export function buildTableRepositoryClassName(context: NamingContext, table: TableDefinition): string {
  return `${getTableAlias(context, table.name)}Repository`;
}

export function buildTableServiceClassName(context: NamingContext, table: TableDefinition): string {
  return `${getTableAlias(context, table.name)}BuiltinDataService`;
}

export function buildPageViewClassName(context: NamingContext, page: PageDefinition): string {
  return `${getPageCodeName(context, page.name)}View`;
}

export function buildPagePanelClassName(context: NamingContext, page: PageDefinition): string {
  return `${getPageCodeName(context, page.name)}Panel`;
}

export function buildPageStoreFunctionName(context: NamingContext, page: PageDefinition): string {
  return `use${getPageCodeName(context, page.name)}Store`;
}

export function buildPageActionsFunctionName(context: NamingContext, page: PageDefinition): string {
  return `use${getPageCodeName(context, page.name)}Actions`;
}

export function buildPageViewFileName(context: NamingContext, page: PageDefinition): string {
  return `${getPageViewName(context, page.name)}View.vue`;
}

export function buildPagePanelFileName(context: NamingContext, page: PageDefinition): string {
  return `${getPageViewName(context, page.name)}Panel.vue`;
}

export function buildPageStoreFileName(context: NamingContext, page: PageDefinition): string {
  return `use${getPageViewName(context, page.name)}Store.ts`;
}

export function buildPageActionsFileName(context: NamingContext, page: PageDefinition): string {
  return `use${getPageViewName(context, page.name)}Actions.ts`;
}

export function buildPageStyleFileName(context: NamingContext, page: PageDefinition): string {
  return `${toKebabFromAlias(getPageAlias(context, page.name))}.css`;
}

export function buildPageFlowFileName(context: NamingContext, page: PageDefinition): string {
  return `${toKebabFromAlias(getPageAlias(context, page.name))}-flow.md`;
}

export function buildPageCssToken(context: NamingContext, page: PageDefinition): string {
  return `screen-${toKebabFromAlias(getPageAlias(context, page.name))}`;
}

export function lowerFirst(value: string): string {
  return value ? `${value.charAt(0).toLowerCase()}${value.slice(1)}` : value;
}

export function flattenPageCommands(commands: PageCommand[]): PageCommand[] {
  const flattened: PageCommand[] = [];

  commands.forEach((command) => {
    flattened.push(command);
    if (command.kind === "condition") {
      (command.conditions ?? []).forEach((branch) => {
        flattened.push(...flattenPageCommands(branch.commands));
      });
    }

    if (command.loop?.commands) {
      flattened.push(...flattenPageCommands(command.loop.commands));
    }

    if (command.subCommands?.length) {
      flattened.push(...flattenPageCommands(command.subCommands));
    }
  });

  return flattened;
}

export function pageInvokesServerCommand(page: PageDefinition, commandName: string): boolean {
  const pageCommands = flattenPageCommands(page.pageLoadedCommands);
  const controlCommands = page.controls.flatMap((control) => flattenPageCommands(control.commands));

  return [...pageCommands, ...controlCommands].some(
    (command) => command.kind === "request-server-command" && command.serverCommandName === commandName,
  );
}

export function collectPageTableHints(page: PageDefinition): Set<string> {
  const tableNames = new Set<string>();

  page.namedBindings.forEach((binding) => tableNames.add(binding.binding.tableName));
  page.listViews.forEach((listView) => tableNames.add(listView.tableName));
  page.controls.forEach((control) => {
    control.bindings.forEach((binding) => tableNames.add(binding.tableName));
    if (control.dataSource) {
      tableNames.add(control.dataSource);
    }
  });

  flattenPageCommands([...page.pageLoadedCommands, ...page.controls.flatMap((control) => control.commands)]).forEach(
    (command) => {
      command.bindings?.forEach((binding) => tableNames.add(binding.tableName));
      if (command.currentRowBinding?.tableName) {
        tableNames.add(command.currentRowBinding.tableName);
      }
      if (command.targetTableName) {
        tableNames.add(command.targetTableName);
      }
    },
  );

  return tableNames;
}
