import type { BindingRef, PageCommand, PageControl, PageDefinition } from "../core/types.js";
import { indent } from "../core/utils.js";

export interface PageActionsRenderDependencies {
  flattenPageCommands(commands: PageCommand[]): PageCommand[];
  getCommandEndpoint(commandName?: string): string | null;
  getPageRoutePath(pageName?: string): string | null;
  getControlHandler(pageName: string, control: PageControl): string;
  renderBindingLiteral(bindings: BindingRef[]): string;
}

function renderCommandActionSnippet(
  command: PageCommand,
  dependencies: PageActionsRenderDependencies,
): string {
  if (command.kind === "request-server-command" && command.serverCommandName) {
    const endpoint = dependencies.getCommandEndpoint(command.serverCommandName);
    return endpoint
      ? `await executeServerCommand(
  "${endpoint}",
  ${JSON.stringify(command.requestParameters ?? [])},
  ${JSON.stringify(command.resultMappings ?? [])},
  ${JSON.stringify(command.errorCodeTarget ?? null)},
  ${JSON.stringify(command.errorMessageTarget ?? null)}
);`
      : `await executeCustomCommand("missing-server-command", ${JSON.stringify({ serverCommandName: command.serverCommandName })});`;
  }

  if (command.kind === "set-parameter") {
    const bindings = command.bindings ?? [];
    const sourceName = bindings[0]?.tableName ?? "";
    if (bindings.length > 0) {
      return `await loadParameterValue(${JSON.stringify(command.parameterName ?? "unnamed")}, ${JSON.stringify(sourceName)}, ${dependencies.renderBindingLiteral(bindings)}, ${JSON.stringify(command.requestParameters ?? [])});`;
    }

    return `store.runtimeParams[${JSON.stringify(command.parameterName ?? "unnamed")}] = resolveExpressionValue(${JSON.stringify(command.sourceExpression ?? null)}, ${JSON.stringify(command.message ?? null)});`;
  }

  if (command.kind === "navigate") {
    return `await navigateToPage(${JSON.stringify(command.targetPageName ?? "")}, ${JSON.stringify(dependencies.getPageRoutePath(command.targetPageName))}, ${JSON.stringify(command.passValues ?? [])});`;
  }

  if (command.kind === "show-popup") {
    return `openPopup(${JSON.stringify(command.targetPageName ?? "")}, ${JSON.stringify(command.passValues ?? [])}, ${JSON.stringify({
      popupDisplayMode: command.popupDisplayMode,
      drawerDirection: command.drawerDirection,
      showDrawerHeader: command.showDrawerHeader,
    })});`;
  }

  if (command.kind === "set-cell-property") {
    return (command.propertyAssignments ?? [])
      .map(
        (assignment) =>
          `setCellValue(${JSON.stringify(assignment.targetExpression)}, ${JSON.stringify(assignment.valueExpression ?? null)}, ${JSON.stringify(assignment.literalValue ?? null)});`,
      )
      .join("\n");
  }

  if (command.kind === "show-message-box") {
    return `await confirmDialog(${JSON.stringify(command.title ?? "")}, ${JSON.stringify(command.message ?? "")}, ${JSON.stringify(command.dialogResultName ?? "result")});`;
  }

  if (command.kind === "condition") {
    const branches = command.conditions ?? [];
    if (branches.length === 0) {
      return "return;";
    }

    return branches
      .map((branch, index) => {
        const branchBody =
          branch.commands.length > 0
            ? branch.commands.map((item) => renderCommandActionSnippet(item, dependencies)).join("\n")
            : "return;";

        if (!branch.condition) {
          return `${index === 0 ? "" : "else "}{
${indent(branchBody, "  ")}
}`;
        }

        const keyword = index === 0 ? "if" : "else if";
        return `${keyword} (evaluateCondition(${JSON.stringify(branch.condition)})) {
${indent(branchBody, "  ")}
}`;
      })
      .join(" ");
  }

  if (command.kind === "close-popup") {
    return `${command.reloadData ? "await reloadActiveLists();\n" : ""}store.activePopup = null;`;
  }

  if (command.kind === "set-current-row" && command.currentRowBinding) {
    return `setCurrentRow(${JSON.stringify(command.currentRowBinding)});`;
  }

  if (command.kind === "update-listview") {
    return `await updateListView(${JSON.stringify(command.listViewName ?? "")}, ${command.updateType ?? 0}, ${JSON.stringify(command.propertyAssignments ?? [])});`;
  }

  if (command.kind === "loop" && command.loop) {
    const loopBody =
      command.loop.commands.length > 0
        ? command.loop.commands.map((item) => renderCommandActionSnippet(item, dependencies)).join("\n")
        : "return;";

    return `await runLoop(${JSON.stringify(command.loop.sourceExpression ?? "")}, ${JSON.stringify(command.loop.itemParamName ?? "loopItem")}, async () => {
${indent(loopBody, "  ")}
});`;
  }

  if (command.kind === "query") {
    return `await runQuery(${JSON.stringify(command.targetTableName ?? "")}, ${JSON.stringify(command.requestParameters ?? [])});`;
  }

  if (command.kind === "delete-record") {
    return "deleteCurrentRecord();";
  }

  if (command.kind === "notice") {
    return `showNotice(${JSON.stringify(command.notice ?? {})});`;
  }

  if (command.kind === "set-row-column-layout") {
    return `setLayoutState(${JSON.stringify(command.layoutAssignments ?? [])});`;
  }

  if (command.kind === "operate-cell-type" && command.operation) {
    return `operateCellType(${JSON.stringify(command.operation)});`;
  }

  if (command.kind === "share") {
    return `shareCommand(${JSON.stringify(command.shareContainerId ?? "")}, ${JSON.stringify(command.passValues ?? [])});`;
  }

  if (command.kind === "process-start") {
    return `startProcess(${JSON.stringify(command.processDefinitionExpression ?? "")}, ${JSON.stringify(command.returnResultName ?? "processResult")});`;
  }

  if (command.kind === "stop") {
    return "return;";
  }

  if (command.kind === "start-loading") {
    return `startLoading(${JSON.stringify(command.loadingText ?? "")});`;
  }

  if (command.kind === "end-loading") {
    return "endLoading();";
  }

  if (command.kind === "json-serialize") {
    return `serializeToParameter(${JSON.stringify(command.sourceExpression ?? "")}, ${JSON.stringify(command.targetParameterName ?? "")});`;
  }

  if (command.kind === "upload") {
    const nestedCommands = command.loop?.commands ?? [];
    const nestedBody =
      nestedCommands.length > 0
        ? nestedCommands.map((item) => renderCommandActionSnippet(item, dependencies)).join("\n")
        : "return;";

    return `{
  await uploadFiles(${JSON.stringify(command.sourceExpression ?? "")}, ${Number(command.targetParameterName ?? "1")}, ${JSON.stringify(command.requestParameters ?? [])});
${indent(nestedBody, "  ")}
}`;
  }

  if (command.kind === "export-listview") {
    return `exportListView(${JSON.stringify(command.listViewName ?? "")}, ${JSON.stringify(command.targetParameterName ?? "")});`;
  }

  if (command.kind === "client-command") {
    const nestedBody =
      command.subCommands && command.subCommands.length > 0
        ? command.subCommands.map((item) => renderCommandActionSnippet(item, dependencies)).join("\n")
        : "";

    return nestedBody.length > 0
      ? `{
  await executeClientCommand(${JSON.stringify(command.clientCommandName ?? "unknown-command")}, ${JSON.stringify(command.requestParameters ?? [])}, ${JSON.stringify(command.resultMappings ?? [])}, ${JSON.stringify(command.targetParameterName ?? null)}, ${JSON.stringify(command.targetPageName ? dependencies.getPageRoutePath(command.targetPageName) : null)}, ${JSON.stringify(command.sourceExpression ?? null)}, ${JSON.stringify(command.listViewName ?? null)});
${indent(nestedBody, "  ")}
}`
      : `await executeClientCommand(${JSON.stringify(command.clientCommandName ?? "unknown-command")}, ${JSON.stringify(command.requestParameters ?? [])}, ${JSON.stringify(command.resultMappings ?? [])}, ${JSON.stringify(command.targetParameterName ?? null)}, ${JSON.stringify(command.targetPageName ? dependencies.getPageRoutePath(command.targetPageName) : null)}, ${JSON.stringify(command.sourceExpression ?? null)}, ${JSON.stringify(command.listViewName ?? null)});`;
  }

  return `await executeCustomCommand(${JSON.stringify(command.kind)}, ${JSON.stringify(command)});`;
}

