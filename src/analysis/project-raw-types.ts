export interface RawTableColumn {
  Name?: string;
  ColumnType?: string;
  DatabaseColumnType?: string;
  Required?: boolean;
  Unique?: boolean;
  AutoIncrement?: boolean;
  Formula?: string;
}

export interface RawTableRelation {
  PrimaryTable?: string;
  PrimaryColumn?: string;
  ForeignTable?: string;
  ForeignColumn?: string;
}

export interface RawTableFile {
  Name?: string;
  Columns?: RawTableColumn[];
  PrimaryKey?: string[];
  Relations?: RawTableRelation[];
}

export interface RawBindingInfo {
  TableName?: string;
  ColumnName?: string;
}

export interface RawBindingWrapper {
  BindingInfo?: RawBindingInfo;
  ColumnName?: string;
}

export interface RawTableValue {
  TableName?: string;
  BindingInfos?: RawBindingWrapper[];
  SqlCondition?: unknown;
  TableValueType?: number;
  OnlyGetValue?: boolean;
}

export interface RawSqlCondition {
  ColumnBindingInfo?: RawBindingInfo;
  Value?: string | number | boolean | null | RawFormulaRef;
}

export interface RawBindingDataSourceModel {
  TableName?: string;
  BindingInfos?: RawBindingWrapper[];
}

export interface RawRequestCommandParameter {
  ParamName?: string;
  Value?: string | number | boolean | null | RawFormulaRef;
}

export interface RawFormulaRef {
  SerializeProperty?: string;
}

export interface RawPassValue {
  Source?: string | number | boolean | null | RawFormulaRef;
  TargetCell?: RawFormulaRef;
}

export interface RawPropertyItem {
  TargetCells?: RawFormulaRef;
  Location?: RawFormulaRef;
  Value?: string | number | boolean | null | RawFormulaRef;
}

export interface RawCondition {
  $type?: string;
  param?: {
    $type?: string;
    cellLocations?: RawFormulaRef[];
    currentUserProperty?: {
      UserProperty?: string;
    };
  };
  value?: string | number | boolean | null;
  compareType?: number;
}

export interface RawConditionBranch {
  Condition?: RawCondition;
  CommandList?: RawCommand[];
}

export interface RawCellType {
  $type?: string;
  Text?: string;
  DataSource?: string | RawBindingDataSourceModel;
  CommandList?: RawCommand[];
  ValueColumnBindingInfo?: RawBindingInfo;
  DisplayColumnBindingInfo?: RawBindingInfo;
}

export interface RawAttachInfo {
  NameUsedInJavaScript?: string;
  BindingInfo?: RawBindingInfo;
  CellType?: RawCellType;
  ListViewInfo?: {
    Name?: string;
    TableName?: string;
    RowIndex?: number;
    ColumnIndex?: number;
    RowCount?: number;
    ColumnCount?: number;
  };
}

