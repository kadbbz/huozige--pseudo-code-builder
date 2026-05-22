export interface CliOptions {
  gitUrl: string;
  packageName: string;
  workDir: string;
  showHelp?: boolean;
  showVersion?: boolean;
}

export interface TableColumn {
  name: string;
  columnType: string;
  databaseColumnType?: string;
  required?: boolean;
  unique?: boolean;
  autoIncrement?: boolean;
  formula?: string;
}

export interface TableRelation {
  primaryTable: string;
  primaryColumn: string;
  foreignTable: string;
  foreignColumn: string;
}

export interface TableDefinition {
  name: string;
  columns: TableColumn[];
  primaryKey: string[];
  relations: TableRelation[];
  schemaSql?: string;
  sampleRows?: string[];
}

export interface ServerCommandParameter {
  name: string;
  type: string;
  required: boolean;
  remark?: string;
  children: ServerCommandParameter[];
}

export interface ServerCommandDefinition {
  name: string;
  groupPath: string;
  description?: string;
  triggers: string[];
  parameters: ServerCommandParameter[];
  returnProperties: string[];
}

export interface BindingRef {
  tableName: string;
  columnName?: string;
}

export interface PageCommandTransfer {
  sourceExpression?: string;
  literalValue?: string | number | boolean | null;
  targetExpression?: string;
  targetName?: string;
  sourcePropertyName?: string;
}

export interface PageCommandCondition {
  sourceKind: "page-cell" | "current-user" | "unknown";
  sourceExpression?: string;
  currentUserProperty?: string;
  expectedValue?: string | number | boolean | null;
  compareType?: number;
}

export interface PageCommandConditionBranch {
  condition?: PageCommandCondition;
  commands: PageCommand[];
}

export interface PageCommandPropertyAssignment {
  targetExpression: string;
  valueExpression?: string;
  literalValue?: string | number | boolean | null;
}

export interface PageCommandCurrentRowBinding {
  tableName: string;
  columnName?: string;
  valueExpression?: string;
  literalValue?: string | number | boolean | null;
}

export interface PageCommandLoopDefinition {
  sourceExpression?: string;
  itemParamName?: string;
  commands: PageCommand[];
}

export interface PageCommandNotice {
  message?: string;
  title?: string;
  noticeType?: string;
  duration?: number;
}

export interface PageCommandLayoutAssignment {
  targetExpression: string;
  literalValue?: string | number | boolean | null;
}

export interface PageCommandOperation {
  targetExpression?: string;
  methodName?: string;
  returnTargets?: Record<string, string>;
}

export interface PageCommand {
  kind: string;
  summary: string;
  clientCommandName?: string;
  serverCommandName?: string;
  parameterName?: string;
  bindings?: BindingRef[];
  targetPageName?: string;
  passValues?: PageCommandTransfer[];
  conditions?: PageCommandConditionBranch[];
  propertyAssignments?: PageCommandPropertyAssignment[];
  condition?: PageCommandCondition;
  dialogResultName?: string;
  title?: string;
  message?: string;
  popupDisplayMode?: number;
  drawerDirection?: number;
  showDrawerHeader?: boolean;
  reloadData?: boolean;
  currentRowBinding?: PageCommandCurrentRowBinding;
  listViewName?: string;
  updateType?: number;
  loop?: PageCommandLoopDefinition;
  targetTableName?: string;
  notice?: PageCommandNotice;
  layoutAssignments?: PageCommandLayoutAssignment[];
  operation?: PageCommandOperation;
  shareContainerId?: string;
  processDefinitionExpression?: string;
  returnResultName?: string;
  requestParameters?: PageCommandTransfer[];
  resultMappings?: PageCommandTransfer[];
  errorCodeTarget?: string;
  errorMessageTarget?: string;
  loadingText?: string;
  sourceExpression?: string;
  targetParameterName?: string;
  subCommands?: PageCommand[];
}

export interface PageControl {
  cell: string;
  name: string;
  type: string;
  uiLibrary?: string;
  text?: string;
  dataSource?: string;
  bindings: BindingRef[];
  commands: PageCommand[];
}

export interface PageDefinition {
  name: string;
  masterPageName?: string;
  permissions: string[];
  pageLoadedCommands: PageCommand[];
  controls: PageControl[];
  namedBindings: Array<{
    name: string;
    cell: string;
    binding: BindingRef;
  }>;
  listViews: Array<{
    name: string;
    tableName: string;
    rowIndex: number;
    columnIndex: number;
    rowCount: number;
    columnCount: number;
  }>;
}

export interface DatabaseArtifact {
  fileName: string;
  tables: string[];
  schemas: Record<string, string>;
}

export interface ProjectAnalysis {
  projectName: string;
  sourceDir: string;
  tables: TableDefinition[];
  serverCommands: ServerCommandDefinition[];
  pages: PageDefinition[];
  databases: DatabaseArtifact[];
  uiLibraries: string[];
  customLibraries: {
    jsFiles: string[];
    cssFiles: string[];
  };
  pluginNames: string[];
}