export function renderControlActionBlocks(
  page: PageDefinition,
  dependencies: PageActionsRenderDependencies,
): string[] {
  return page.controls.map((control) => {
    const handlerName = dependencies.getControlHandler(page.name, control);
    const body =
      control.commands.length > 0
        ? control.commands.map((command) => renderCommandActionSnippet(command, dependencies)).join("\n")
        : "return;";

    return `async function ${handlerName}() {
${indent(body, "  ")}
}`;
  });
}

export function renderPageLoadCalls(
  page: PageDefinition,
  dependencies: PageActionsRenderDependencies,
): string[] {
  return [
    ...page.pageLoadedCommands.map((command) => renderCommandActionSnippet(command, dependencies)),
    ...page.controls
      .filter((control) => control.bindings.length > 0 || control.dataSource)
      .map((control) => {
        const source = control.dataSource ?? control.bindings[0]?.tableName ?? "UnknownSource";
        return `await store.loadBinding("${source}", "${control.name}", "${control.cell}");`;
      }),
  ];
}

export function collectActionCommandKinds(
  page: PageDefinition,
  dependencies: PageActionsRenderDependencies,
): Set<string> {
  const allCommands = [
    ...dependencies.flattenPageCommands(page.pageLoadedCommands),
    ...page.controls.flatMap((control) => dependencies.flattenPageCommands(control.commands)),
  ];
  return new Set(allCommands.map((command) => command.kind));
}