export interface RawCommand {
  $type?: string;
  ServerCommandName?: string;
  ParameterName?: string;
  ParameterValue?: string | number | boolean | null | RawFormulaRef;
  Parameters?: RawRequestCommandParameter[];
  TableValue?: RawTableValue;
  SqlCondition?: RawSqlCondition;
  PageName?: string;
  PassValues?: RawPassValue[];
  ConditionAndCommandPairList?: RawConditionBranch[];
  PropertyItemsList?: RawPropertyItem[];
  Title?: string;
  Message?: string;
  MessageFormula?: string | RawFormulaRef;
  DialogResult?: string;
  PopupDisplayMode?: number;
  DrawerDirection?: number;
  ShowDrawerHeader?: boolean;
  ReloadData?: boolean;
  ResultErrorCodeTo?: RawFormulaRef;
  ResultMessageTo?: RawFormulaRef;
  ReturnPropertiesTo?: Array<{
    ResultPropertyName?: string;
    ResultTo?: RawFormulaRef;
  }>;
  CurrentRowInfo?: {
    ColumnBindingInfo?: RawBindingInfo;
    Value?: string | number | boolean | null | RawFormulaRef;
  };
  ListviewName?: string;
  UpdateType?: number;
  UpdateValues?: RawPropertyItem[];
  LoopInfo?: {
    LoopCount?: RawFormulaRef;
    LoopItemParamName?: string;
  };
  CommandList?: RawCommand[];
  TargetTableName?: string;
  Type?: string;
  Duration?: number;
  ShareCommandContainerRefer?: {
    ShareCommandContainerID?: string;
  };
  Params?: Array<{
    ParamReferObject?: {
      ParamID?: string;
    };
    Value?: string | number | boolean | null | RawFormulaRef;
  }>;
  TargetPageElement?: RawFormulaRef;
  MethodName?: string;
  RetrunParamNames?: Record<string, { SerializeProperty?: string }>;
  ProcessDefinitionId?: RawFormulaRef;
  ReturnResultName?: string;
  LoadingText?: string;
  SourceObject?: RawFormulaRef;
  ToParameter?: string;
  UrlParamaterPairs?: Array<{
    Name?: string;
    Value?: string | number | boolean | null | RawFormulaRef;
  }>;
  OutParamaterName?: string;
  Operation?: number;
  InParamaterName?: RawFormulaRef;
  OperationParamaterAName?: RawFormulaRef;
  OperationParamaterPairs?: Array<{
    Name?: string;
    Value?: string | number | boolean | null | RawFormulaRef;
  }>;
  allowedExtensions?: string;
  maxCount?: number;
  uploadSuccessCommand?: {
    Commands?: RawCommand[];
    ParamProperties?: {
      fileKey?: string;
      fileName?: string;
    };
  };
  ListViewName?: string;
  NewOtherName?: string;
  macAddress?: RawFormulaRef;
  MacAddress?: RawFormulaRef;
  printerWidthMM?: string;
  printerDpi?: number;
  printerNbrCharactersPerLine?: number;
  template?: RawFormulaRef;
  ServiceUUID?: string;
  CharacteristicUUID?: string;
  TargetRawCell?: RawFormulaRef;
  TargetCell?: RawFormulaRef;
  TagCell?: RawFormulaRef;
  SubCommandParam?: string;
  SubCommandParamIsSuccess?: string;
  SubCommandParamErrorInfo?: string;
  CS?: string;
  LatCell?: RawFormulaRef;
  LonCell?: RawFormulaRef;
  ErrCell?: RawFormulaRef;
  KeyString?: RawFormulaRef;
  ValueString?: RawFormulaRef;
  VersionString?: string;
  Listview?: string;
  ListviewColumnInfos?: Array<{
    ListViewColumnCell?: string;
    PropertyName?: string;
  }>;
  SourceCell?: RawFormulaRef;
  IsOfflineMode?: boolean;
  IsSnapshot?: boolean;
  FileUri?: RawFormulaRef;
  WMText?: RawFormulaRef;
  PName?: string;
}

export interface RawPageFile {
  AttachInfos?: Record<string, RawAttachInfo>;
  PageInfo?: {
    MasterPageName?: string;
    PageLoadedCommandList?: RawCommand[];
    PermissionData?: {
      permissionBindings?: Array<{
        roleNames?: string[];
      }>;
    };
  };
}

export interface RawServerCommandParameter {
  Name?: string;
  Remark?: string;
  Type?: number;
  DataValidationInfo?: {
    IgnoreBlank?: boolean;
  };
  ArrayParamItems?: {
    $values?: RawServerCommandParameter[];
  };
}

export interface RawServerCommandFile {
  Name?: string;
  Description?: string;
  Triggers?: {
    $values?: Array<{
      $type?: string;
      Parameters?: {
        $values?: RawServerCommandParameter[];
      };
    }>;
  };
  ReturnProperties?: {
    $values?: Array<{
      Name?: string;
    }>;
  };
}

export interface RawCustomLibrariesFile {
  UserJSFileList?: string[];
  UserCSSFileList?: string[];
}
