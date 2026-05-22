import type { PageControl, PageDefinition } from "../core/types.js";
import { indent } from "../core/utils.js";
import {
  buildCommandEndpoint,
  buildPageActionsFunctionName,
  flattenPageCommands,
  getCommandDefinition,
  getControlHandler,
  getPageRoutePath,
  type NamingContext,
} from "./naming.js";
import {
  collectActionCommandKinds,
  renderControlActionBlocks,
  renderPageLoadCalls,
} from "./page-actions-generator.js";
import { renderBindingLiteral } from "./render-utils.js";

export function renderPageActions(context: NamingContext, page: PageDefinition): string {
  const actionsFn = buildPageActionsFunctionName(context, page);
  const dependencies = {
    flattenPageCommands,
    getCommandEndpoint: (commandName?: string) => {
      if (!commandName) {
        return null;
      }

      const commandDefinition = getCommandDefinition(context, commandName);
      return commandDefinition ? buildCommandEndpoint(context, commandDefinition) : null;
    },
    getPageRoutePath: (pageName?: string) => getPageRoutePath(context, pageName),
    getControlHandler: (pageName: string, control: PageControl) => getControlHandler(context, pageName, control),
    renderBindingLiteral,
  };

  const pageLoadCalls = [
    ...renderPageLoadCalls(page, dependencies),
    ...page.listViews.map(
      (listView) =>
        `store.listViews["${listView.name}"] = await builtinDataService.fetchList("${listView.tableName}");`,
    ),
  ];
  const pageLoadBody = pageLoadCalls.length > 0 ? pageLoadCalls.join("\n") : "return;";

  const controlBlocks = renderControlActionBlocks(page, dependencies);

  const allCommands = [
    ...flattenPageCommands(page.pageLoadedCommands),
    ...page.controls.flatMap((control) => flattenPageCommands(control.commands)),
  ];
  const commandKinds = collectActionCommandKinds(page, dependencies);

  const needsExecuteServerCommand = commandKinds.has("request-server-command");
  const needsClientCommand = commandKinds.has("client-command");
  const needsNavigateToPage = commandKinds.has("navigate");
  const needsOpenPopup = commandKinds.has("show-popup");
  const needsSetCellValue = commandKinds.has("set-cell-property");
  const needsCondition = commandKinds.has("condition");
  const needsSetCurrentRow = commandKinds.has("set-current-row");
  const needsUpdateListView = commandKinds.has("update-listview");
  const needsRunLoop = commandKinds.has("loop");
  const needsRunQuery = commandKinds.has("query");
  const needsDeleteCurrentRecord = commandKinds.has("delete-record");
  const needsShowNotice = commandKinds.has("notice") || commandKinds.has("share");
  const needsStartLoading = commandKinds.has("start-loading");
  const needsEndLoading = commandKinds.has("end-loading");
  const needsSerializeToParameter = commandKinds.has("json-serialize");
  const needsSetLayoutState = commandKinds.has("set-row-column-layout");
  const needsOperateCellType = commandKinds.has("operate-cell-type");
  const needsShareCommand = commandKinds.has("share");
  const needsStartProcess = commandKinds.has("process-start");
  const needsUploadFiles = commandKinds.has("upload");
  const needsExportListView = commandKinds.has("export-listview");
  const needsConfirmDialog = commandKinds.has("show-message-box");
  const needsReloadActiveLists = allCommands.some(
    (command) => command.kind === "close-popup" && command.reloadData,
  );

  const needsBuiltinDataService =
    page.listViews.length > 0 ||
    commandKinds.has("set-parameter") ||
    needsUpdateListView ||
    needsRunQuery ||
    needsReloadActiveLists;
  const needsCommandService = needsExecuteServerCommand;
  const needsCoreValueHelpers = [
    needsExecuteServerCommand,
    needsClientCommand,
    commandKinds.has("set-parameter"),
    needsNavigateToPage,
    needsOpenPopup,
    needsSetCellValue,
    needsCondition,
    needsSetCurrentRow,
    needsUpdateListView,
    needsRunLoop,
    needsDeleteCurrentRecord,
    needsSerializeToParameter,
    needsOperateCellType,
    needsShareCommand,
    needsStartProcess,
    needsUploadFiles,
    needsExportListView,
  ].some(Boolean);

  const exports = [
    "onPageLoad",
    ...page.controls.map((control) => getControlHandler(context, page.name, control)),
  ].join(",\n      ");

  const imports = [`import type { PageStoreContext } from "../types/app.types";`];
  if (needsBuiltinDataService) {
    imports.push(`import { useBuiltinDataService } from "../services/builtin-data.service";`);
  }
  if (needsCommandService) {
    imports.push(`import { useCommandService } from "../services/command.service";`);
  }

  const serviceInitializers: string[] = [];
  if (needsBuiltinDataService) {
    serviceInitializers.push(`const builtinDataService = useBuiltinDataService();`);
  }
  if (needsCommandService) {
    serviceInitializers.push(`const commandService = useCommandService();`);
  }

  const formatHelperSection = (block: string) =>
    indent(
      block
        .split("\n")
        .map((line, index) => (index > 0 && line.startsWith("  ") ? line.slice(2) : line))
        .join("\n"),
      "  ",
    );

  const helperSections: string[] = [];
  if (needsCoreValueHelpers) {
    helperSections.push(`function extractCellKey(expression: string | null): string | null {
    if (!expression) {
      return null;
    }

    const match = expression.match(/^=?(?:'([^']+)'|([^!]+))!(.+)$/);
    if (!match) {
      return expression.replace(/^=/, "").trim() || null;
    }

    return match[3]?.trim() || null;
  }

  function unwrapResponse(value: unknown): unknown {
    if (value && typeof value === "object" && "data" in (value as Record<string, unknown>)) {
      return (value as { data?: unknown }).data;
    }

    return value;
  }

  function resolveScopedValue(keyPath: string): unknown {
    const directFormValue = store.form[keyPath];
    if (directFormValue !== undefined) {
      return unwrapResponse(directFormValue);
    }

    const directRuntimeValue = store.runtimeParams[keyPath];
    if (directRuntimeValue !== undefined) {
      return unwrapResponse(directRuntimeValue);
    }

    const segments = keyPath.split(".");
    const baseKey = segments.shift();
    if (!baseKey) {
      return undefined;
    }

    const baseValue =
      store.runtimeParams[baseKey] !== undefined
        ? unwrapResponse(store.runtimeParams[baseKey])
        : store.form[baseKey] !== undefined
          ? unwrapResponse(store.form[baseKey])
          : undefined;

    return segments.reduce<unknown>((current, segment) => {
      if (!current || typeof current !== "object") {
        return undefined;
      }

      return (current as Record<string, unknown>)[segment];
    }, baseValue);
  }

  function normalizeCollection(value: unknown): unknown[] {
    const raw = unwrapResponse(value);
    if (Array.isArray(raw)) {
      return raw;
    }

    if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
      return Array.from({ length: raw }, (_, index) => index);
    }

    if (raw && typeof raw === "object") {
      return Object.values(raw as Record<string, unknown>);
    }

    return [];
  }

  function splitFormulaParts(value: string, separator: string): string[] {
    const parts: string[] = [];
    let current = "";
    let depth = 0;
    let inDoubleQuote = false;
    let inSingleQuote = false;

    for (let index = 0; index < value.length; index += 1) {
      const char = value[index];
      const prev = index > 0 ? value[index - 1] : "";

      if (char === "\\\"" && prev !== "\\\\" && !inSingleQuote) {
        inDoubleQuote = !inDoubleQuote;
      } else if (char === "'" && prev !== "\\\\" && !inDoubleQuote) {
        inSingleQuote = !inSingleQuote;
      } else if (!inDoubleQuote && !inSingleQuote) {
        if (char === "(") {
          depth += 1;
        } else if (char === ")") {
          depth = Math.max(0, depth - 1);
        } else if (char === separator && depth === 0) {
          parts.push(current.trim());
          current = "";
          continue;
        }
      }

      current += char;
    }

    if (current.trim()) {
      parts.push(current.trim());
    }

    return parts;
  }

  function stripFormulaQuotes(value: string): string {
    const trimmed = value.trim();
    if (
      (trimmed.startsWith("\\\"") && trimmed.endsWith("\\\"")) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'"))
    ) {
      return trimmed.slice(1, -1);
    }

    return trimmed;
  }

  function readUrlQueryValue(name: string): string {
    if (typeof window === "undefined") {
      return "";
    }

    const hash = window.location.hash ?? "";
    const queryPart = hash.includes("?") ? hash.slice(hash.indexOf("?") + 1) : "";
    const searchParams = new URLSearchParams(queryPart || window.location.search);
    return searchParams.get(name) ?? "";
  }

  function formatDateValue(value: unknown, format: string): string {
    const date = value instanceof Date ? value : new Date(String(value ?? ""));
    if (Number.isNaN(date.getTime())) {
      return String(value ?? "");
    }

    const parts: Record<string, string> = {
      YYYY: String(date.getFullYear()),
      MM: String(date.getMonth() + 1).padStart(2, "0"),
      dd: String(date.getDate()).padStart(2, "0"),
      HH: String(date.getHours()).padStart(2, "0"),
      mm: String(date.getMinutes()).padStart(2, "0"),
      ss: String(date.getSeconds()).padStart(2, "0"),
    };

    return Object.entries(parts).reduce(
      (result, [token, tokenValue]) => result.replaceAll(token, tokenValue),
      format,
    );
  }

  function evaluateFormulaBody(body: string): unknown {
    const trimmed = body.trim();
    if (!trimmed) {
      return "";
    }

    const concatParts = splitFormulaParts(trimmed, "&");
    if (concatParts.length > 1) {
      return concatParts.map((part) => String(evaluateFormulaBody(part) ?? "")).join("");
    }

    if (/^-?\\d+(?:\\.\\d+)?$/.test(trimmed)) {
      return Number(trimmed);
    }

    if (trimmed === "true") {
      return true;
    }

    if (trimmed === "false") {
      return false;
    }

    if (
      (trimmed.startsWith("\\\"") && trimmed.endsWith("\\\"")) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'"))
    ) {
      return stripFormulaQuotes(trimmed);
    }

    const functionMatch = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)\\((.*)\\)$/);
    if (functionMatch) {
      const [, functionName, rawArgs] = functionMatch;
      const args = splitFormulaParts(rawArgs, ",");

      switch (functionName.toUpperCase()) {
        case "NOW":
          return new Date();
        case "GETURLQUERYVALUE":
          return readUrlQueryValue(String(evaluateFormulaBody(args[0] ?? "")));
        case "SUBSTITUTE": {
          const source = String(evaluateFormulaBody(args[0] ?? "") ?? "");
          const search = String(evaluateFormulaBody(args[1] ?? "") ?? "");
          const replacement = String(evaluateFormulaBody(args[2] ?? "") ?? "");
          return source.replaceAll(search, replacement);
        }
        case "TEXT":
          return formatDateValue(evaluateFormulaBody(args[0] ?? ""), stripFormulaQuotes(args[1] ?? "\\\"\\\""));
        default:
          return trimmed;
      }
    }

    const cellKey = extractCellKey(trimmed.startsWith("=") ? trimmed : "=" + trimmed);
    if (cellKey) {
      const resolved = resolveScopedValue(cellKey);
      if (resolved !== undefined) {
        return resolved;
      }
    }

    const scopedValue = resolveScopedValue(trimmed);
    if (scopedValue !== undefined) {
      return scopedValue;
    }

    return trimmed;
  }

  function resolveExpressionValue(expression: string | null, literalValue: unknown = null): unknown {
    if (!expression) {
      return literalValue;
    }

    if (/^=-?\\d+(?:\\.\\d+)?$/.test(expression)) {
      return Number(expression.slice(1));
    }

    if (expression === "=true") {
      return true;
    }

    if (expression === "=false") {
      return false;
    }

    if (expression.startsWith("=")) {
      return evaluateFormulaBody(expression.slice(1));
    }

    const cellKey = extractCellKey(expression);
    if (cellKey) {
      const resolved = resolveScopedValue(cellKey);
      if (resolved !== undefined) {
        return resolved;
      }
    }

    return evaluateFormulaBody(expression);
  }

  function materializePassValues(passValues: Array<{ sourceExpression?: string; literalValue?: string | number | boolean | null; targetExpression?: string }>): Record<string, unknown> {
    const values: Record<string, unknown> = {};

    passValues.forEach((item) => {
      const targetKey = extractCellKey(item.targetExpression ?? null);
      if (!targetKey) {
        return;
      }

      values[targetKey] = resolveExpressionValue(item.sourceExpression ?? null, item.literalValue ?? null);
    });

    return values;
  }

  function assignTargetValue(target: string | null, value: unknown) {
    if (!target) {
      return;
    }

    const targetKey = extractCellKey(target);
    if (targetKey && (target.includes("!") || target.startsWith("="))) {
      store.form[targetKey] = value;
      return;
    }

    store.runtimeParams[targetKey ?? target] = value;
  }`);
  }

  if (needsExecuteServerCommand || needsClientCommand || commandKinds.has("set-parameter") || needsRunQuery) {
    helperSections.push(`function buildCommandPayload(
    requestParameters: Array<{ targetName?: string; sourceExpression?: string; literalValue?: string | number | boolean | null }>
  ): Record<string, unknown> {
    if (requestParameters.length === 0) {
      return store.form;
    }

    return Object.fromEntries(
      requestParameters
        .filter((item) => item.targetName)
        .map((item) => [
          item.targetName as string,
          resolveExpressionValue(item.sourceExpression ?? null, item.literalValue ?? null),
        ]),
    );
  }

  function wrapDataRows(response: unknown, rows: unknown[]) {
    if (response && typeof response === "object" && "data" in (response as Record<string, unknown>)) {
      return {
        ...(response as Record<string, unknown>),
        data: rows,
      };
    }

    return rows;
  }

  async function fetchTableRows(
    tableName: string,
    filters: Array<{ targetName?: string; sourceExpression?: string; literalValue?: string | number | boolean | null }>
  ) {
    const response = await builtinDataService.fetchList(tableName);
    const rawRows = unwrapResponse(response);
    const rows = Array.isArray(rawRows) ? rawRows : [];

    if (filters.length === 0) {
      return wrapDataRows(response, rows);
    }

    const filteredRows = rows.filter((row) => {
      if (!row || typeof row !== "object") {
        return false;
      }

      return filters.every((filter) => {
        if (!filter.targetName) {
          return true;
        }

        const expectedValue = resolveExpressionValue(filter.sourceExpression ?? null, filter.literalValue ?? null);
        return String((row as Record<string, unknown>)[filter.targetName] ?? "") === String(expectedValue ?? "");
      });
    });

    return wrapDataRows(response, filteredRows);
  }

  async function loadParameterValue(
    parameterName: string,
    tableName: string,
    bindings: Array<{ tableName: string; columnName?: string }>,
    filters: Array<{ targetName?: string; sourceExpression?: string; literalValue?: string | number | boolean | null }>
  ) {
    const response = await fetchTableRows(tableName, filters);
    const rows = unwrapResponse(response);

    if (!Array.isArray(rows)) {
      store.runtimeParams[parameterName] = rows;
      return;
    }

    const selectedRows = rows.map((row) => {
      if (!row || typeof row !== "object") {
        return row;
      }

      if (bindings.length === 0) {
        return row;
      }

      return Object.fromEntries(
        bindings.map((binding) => [
          binding.columnName ?? binding.tableName,
          (row as Record<string, unknown>)[binding.columnName ?? binding.tableName],
        ]),
      );
    });

    store.runtimeParams[parameterName] =
      selectedRows.length <= 1 ? selectedRows[0] ?? null : selectedRows;
  }

  function applyMappedValues(
    response: unknown,
    resultMappings: Array<{ sourcePropertyName?: string; targetExpression?: string; targetName?: string }>,
    errorCodeTarget: string | null,
    errorMessageTarget: string | null
  ) {
    const rawResponse = unwrapResponse(response);
    const record = rawResponse && typeof rawResponse === "object" ? rawResponse as Record<string, unknown> : {};

    if (errorCodeTarget) {
      assignTargetValue(errorCodeTarget, record.code ?? record.errorCode ?? null);
    }

    if (errorMessageTarget) {
      assignTargetValue(errorMessageTarget, record.message ?? record.errorMessage ?? null);
    }

    resultMappings.forEach((mapping) => {
      if (!mapping.sourcePropertyName) {
        return;
      }

      assignTargetValue(mapping.targetExpression ?? mapping.targetName ?? null, record[mapping.sourcePropertyName]);
    });
  }

  async function executeServerCommand(
    endpoint: string,
    requestParameters: Array<{ targetName?: string; sourceExpression?: string; literalValue?: string | number | boolean | null }>,
    resultMappings: Array<{ sourcePropertyName?: string; targetExpression?: string }>,
    errorCodeTarget: string | null,
    errorMessageTarget: string | null
  ) {
    const payload = buildCommandPayload(requestParameters);
    const response = await commandService.execute(endpoint, payload);
    applyMappedValues(response.data ?? response, resultMappings, errorCodeTarget, errorMessageTarget);
    store.runtimeParams.lastCommandResponse = response.data ?? response;
    return response;
  }`);
  }

  if (needsNavigateToPage) {
    helperSections.push(`async function navigateToPage(
    pageName: string,
    routePath: string | null,
    passValues: Array<{ sourceExpression?: string; literalValue?: string | number | boolean | null; targetExpression?: string }>
  ) {
    const payload = materializePassValues(passValues);
    store.runtimeParams.lastNavigation = { pageName, routePath, payload };

    if (Object.keys(payload).length > 0) {
      store.runtimeParams.pageTransfers = {
        ...(store.runtimeParams.pageTransfers as Record<string, unknown> | undefined),
        [pageName]: payload,
      };
    }

    if (routePath && typeof window !== "undefined") {
      window.location.hash = routePath;
    }
  }`);
  }

  if (needsOpenPopup) {
    helperSections.push(`function openPopup(
    pageName: string,
    passValues: Array<{ sourceExpression?: string; literalValue?: string | number | boolean | null; targetExpression?: string }>,
    options: { popupDisplayMode?: number; drawerDirection?: number; showDrawerHeader?: boolean }
  ) {
    store.activePopup = {
      pageName,
      passValues: materializePassValues(passValues),
      popupDisplayMode: options.popupDisplayMode,
      drawerDirection: options.drawerDirection,
      showDrawerHeader: options.showDrawerHeader,
    };
  }`);
  }

  if (needsSetCellValue) {
    helperSections.push(`function setCellValue(targetExpression: string, valueExpression: string | null, literalValue: unknown) {
    const targetKey = extractCellKey(targetExpression);
    if (!targetKey) {
      return;
    }

    store.form[targetKey] = resolveExpressionValue(valueExpression, literalValue);
  }`);
  }

  if (needsCondition) {
    helperSections.push(`function readCurrentUserValue(propertyName: string | undefined): unknown {
    if (!propertyName) {
      return undefined;
    }

    const currentUser =
      (store.runtimeParams.currentUser as Record<string, unknown> | undefined) ??
      (typeof window !== "undefined"
        ? (window as Window & { __HZG_CURRENT_USER__?: Record<string, unknown> }).__HZG_CURRENT_USER__
        : undefined);

    return currentUser?.[propertyName];
  }

  function evaluateCondition(condition: {
    sourceKind: "page-cell" | "current-user" | "unknown";
    sourceExpression?: string;
    currentUserProperty?: string;
    expectedValue?: string | number | boolean | null;
    compareType?: number;
  }): boolean {
    const actualValue =
      condition.sourceKind === "current-user"
        ? readCurrentUserValue(condition.currentUserProperty)
        : condition.sourceKind === "page-cell"
          ? resolveExpressionValue(condition.sourceExpression ?? null)
          : undefined;

    switch (condition.compareType) {
      case 11:
        return String(actualValue ?? "") !== String(condition.expectedValue ?? "");
      case 10:
      case undefined:
        return String(actualValue ?? "") === String(condition.expectedValue ?? "");
      default:
        return String(actualValue ?? "") === String(condition.expectedValue ?? "");
    }
  }`);
  }

  if (needsSetCurrentRow) {
    helperSections.push(`function setCurrentRow(binding: {
    tableName: string;
    columnName?: string;
    valueExpression?: string;
    literalValue?: string | number | boolean | null;
  }) {
    const value = resolveExpressionValue(binding.valueExpression ?? null, binding.literalValue ?? null);
    const currentRows =
      (store.runtimeParams.currentRows as Record<string, Record<string, unknown>> | undefined) ?? {};
    const tableState = currentRows[binding.tableName] ?? {};

    tableState[binding.columnName ?? "__value__"] = value;
    currentRows[binding.tableName] = tableState;
    store.runtimeParams.currentRows = currentRows;
  }`);
  }

  if (needsUpdateListView) {
    helperSections.push(`async function updateListView(
    listViewName: string,
    updateType: number,
    propertyAssignments: Array<{ targetExpression: string; valueExpression?: string; literalValue?: string | number | boolean | null }>
  ) {
    if (updateType === 6) {
      const tableName = (store.runtimeParams.listViewSources as Record<string, string> | undefined)?.[listViewName];
      if (tableName) {
        store.listViews[listViewName] = await builtinDataService.fetchList(tableName);
      }
      return;
    }

    const currentValue = store.listViews[listViewName];
    const normalized = unwrapResponse(currentValue);
    const rows = Array.isArray(normalized) ? [...normalized] : [];
    const rowPayload = Object.fromEntries(
      propertyAssignments.map((assignment) => [
        extractCellKey(assignment.targetExpression) ?? assignment.targetExpression,
        resolveExpressionValue(assignment.valueExpression ?? null, assignment.literalValue ?? null),
      ]),
    );

    if (updateType === 3 && rows.length > 0) {
      rows[rows.length - 1] = {
        ...(rows[rows.length - 1] as Record<string, unknown>),
        ...rowPayload,
      };
    } else {
      rows.push(rowPayload);
    }

    if (currentValue && typeof currentValue === "object" && "data" in (currentValue as Record<string, unknown>)) {
      (currentValue as { data?: unknown }).data = rows;
      store.listViews[listViewName] = currentValue;
      return;
    }

    store.listViews[listViewName] = rows;
  }`);
  }

  if (needsRunLoop) {
    helperSections.push(`async function runLoop(
    sourceExpression: string,
    itemParamName: string,
    runner: () => Promise<void>
  ) {
    const items = normalizeCollection(resolveExpressionValue(sourceExpression, null));
    for (const item of items) {
      store.runtimeParams[itemParamName] = item;
      await runner();
    }
  }`);
  }

  if (needsRunQuery) {
    helperSections.push(`async function runQuery(
    targetTableName: string,
    filters: Array<{ targetName?: string; sourceExpression?: string; literalValue?: string | number | boolean | null }>
  ) {
    if (!targetTableName) {
      return;
    }

    const response = await fetchTableRows(targetTableName, filters);
    const listViewSources = (store.runtimeParams.listViewSources as Record<string, string> | undefined) ?? {};
    let applied = false;

    Object.entries(listViewSources).forEach(([listViewName, tableName]) => {
      if (tableName !== targetTableName) {
        return;
      }

      store.listViews[listViewName] = response;
      applied = true;
    });

    if (!applied) {
      store.runtimeParams.queryResults = {
        ...(store.runtimeParams.queryResults as Record<string, unknown> | undefined),
        [targetTableName]: response.data ?? response,
      };
    }
  }`);
  }

  if (needsDeleteCurrentRecord) {
    helperSections.push(`function deleteCurrentRecord() {
    const currentRows = (store.runtimeParams.currentRows as Record<string, Record<string, unknown>> | undefined) ?? {};
    const currentTableNames = new Set(Object.keys(currentRows));
    const listViewSources = (store.runtimeParams.listViewSources as Record<string, string> | undefined) ?? {};

    Object.entries(listViewSources).forEach(([listViewName, tableName]) => {
      if (currentTableNames.size > 0 && !currentTableNames.has(tableName)) {
        return;
      }

      const currentValue = store.listViews[listViewName];
      const normalized = unwrapResponse(currentValue);
      if (!Array.isArray(normalized) || normalized.length === 0) {
        return;
      }

      const nextRows = normalized.slice(0, -1);
      if (currentValue && typeof currentValue === "object" && "data" in (currentValue as Record<string, unknown>)) {
        (currentValue as { data?: unknown }).data = nextRows;
        store.listViews[listViewName] = currentValue;
      } else {
        store.listViews[listViewName] = nextRows;
      }
    });

    store.runtimeParams.lastDeletedRecord = currentRows;
  }`);
  }

  if (needsShowNotice) {
    helperSections.push(`function showNotice(notice: {
    message?: string;
    title?: string;
    noticeType?: string;
    duration?: number;
  }) {
    store.runtimeParams.lastNotice = notice;
    if (typeof console !== "undefined") {
      console.info([notice.noticeType, notice.title, notice.message].filter(Boolean).join(" | "));
    }
  }`);
  }

  if (needsStartLoading) {
    helperSections.push(`function startLoading(loadingText: string) {
    store.runtimeParams.loadingState = {
      active: true,
      text: loadingText || "加载中...",
    };
  }`);
  }

  if (needsEndLoading) {
    helperSections.push(`function endLoading() {
    store.runtimeParams.loadingState = {
      active: false,
      text: "",
    };
  }`);
  }

  if (needsSerializeToParameter) {
    helperSections.push(`function serializeToParameter(sourceExpression: string, targetParameterName: string) {
    if (!targetParameterName) {
      return;
    }

    const value = resolveExpressionValue(sourceExpression, null);
    store.runtimeParams[targetParameterName] = JSON.stringify(value ?? null);
  }`);
  }

  if (needsSetLayoutState) {
    helperSections.push(`function setLayoutState(assignments: Array<{ targetExpression: string; literalValue?: string | number | boolean | null }>) {
    const layoutState =
      (store.runtimeParams.layoutState as Record<string, string | number | boolean | null> | undefined) ?? {};

    assignments.forEach((assignment) => {
      layoutState[assignment.targetExpression] = assignment.literalValue ?? null;
    });

    store.runtimeParams.layoutState = layoutState;
  }`);
  }

  if (needsOperateCellType) {
    helperSections.push(`function operateCellType(operation: {
    targetExpression?: string;
    methodName?: string;
    returnTargets?: Record<string, string>;
  }) {
    const targetKey = extractCellKey(operation.targetExpression ?? null);
    const targetValue = targetKey ? resolveScopedValue(targetKey) : undefined;

    if (operation.methodName === "GetSelectedRange") {
      const values = Array.isArray(targetValue)
        ? targetValue
        : targetValue && typeof targetValue === "object"
          ? [targetValue.start ?? targetValue.StartValue, targetValue.end ?? targetValue.EndValue]
          : [undefined, undefined];

      Object.entries(operation.returnTargets ?? {}).forEach(([name, expression]) => {
        const target = extractCellKey(expression) ?? expression;
        if (!target) {
          return;
        }

        store.runtimeParams[target] = name === "StartValue" ? values[0] ?? null : values[1] ?? null;
      });
      return;
    }

    const operations =
      (store.runtimeParams.cellOperations as Array<Record<string, unknown>> | undefined) ?? [];
    operations.push({
      targetExpression: operation.targetExpression,
      methodName: operation.methodName,
    });
    store.runtimeParams.cellOperations = operations;
  }`);
  }

  if (needsShareCommand) {
    helperSections.push(`function shareCommand(
    shareContainerId: string,
    passValues: Array<{ sourceExpression?: string; literalValue?: string | number | boolean | null; targetExpression?: string }>
  ) {
    const payload = materializePassValues(passValues);
    store.runtimeParams.lastShareCommand = {
      shareContainerId,
      payload,
    };

    const notice = Object.values(payload).map((value) => String(value)).join(" | ");
    if (notice) {
      showNotice({ message: notice, noticeType: "share" });
    }
  }`);
  }

  if (needsStartProcess) {
    helperSections.push(`function startProcess(processDefinitionExpression: string, returnResultName: string) {
    const processDefinitionId = resolveExpressionValue(processDefinitionExpression, null);
    store.runtimeParams[returnResultName] = {
      ProcessDefinitionId: processDefinitionId,
      TaskExists: processDefinitionId ? "1" : "0",
      ErrorMessage: processDefinitionId ? "" : "流程定义缺失",
    };
  }`);
  }

  if (needsUploadFiles) {
    helperSections.push(`async function uploadFiles(
    allowedExtensions: string,
    maxCount: number,
    requestParameters: Array<{ targetName?: string; sourceExpression?: string; literalValue?: string | number | boolean | null }>
  ) {
    const fileValueTarget =
      requestParameters.find((item) => item.sourceExpression === "=__uploadedFile.value")?.targetName ?? null;
    const fileNameTarget =
      requestParameters.find((item) => item.sourceExpression === "=__uploadedFile.name")?.targetName ?? null;

    const uploadedFile = {
      name: String(fileNameTarget ? resolveScopedValue(fileNameTarget) ?? "uploaded-file" : "uploaded-file"),
      value: fileValueTarget ? resolveScopedValue(fileValueTarget) ?? null : null,
      allowedExtensions,
      maxCount,
    };

    store.runtimeParams.__uploadedFile = uploadedFile;
    requestParameters.forEach((mapping) => {
      if (!mapping.targetName) {
        return;
      }

      assignTargetValue(
        mapping.targetName,
        resolveExpressionValue(mapping.sourceExpression ?? null, mapping.literalValue ?? null),
      );
    });

    store.runtimeParams.lastUploadedFile = uploadedFile;
  }`);
  }

  if (needsExportListView) {
    helperSections.push(`function exportListView(listViewName: string, exportName: string) {
    const exportedData = unwrapResponse(store.listViews[listViewName]);
    store.runtimeParams.lastExport = {
      listViewName,
      exportName: exportName || listViewName,
      data: exportedData,
    };
  }`);
  }

  if (needsClientCommand || needsExecuteServerCommand) {
    helperSections.push(`function encodeBase64(value: string): string {
    if (typeof btoa === "function") {
      return btoa(value);
    }

    const globalBuffer =
      typeof globalThis !== "undefined" && "Buffer" in globalThis
        ? (globalThis as typeof globalThis & { Buffer?: { from(input: string): { toString(encoding: string): string } } }).Buffer
        : undefined;
    return globalBuffer ? globalBuffer.from(value).toString("base64") : value;
  }

  function readLocalCache(key: string): string | null {
    if (!key) {
      return null;
    }

    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage.getItem(key);
    }

    const cache = (store.runtimeParams.__localCache as Record<string, string> | undefined) ?? {};
    return cache[key] ?? null;
  }

  function writeLocalCache(key: string, value: string) {
    if (!key) {
      return;
    }

    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(key, value);
      return;
    }

    const cache = (store.runtimeParams.__localCache as Record<string, string> | undefined) ?? {};
    cache[key] = value;
    store.runtimeParams.__localCache = cache;
  }

  function parseJsonPayload(value: unknown): unknown {
    if (typeof value !== "string") {
      return value;
    }

    try {
      return JSON.parse(value);
    } catch {
      return value;
    }
  }

  async function executeClientCommand(
    commandName: string,
    requestParameters: Array<{ targetName?: string; sourceExpression?: string; literalValue?: string | number | boolean | null }>,
    resultMappings: Array<{ sourcePropertyName?: string; targetExpression?: string; targetName?: string }>,
    targetParameterName: string | null,
    routePath: string | null,
    sourceExpression: string | null,
    listViewName: string | null
  ) {
    const payload = buildCommandPayload(requestParameters);

    const finalize = (response: unknown) => {
      if (targetParameterName) {
        store.runtimeParams[targetParameterName] = response;
      }

      applyMappedValues(response, resultMappings, null, null);
      store.runtimeParams.lastClientCommand = {
        commandName,
        payload,
        response,
      };
      return response;
    };

    switch (commandName) {
      case "url-builder": {
        const searchParams = new URLSearchParams(
          Object.entries(payload)
            .filter(([, value]) => value !== undefined && value !== null)
            .map(([key, value]) => [key, String(value)]),
        );
        return finalize(routePath ? routePath + "?" + searchParams.toString() : "?" + searchParams.toString());
      }
      case "esc-printer-print":
        return finalize({
          success: true,
          macAddress: payload.macAddress ?? null,
          template: payload.template ?? "",
        });
      case "ble-register":
      case "ble-register-async":
        return finalize({
          success: true,
          value: "BLE:" + String(payload.macAddress ?? ""),
          macAddress: payload.macAddress ?? null,
        });
      case "ble-unregister":
        return finalize({
          success: true,
          macAddress: payload.macAddress ?? null,
        });
      case "nfc-reader":
      case "nfc-reader-async": {
        const tag = String(store.runtimeParams.lastNfcTag ?? ("NFC_" + Date.now()));
        store.runtimeParams.lastNfcTag = tag;
        return finalize({
          tag,
          isSuccess: true,
          error: "",
        });
      }
      case "broadcast-mode-scan":
        return finalize({
          value: String(store.runtimeParams.lastBroadcastScan ?? ("SCAN_" + Date.now())),
        });
      case "retrieve-local-cache": {
        const cacheValue = readLocalCache(String(payload.key ?? ""));
        return finalize(cacheValue ?? "DATA_NOT_FOUND");
      }
      case "import-json-to-listview": {
        const sourceValue = parseJsonPayload(resolveExpressionValue(sourceExpression, null));
        const sourceRows = Array.isArray(sourceValue) ? sourceValue : sourceValue ? [sourceValue] : [];
        const rows = sourceRows.map((row) => {
          const record = row && typeof row === "object" ? row as Record<string, unknown> : {};
          return Object.fromEntries(
            resultMappings
              .filter((mapping) => mapping.sourcePropertyName && mapping.targetName)
              .map((mapping) => [mapping.targetName as string, record[mapping.sourcePropertyName as string]]),
          );
        });

        if (listViewName) {
          store.listViews[listViewName] = rows;
        }

        return finalize(rows);
      }
      case "set-offline-mode":
        store.runtimeParams.offlineMode = Boolean(payload.isOfflineMode);
        return finalize({ isOfflineMode: store.runtimeParams.offlineMode });
      case "get-location":
        return finalize({
          lat: 31.2304,
          lon: 121.4737,
          error: "",
          coordinateSystem: payload.coordinateSystem ?? null,
        });
      case "client-side-object-op":
        return finalize(payload);
      case "client-side-array-op": {
        const sourceArray = Array.isArray(payload.sourceArray) ? payload.sourceArray : [];
        const nextArray =
          Number(payload.operation ?? 0) === 4
            ? [...sourceArray, payload.argument]
            : [];
        return finalize(nextArray);
      }
      case "upsert-local-cache":
        writeLocalCache(String(payload.key ?? ""), String(payload.value ?? ""));
        return finalize({
          success: true,
          key: payload.key ?? null,
        });
      case "camera-take-photo":
        return finalize({
          uri: "file://snapshot-" + Date.now() + ".jpg",
          isSnapshot: Boolean(payload.isSnapshot),
        });
      case "file-add-watermark":
        return finalize({
          uri: String(payload.fileUri ?? "") + "#wm=" + encodeURIComponent(String(payload.watermarkText ?? "")),
        });
      case "file-load-base64": {
        const fileUri = String(payload.fileUri ?? "");
        return finalize(fileUri.startsWith("data:") ? fileUri : "data:text/plain;base64," + encodeBase64(fileUri));
      }
      default:
        return executeCustomCommand(commandName, payload);
    }
  }

  async function executeCustomCommand(commandName: string, payload: unknown) {
    store.runtimeParams.lastCustomCommand = {
      commandName,
      payload,
    };
    return payload;
  }`);
  }

  if (needsConfirmDialog) {
    helperSections.push(`async function confirmDialog(title: string, message: string, resultName: string) {
    const displayText = [title, message].filter(Boolean).join("\\n");
    const confirmed =
      typeof window !== "undefined" ? window.confirm(displayText || "请确认当前操作。") : true;
    const result = confirmed ? "confirm" : "cancel";
    store.runtimeParams[resultName] = result;
    return result;
  }`);
  }

  if (needsReloadActiveLists) {
    helperSections.push(`async function reloadActiveLists() {
    await Promise.all(
      Object.entries(store.listViews).map(async ([name, value]) => {
        const tableName =
          (value as { tableName?: string } | undefined)?.tableName ??
          (store.runtimeParams.listViewSources as Record<string, string> | undefined)?.[name];

        if (!tableName) {
          return;
        }

        store.listViews[name] = await builtinDataService.fetchList(tableName);
      }),
    );
  }`);
  }

  return `${imports.join("\n")}

export function ${actionsFn}(store: PageStoreContext) {
${serviceInitializers.length > 0 ? `${indent(serviceInitializers.join("\n"), "  ")}\n\n` : ""}${helperSections.length > 0 ? `${helperSections.map(formatHelperSection).join("\n\n")}\n\n` : ""}  async function onPageLoad() {
${indent(pageLoadBody, "    ")}
  }

${controlBlocks.length > 0 ? `${indent(controlBlocks.join("\n\n"), "  ")}\n\n` : ""}  return {
    ${exports}
  };
}
`;
}
