import type {
  BindingRef,
  PageCommand,
  PageCommandCondition,
  PageCommandConditionBranch,
  PageCommandCurrentRowBinding,
  PageCommandLayoutAssignment,
  PageCommandLoopDefinition,
  PageCommandNotice,
  PageCommandOperation,
  PageCommandPropertyAssignment,
  PageCommandTransfer,
  PageControl,
  PageDefinition,
  ServerCommandParameter,
} from "../core/types.js";
import type {
  RawAttachInfo,
  RawBindingDataSourceModel,
  RawBindingInfo,
  RawCommand,
  RawCondition,
  RawConditionBranch,
  RawFormulaRef,
  RawPassValue,
  RawPropertyItem,
  RawRequestCommandParameter,
  RawServerCommandParameter,
  RawSqlCondition,
  RawTableValue,
} from "./project-raw-types.js";

export function mapColumnType(columnType?: string, databaseColumnType?: string): string {
  const source = columnType ?? databaseColumnType ?? "string";

  if (source.includes("Int")) {
    return "Long";
  }
  if (source.includes("Double")) {
    return "Double";
  }
  if (source.includes("Boolean")) {
    return "Boolean";
  }
  if (source.includes("DateTime")) {
    return "LocalDateTime";
  }
  if (source.includes("TimeSpan")) {
    return "Duration";
  }
  return "String";
}

function mapParameterType(type?: number): string {
  if (type === 1) {
    return "array";
  }
  if (type === 2) {
    return "file";
  }
  return "string";
}

function bindingFromInfo(binding?: RawBindingInfo): BindingRef[] {
  if (!binding?.TableName) {
    return [];
  }

  return [
    {
      tableName: binding.TableName,
      columnName: binding.ColumnName,
    },
  ];
}

function bindingsFromTableValue(tableValue?: RawTableValue): BindingRef[] {
  const bindings: BindingRef[] = [];

  if (tableValue?.TableName) {
    bindings.push({ tableName: tableValue.TableName });
  }

  for (const item of tableValue?.BindingInfos ?? []) {
    if (item.BindingInfo?.TableName) {
      bindings.push({
        tableName: item.BindingInfo.TableName,
        columnName: item.BindingInfo.ColumnName ?? item.ColumnName,
      });
    }
  }

  return dedupeBindings(bindings);
}

function bindingsFromDataSource(dataSource?: string | RawBindingDataSourceModel): BindingRef[] {
  if (!dataSource) {
    return [];
  }

  if (typeof dataSource === "string") {
    return [{ tableName: dataSource }];
  }

  const bindings: BindingRef[] = [];
  if (dataSource.TableName) {
    bindings.push({ tableName: dataSource.TableName });
  }

  for (const item of dataSource.BindingInfos ?? []) {
    if (item.BindingInfo?.TableName) {
      bindings.push({
        tableName: item.BindingInfo.TableName,
        columnName: item.BindingInfo.ColumnName ?? item.ColumnName,
      });
    }
  }

  return dedupeBindings(bindings);
}

function dedupeBindings(bindings: BindingRef[]): BindingRef[] {
  const seen = new Set<string>();
  return bindings.filter((binding) => {
    const key = `${binding.tableName}:${binding.columnName ?? ""}`;
    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

function formulaOrLiteral(value: string | number | boolean | null | RawFormulaRef | undefined): {
  expression?: string;
  literalValue?: string | number | boolean | null;
} {
  if (value === undefined) {
    return {};
  }

  if (value === null || typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return typeof value === "string" && value.startsWith("=")
      ? { expression: value }
      : { literalValue: value };
  }

  if (value.SerializeProperty) {
    return { expression: value.SerializeProperty };
  }

  return {};
}

function summarizePassValues(passValues?: RawPassValue[]): PageCommandTransfer[] {
  return (passValues ?? [])
    .map((passValue) => {
      const source = formulaOrLiteral(passValue.Source);
      return {
        sourceExpression: source.expression,
        literalValue: source.literalValue,
        targetExpression: passValue.TargetCell?.SerializeProperty,
      };
    })
    .filter((item) => item.targetExpression || item.sourceExpression || item.literalValue !== undefined);
}

function summarizeRequestParameters(parameters?: RawRequestCommandParameter[]): PageCommandTransfer[] {
  return (parameters ?? [])
    .map((parameter) => {
      const source = formulaOrLiteral(parameter.Value);
      return {
        targetName: parameter.ParamName,
        sourceExpression: source.expression,
        literalValue: source.literalValue,
      };
    })
    .filter((item) => item.targetName);
}

function summarizeNamedParameters(
  parameters?: Array<{
    Name?: string;
    Value?: string | number | boolean | null | RawFormulaRef;
  }>,
): PageCommandTransfer[] {
  return (parameters ?? [])
    .map((parameter) => {
      const source = formulaOrLiteral(parameter.Value);
      return {
        targetName: parameter.Name,
        sourceExpression: source.expression,
        literalValue: source.literalValue,
      };
    })
    .filter((item) => item.targetName);
}

function summarizeSqlCondition(condition?: RawSqlCondition | unknown): PageCommandTransfer[] {
  const sqlCondition = condition as RawSqlCondition | undefined;
  if (!sqlCondition?.ColumnBindingInfo?.ColumnName) {
    return [];
  }

  const source = formulaOrLiteral(sqlCondition.Value);
  return [
    {
      targetName: sqlCondition.ColumnBindingInfo.ColumnName,
      sourceExpression: source.expression,
      literalValue: source.literalValue,
    },
  ];
}

function summarizeResultMappings(command: RawCommand): {
  errorCodeTarget?: string;
  errorMessageTarget?: string;
  resultMappings: PageCommandTransfer[];
} {
  return {
    errorCodeTarget: command.ResultErrorCodeTo?.SerializeProperty,
    errorMessageTarget: command.ResultMessageTo?.SerializeProperty,
    resultMappings: (command.ReturnPropertiesTo ?? [])
      .map((item) => ({
        sourcePropertyName: item.ResultPropertyName,
        targetExpression: item.ResultTo?.SerializeProperty,
      }))
      .filter((item) => item.sourcePropertyName && item.targetExpression),
  };
}

function summarizePropertyAssignments(propertyItems?: RawPropertyItem[]): PageCommandPropertyAssignment[] {
  const assignments: PageCommandPropertyAssignment[] = [];

  for (const item of propertyItems ?? []) {
    const targetExpression = item.TargetCells?.SerializeProperty;
    if (!targetExpression) {
      continue;
    }

    const source = formulaOrLiteral(item.Value);
    assignments.push({
      targetExpression,
      valueExpression: source.expression,
      literalValue: source.literalValue,
    });
  }

  return assignments;
}

function summarizeCondition(condition?: RawCondition): PageCommandCondition | undefined {
  if (!condition) {
    return undefined;
  }

  const paramType = condition.param?.$type ?? "";
  if (paramType.includes("IfConditionPageElementParam")) {
    return {
      sourceKind: "page-cell",
      sourceExpression: condition.param?.cellLocations?.[0]?.SerializeProperty,
      expectedValue: condition.value ?? null,
      compareType: condition.compareType,
    };
  }

  if (paramType.includes("IfConditionCurrentUserInfoParam")) {
    return {
      sourceKind: "current-user",
      currentUserProperty: condition.param?.currentUserProperty?.UserProperty,
      expectedValue: condition.value ?? null,
      compareType: condition.compareType,
    };
  }

  return {
    sourceKind: "unknown",
    expectedValue: condition.value ?? null,
    compareType: condition.compareType,
  };
}

function summarizeConditionBranches(branches?: RawConditionBranch[]): PageCommandConditionBranch[] {
  return (branches ?? []).map((branch) => ({
    condition: summarizeCondition(branch.Condition),
    commands: summarizeCommands(branch.CommandList),
  }));
}

function summarizeCurrentRowBinding(
  currentRowInfo?: RawCommand["CurrentRowInfo"],
): PageCommandCurrentRowBinding | undefined {
  if (!currentRowInfo?.ColumnBindingInfo?.TableName) {
    return undefined;
  }

  const value = formulaOrLiteral(currentRowInfo.Value);
  return {
    tableName: currentRowInfo.ColumnBindingInfo.TableName,
    columnName: currentRowInfo.ColumnBindingInfo.ColumnName,
    valueExpression: value.expression,
    literalValue: value.literalValue,
  };
}

function summarizeLoop(
  loopInfo?: RawCommand["LoopInfo"],
  commands?: RawCommand[],
): PageCommandLoopDefinition | undefined {
  if (!loopInfo && !(commands && commands.length > 0)) {
    return undefined;
  }

  return {
    sourceExpression: loopInfo?.LoopCount?.SerializeProperty,
    itemParamName: loopInfo?.LoopItemParamName,
    commands: summarizeCommands(commands),
  };
}

function summarizeNotice(command: RawCommand): PageCommandNotice {
  const message = formulaOrLiteral(command.MessageFormula);
  return {
    title: command.Title,
    message: typeof message.literalValue === "string" ? message.literalValue : command.Message,
    noticeType: command.Type,
    duration: command.Duration,
  };
}

function summarizeLayoutAssignments(propertyItems?: RawCommand["PropertyItemsList"]): PageCommandLayoutAssignment[] {
  const assignments: PageCommandLayoutAssignment[] = [];
  for (const item of propertyItems ?? []) {
    const targetExpression = item.Location?.SerializeProperty;
    if (!targetExpression) {
      continue;
    }

    const source = formulaOrLiteral(item.Value);
    assignments.push({
      targetExpression,
      literalValue: source.literalValue,
    });
  }

  return assignments;
}

function summarizeOperation(command: RawCommand): PageCommandOperation {
  const returnTargets = Object.fromEntries(
    Object.entries(command.RetrunParamNames ?? {})
      .map(([key, value]) => [key, value.SerializeProperty ?? ""])
      .filter(([, value]) => value),
  );

  return {
    targetExpression: command.TargetPageElement?.SerializeProperty,
    methodName: command.MethodName,
    returnTargets,
  };
}

function summarizeCommand(command: RawCommand): PageCommand {
  const typeName = command.$type ?? "UnknownCommand";
  const shortType = typeName.split(".").pop()?.split(",")[0] ?? typeName;

  if (typeName.includes("RequestServerCommand")) {
    const resultTargets = summarizeResultMappings(command);
    return {
      kind: "request-server-command",
      summary: `Invoke server command ${command.ServerCommandName ?? "UnnamedCommand"}`,
      serverCommandName: command.ServerCommandName,
      requestParameters: summarizeRequestParameters(command.Parameters),
      resultMappings: resultTargets.resultMappings,
      errorCodeTarget: resultTargets.errorCodeTarget,
      errorMessageTarget: resultTargets.errorMessageTarget,
    };
  }

  if (typeName.includes("SetParameterCommand")) {
    const bindings = bindingsFromTableValue(command.TableValue);
    const parameterValue = formulaOrLiteral(command.ParameterValue);
    const bindingSummary =
      bindings.length > 0
        ? bindings
            .map((binding) =>
              binding.columnName ? `${binding.tableName}.${binding.columnName}` : binding.tableName,
            )
            .join(", ")
        : "no binding source";

    return {
      kind: "set-parameter",
      summary: `Load ${bindingSummary} into parameter ${command.ParameterName ?? "unnamed"}`,
      parameterName: command.ParameterName,
      bindings,
      requestParameters: summarizeSqlCondition(command.TableValue?.SqlCondition),
      sourceExpression: parameterValue.expression,
      message: typeof parameterValue.literalValue === "string" ? parameterValue.literalValue : undefined,
    };
  }

  if (typeName.includes("NavigateCommand")) {
    return {
      kind: "navigate",
      summary: `Navigate to ${command.PageName ?? "unnamed page"}`,
      targetPageName: command.PageName,
      passValues: summarizePassValues(command.PassValues),
    };
  }

  if (typeName.includes("ShowPopupCommand")) {
    return {
      kind: "show-popup",
      summary: `Show popup ${command.PageName ?? "unnamed page"}`,
      targetPageName: command.PageName,
      passValues: summarizePassValues(command.PassValues),
      popupDisplayMode: command.PopupDisplayMode,
      drawerDirection: command.DrawerDirection,
      showDrawerHeader: command.ShowDrawerHeader,
    };
  }

  if (typeName.includes("SetCellPropertyCommand")) {
    const propertyAssignments = summarizePropertyAssignments(command.PropertyItemsList);
    return {
      kind: "set-cell-property",
      summary: `Set ${propertyAssignments.length} page field value${propertyAssignments.length === 1 ? "" : "s"}`,
      propertyAssignments,
    };
  }

  if (typeName.includes("ShowMessageBox")) {
    return {
      kind: "show-message-box",
      summary: `Show confirmation dialog ${command.Title ?? "message"}`,
      title: command.Title,
      message: command.Message,
      dialogResultName: command.DialogResult,
    };
  }

  if (typeName.includes("ConditionCommand")) {
    const conditions = summarizeConditionBranches(command.ConditionAndCommandPairList);
    return {
      kind: "condition",
      summary: `Evaluate ${conditions.length} conditional branch${conditions.length === 1 ? "" : "es"}`,
      conditions,
    };
  }

  if (typeName.includes("ClosePopupCommand")) {
    return {
      kind: "close-popup",
      summary: "Close active popup",
      reloadData: command.ReloadData,
    };
  }

  if (typeName.includes("SetCurrentRowCommand")) {
    return {
      kind: "set-current-row",
      summary: `Set current row for ${command.CurrentRowInfo?.ColumnBindingInfo?.TableName ?? "unknown table"}`,
      currentRowBinding: summarizeCurrentRowBinding(command.CurrentRowInfo),
    };
  }

  if (typeName.includes("UpdateListviewCommand")) {
    return {
      kind: "update-listview",
      summary: `Update list view ${command.ListviewName ?? "unnamed"}`,
      listViewName: command.ListviewName,
      updateType: command.UpdateType,
      propertyAssignments: summarizePropertyAssignments(command.UpdateValues),
    };
  }

  if (typeName.includes("LoopCommand")) {
    return {
      kind: "loop",
      summary: `Loop over ${command.LoopInfo?.LoopItemParamName ?? "items"}`,
      loop: summarizeLoop(command.LoopInfo, command.CommandList),
    };
  }

  if (typeName.includes("QueryCommand")) {
    return {
      kind: "query",
      summary: `Query table ${command.TargetTableName ?? "unknown table"}`,
      targetTableName: command.TargetTableName,
      requestParameters: summarizeSqlCondition(command.SqlCondition),
    };
  }

  if (typeName.includes("DeleteRecordCommand")) {
    return {
      kind: "delete-record",
      summary: "Delete current record",
    };
  }

  if (typeName.includes("ShowMessage") || typeName.includes("Toast") || typeName.includes("Notify")) {
    return {
      kind: "notice",
      summary: `Show notice ${command.Message ?? command.Title ?? shortType}`,
      notice: summarizeNotice(command),
    };
  }

  if (typeName.includes("SetRowColumnLayoutCommand")) {
    return {
      kind: "set-row-column-layout",
      summary: "Update row or column layout",
      layoutAssignments: summarizeLayoutAssignments(command.PropertyItemsList),
    };
  }

  if (typeName.includes("OperateCellTypeCommand")) {
    return {
      kind: "operate-cell-type",
      summary: `Invoke cell method ${command.MethodName ?? "unknown"}`,
      operation: summarizeOperation(command),
    };
  }

  if (typeName.includes("ShareCommand")) {
    return {
      kind: "share",
      summary: `Execute shared command container ${command.ShareCommandContainerRefer?.ShareCommandContainerID ?? "unknown"}`,
      shareContainerId: command.ShareCommandContainerRefer?.ShareCommandContainerID,
      passValues: summarizePassValues(
        (command.Params ?? []).map((param) => ({
          Source: param.Value,
          TargetCell: {
            SerializeProperty: param.ParamReferObject?.ParamID,
          },
        })),
      ),
    };
  }

  if (typeName.includes("ProcessStartCommand")) {
    return {
      kind: "process-start",
      summary: `Start process ${command.ReturnResultName ?? "process"}`,
      processDefinitionExpression: command.ProcessDefinitionId?.SerializeProperty,
      returnResultName: command.ReturnResultName,
    };
  }

  if (typeName.includes("StopCommand")) {
    return {
      kind: "stop",
      summary: "Stop current command chain",
    };
  }

  if (typeName.includes("StartLoadingCommand")) {
    return {
      kind: "start-loading",
      summary: `Start loading ${command.LoadingText ?? ""}`.trim(),
      loadingText: command.LoadingText,
    };
  }

  if (typeName.includes("EndLoadingCommand")) {
    return {
      kind: "end-loading",
      summary: "End loading",
    };
  }

  if (typeName.includes("JsonSerializeCommand")) {
    return {
      kind: "json-serialize",
      summary: `Serialize ${command.SourceObject?.SerializeProperty ?? "source"} to ${command.ToParameter ?? "parameter"}`,
      sourceExpression: command.SourceObject?.SerializeProperty,
      targetParameterName: command.ToParameter,
    };
  }

  if (typeName.includes("UploadCommand")) {
    const uploadMappings: PageCommandTransfer[] = [
      {
        targetName: command.uploadSuccessCommand?.ParamProperties?.fileKey,
        sourceExpression: "=__uploadedFile.value",
      },
      {
        targetName: command.uploadSuccessCommand?.ParamProperties?.fileName,
        sourceExpression: "=__uploadedFile.name",
      },
    ].filter((item) => item.targetName);

    return {
      kind: "upload",
      summary: `Upload file${command.allowedExtensions ? ` ${command.allowedExtensions}` : ""}`,
      requestParameters: uploadMappings,
      sourceExpression: command.allowedExtensions,
      targetParameterName: String(command.maxCount ?? 1),
      loop: {
        commands: summarizeCommands(command.uploadSuccessCommand?.Commands),
      },
    };
  }

  if (typeName.includes("ExportListViewToExcelCommand")) {
    return {
      kind: "export-listview",
      summary: `Export list view ${command.ListViewName ?? "unnamed"}`,
      listViewName: command.ListViewName,
      targetParameterName: command.NewOtherName,
    };
  }

  if (typeName.includes("UrlBuilderCommand")) {
    return {
      kind: "client-command",
      summary: `Build url for ${command.PageName ?? "unnamed page"}`,
      clientCommandName: "url-builder",
      targetPageName: command.PageName,
      requestParameters: summarizeNamedParameters(command.UrlParamaterPairs),
      targetParameterName: command.OutParamaterName,
    };
  }

  if (typeName.includes("ESCPrinter_Print")) {
    return {
      kind: "client-command",
      summary: "Execute ESC printer print",
      clientCommandName: "esc-printer-print",
      requestParameters: [
        {
          targetName: "macAddress",
          sourceExpression: command.macAddress?.SerializeProperty,
        },
        {
          targetName: "printerWidthMM",
          literalValue: command.printerWidthMM,
        },
        {
          targetName: "printerDpi",
          literalValue: command.printerDpi ?? null,
        },
        {
          targetName: "printerNbrCharactersPerLine",
          literalValue: command.printerNbrCharactersPerLine ?? null,
        },
        {
          targetName: "template",
          sourceExpression: command.template?.SerializeProperty,
        },
      ].filter((item) => item.targetName),
    };
  }

  if (typeName.includes("BLE_Register_Async")) {
    return {
      kind: "client-command",
      summary: "Register BLE listener asynchronously",
      clientCommandName: "ble-register-async",
      requestParameters: [
        {
          targetName: "macAddress",
          sourceExpression: command.MacAddress?.SerializeProperty,
        },
        {
          targetName: "serviceUUID",
          literalValue: command.ServiceUUID ?? null,
        },
        {
          targetName: "characteristicUUID",
          literalValue: command.CharacteristicUUID ?? null,
        },
      ].filter((item) => item.targetName),
    };
  }

  if (typeName.includes("BLE_Register")) {
    return {
      kind: "client-command",
      summary: "Register BLE listener",
      clientCommandName: "ble-register",
      requestParameters: [
        {
          targetName: "macAddress",
          sourceExpression: command.MacAddress?.SerializeProperty,
        },
        {
          targetName: "serviceUUID",
          literalValue: command.ServiceUUID ?? null,
        },
        {
          targetName: "characteristicUUID",
          literalValue: command.CharacteristicUUID ?? null,
        },
      ].filter((item) => item.targetName),
      resultMappings: command.TargetRawCell?.SerializeProperty
        ? [
            {
              sourcePropertyName: "value",
              targetExpression: command.TargetRawCell.SerializeProperty,
            },
          ]
        : [],
    };
  }

  if (typeName.includes("BLE_Unregister")) {
    return {
      kind: "client-command",
      summary: "Unregister BLE listener",
      clientCommandName: "ble-unregister",
      requestParameters: [
        {
          targetName: "macAddress",
          sourceExpression: command.MacAddress?.SerializeProperty,
        },
        {
          targetName: "serviceUUID",
          literalValue: command.ServiceUUID ?? null,
        },
        {
          targetName: "characteristicUUID",
          literalValue: command.CharacteristicUUID ?? null,
        },
      ].filter((item) => item.targetName),
    };
  }

  if (typeName.includes("NfcReader_Async")) {
    return {
      kind: "client-command",
      summary: "Read NFC tag asynchronously",
      clientCommandName: "nfc-reader-async",
      resultMappings: [
        {
          sourcePropertyName: "tag",
          targetName: command.SubCommandParam,
        },
        {
          sourcePropertyName: "isSuccess",
          targetName: command.SubCommandParamIsSuccess,
        },
        {
          sourcePropertyName: "error",
          targetName: command.SubCommandParamErrorInfo,
        },
      ].filter((item) => item.targetName),
      subCommands: summarizeCommands(command.CommandList),
    };
  }

  if (typeName.includes("NfcReader")) {
    return {
      kind: "client-command",
      summary: "Read NFC tag",
      clientCommandName: "nfc-reader",
      resultMappings: command.TagCell?.SerializeProperty
        ? [
            {
              sourcePropertyName: "tag",
              targetExpression: command.TagCell.SerializeProperty,
            },
          ]
        : [],
    };
  }

  if (typeName.includes("Broadcast_Mode_Scan")) {
    return {
      kind: "client-command",
      summary: "Scan in broadcast mode",
      clientCommandName: "broadcast-mode-scan",
      resultMappings: command.TargetCell?.SerializeProperty
        ? [
            {
              sourcePropertyName: "value",
              targetExpression: command.TargetCell.SerializeProperty,
            },
          ]
        : [],
    };
  }

  if (typeName.includes("Retrieve_LocalCache2")) {
    return {
      kind: "client-command",
      summary: "Retrieve local cache",
      clientCommandName: "retrieve-local-cache",
      requestParameters: [
        {
          targetName: "key",
          sourceExpression: command.KeyString?.SerializeProperty,
        },
        {
          targetName: "version",
          literalValue: command.VersionString ?? null,
        },
      ].filter((item) => item.targetName),
      targetParameterName: command.OutParamaterName,
    };
  }

  if (typeName.includes("ImportJsonDataToListviewCommand")) {
    return {
      kind: "client-command",
      summary: `Import json into ${command.Listview ?? "list view"}`,
      clientCommandName: "import-json-to-listview",
      listViewName: command.Listview,
      sourceExpression: command.SourceCell?.SerializeProperty,
      resultMappings: (command.ListviewColumnInfos ?? [])
        .map((item) => ({
          sourcePropertyName: item.PropertyName,
          targetName: item.ListViewColumnCell,
        }))
        .filter((item) => item.sourcePropertyName && item.targetName),
    };
  }

  if (typeName.includes("Set_Offline_Mode")) {
    return {
      kind: "client-command",
      summary: "Toggle offline mode",
      clientCommandName: "set-offline-mode",
      requestParameters: [
        {
          targetName: "isOfflineMode",
          literalValue: command.IsOfflineMode ?? true,
        },
      ],
    };
  }

  if (typeName.includes("Get_Location")) {
    return {
      kind: "client-command",
      summary: "Get current location",
      clientCommandName: "get-location",
      requestParameters: [
        {
          targetName: "coordinateSystem",
          literalValue: command.CS ?? null,
        },
      ],
      resultMappings: [
        {
          sourcePropertyName: "lat",
          targetExpression: command.LatCell?.SerializeProperty,
        },
        {
          sourcePropertyName: "lon",
          targetExpression: command.LonCell?.SerializeProperty,
        },
        {
          sourcePropertyName: "error",
          targetExpression: command.ErrCell?.SerializeProperty,
        },
      ].filter((item) => item.targetExpression),
    };
  }

  if (typeName.includes("ClientSideObjectOp")) {
    return {
      kind: "client-command",
      summary: `Build client object ${command.OutParamaterName ?? "object"}`,
      clientCommandName: "client-side-object-op",
      requestParameters: summarizeNamedParameters(command.OperationParamaterPairs),
      targetParameterName: command.OutParamaterName,
    };
  }

  if (typeName.includes("ClientSideArrayOp")) {
    return {
      kind: "client-command",
      summary: `Execute client array operation ${command.Operation ?? 0}`,
      clientCommandName: "client-side-array-op",
      requestParameters: [
        {
          targetName: "operation",
          literalValue: command.Operation ?? 0,
        },
        {
          targetName: "sourceArray",
          sourceExpression: command.InParamaterName?.SerializeProperty,
        },
        {
          targetName: "argument",
          sourceExpression: command.OperationParamaterAName?.SerializeProperty,
        },
      ].filter((item) => item.targetName && (item.literalValue !== undefined || item.sourceExpression)),
      targetParameterName: command.OutParamaterName,
    };
  }

  if (typeName.includes("Upsert_LocalCache")) {
    return {
      kind: "client-command",
      summary: "Persist local cache",
      clientCommandName: "upsert-local-cache",
      requestParameters: [
        {
          targetName: "key",
          sourceExpression: command.KeyString?.SerializeProperty,
        },
        {
          targetName: "value",
          sourceExpression: command.ValueString?.SerializeProperty,
        },
        {
          targetName: "version",
          literalValue: command.VersionString ?? null,
        },
      ].filter((item) => item.targetName),
    };
  }

  if (typeName.includes("Camera_Take_Photo")) {
    return {
      kind: "client-command",
      summary: "Take photo",
      clientCommandName: "camera-take-photo",
      requestParameters: [
        {
          targetName: "isSnapshot",
          literalValue: command.IsSnapshot ?? false,
        },
      ],
      resultMappings: command.TargetCell?.SerializeProperty
        ? [
            {
              sourcePropertyName: "uri",
              targetExpression: command.TargetCell.SerializeProperty,
            },
          ]
        : [],
    };
  }

  if (typeName.includes("File_Add_Watermark")) {
    return {
      kind: "client-command",
      summary: "Add watermark to file",
      clientCommandName: "file-add-watermark",
      requestParameters: [
        {
          targetName: "fileUri",
          sourceExpression: command.FileUri?.SerializeProperty,
        },
        {
          targetName: "watermarkText",
          sourceExpression: command.WMText?.SerializeProperty,
        },
      ].filter((item) => item.targetName),
      resultMappings: command.TargetCell?.SerializeProperty
        ? [
            {
              sourcePropertyName: "uri",
              targetExpression: command.TargetCell.SerializeProperty,
            },
          ]
        : [],
    };
  }

  if (typeName.includes("File_Load_Base64")) {
    return {
      kind: "client-command",
      summary: "Load file as base64",
      clientCommandName: "file-load-base64",
      requestParameters: [
        {
          targetName: "fileUri",
          sourceExpression: command.FileUri?.SerializeProperty,
        },
      ],
      targetParameterName: command.PName ?? command.OutParamaterName,
    };
  }

  return {
    kind: "client-command",
    summary: `Execute ${shortType}`,
    clientCommandName: shortType,
  };
}

function extractUiLibraryName(typeName?: string): string | null {
  if (!typeName) {
    return null;
  }

  const namespace = typeName.split(".")[0];
  if (!namespace || namespace === "Forguncy" || namespace === "ServerDesignerCommon") {
    return null;
  }

  return namespace;
}

export function summarizeCommands(commands?: RawCommand[]): PageCommand[] {
  return (commands ?? []).map(summarizeCommand);
}

export function extractControls(attachInfos: Record<string, RawAttachInfo> | undefined): {
  controls: PageControl[];
  namedBindings: PageDefinition["namedBindings"];
  listViews: PageDefinition["listViews"];
} {
  const controls: PageControl[] = [];
  const namedBindings: PageDefinition["namedBindings"] = [];
  const listViews: PageDefinition["listViews"] = [];

  for (const [cell, attachInfo] of Object.entries(attachInfos ?? {})) {
    if (attachInfo.BindingInfo?.TableName) {
      namedBindings.push({
        cell,
        name: attachInfo.NameUsedInJavaScript ?? cell,
        binding: {
          tableName: attachInfo.BindingInfo.TableName,
          columnName: attachInfo.BindingInfo.ColumnName,
        },
      });
    }

    if (attachInfo.ListViewInfo?.Name && attachInfo.ListViewInfo.TableName) {
      listViews.push({
        name: attachInfo.ListViewInfo.Name,
        tableName: attachInfo.ListViewInfo.TableName,
        rowIndex: attachInfo.ListViewInfo.RowIndex ?? 0,
        columnIndex: attachInfo.ListViewInfo.ColumnIndex ?? 0,
        rowCount: attachInfo.ListViewInfo.RowCount ?? 0,
        columnCount: attachInfo.ListViewInfo.ColumnCount ?? 0,
      });
    }

    if (!attachInfo.CellType) {
      continue;
    }

    const cellType = attachInfo.CellType;
    const bindings = dedupeBindings([
      ...bindingFromInfo(cellType.ValueColumnBindingInfo),
      ...bindingFromInfo(cellType.DisplayColumnBindingInfo),
      ...bindingsFromDataSource(cellType.DataSource),
    ]);

    controls.push({
      cell,
      name: attachInfo.NameUsedInJavaScript ?? cellType.Text ?? cell,
      type: cellType.$type?.split(".").pop()?.split(",")[0] ?? "UnknownControl",
      uiLibrary: extractUiLibraryName(cellType.$type) ?? undefined,
      text: cellType.Text,
      dataSource:
        typeof cellType.DataSource === "string" ? cellType.DataSource : cellType.DataSource?.TableName,
      bindings,
      commands: summarizeCommands(cellType.CommandList),
    });
  }

  controls.sort((a, b) => a.cell.localeCompare(b.cell, "zh-Hans-CN"));
  namedBindings.sort((a, b) => a.cell.localeCompare(b.cell, "zh-Hans-CN"));
  listViews.sort((a, b) => a.name.localeCompare(b.name, "zh-Hans-CN"));

  return { controls, namedBindings, listViews };
}

export function parseParameter(parameter: RawServerCommandParameter): ServerCommandParameter {
  return {
    name: parameter.Name ?? "unnamed",
    type: mapParameterType(parameter.Type),
    required: parameter.DataValidationInfo?.IgnoreBlank === false,
    remark: parameter.Remark,
    children: (parameter.ArrayParamItems?.$values ?? []).map(parseParameter),
  };
}
