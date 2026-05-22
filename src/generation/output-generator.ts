import path from "node:path";
import { writeTextFile } from "../core/fs-utils.js";
import type { PageDefinition, ProjectAnalysis, ServerCommandDefinition, TableDefinition } from "../core/types.js";
import { indent } from "../core/utils.js";
import {
  renderBackendApplication,
  renderBackendReadme,
  renderBuiltinDataController,
  renderCommandController,
  renderCommandRequestDto,
  renderCommandResponseDto,
  renderCommandService,
  renderTableRecordDto,
  renderTableRepository,
  renderTableService,
} from "./backend-generator.js";
import {
  buildApplicationClassName,
  buildCommandControllerClassName,
  buildCommandRequestClassName,
  buildCommandResponseClassName,
  buildPageActionsFunctionName,
  buildCommandServiceClassName,
  buildNamingContext,
  buildPageActionsFileName,
  buildPageCssToken,
  buildPageFlowFileName,
  buildPagePanelClassName,
  buildPagePanelFileName,
  buildPageStoreFileName,
  buildPageStoreFunctionName,
  buildPageStyleFileName,
  buildPageViewFileName,
  buildTableRecordClassName,
  buildTableRepositoryClassName,
  buildTableServiceClassName,
  getControlHandler,
  getPageAlias,
  getPageViewName,
  toKebabFromAlias,
  type NamingContext,
} from "./naming.js";
import { renderPageActions } from "./page-actions-module.js";
import { renderBindingList, renderList } from "./render-utils.js";

function renderViewComponent(context: NamingContext, page: PageDefinition): string {
  const panelClass = buildPagePanelClassName(context, page);
  const storeFn = buildPageStoreFunctionName(context, page);
  const actionsFn = buildPageActionsFunctionName(context, page);
  const actionsImport = buildPageActionsFileName(context, page).replace(".ts", "");
  const storeImport = buildPageStoreFileName(context, page).replace(".ts", "");
  const pageViewName = getPageViewName(context, page.name);
  const viewDisplayName = `${pageViewName}View`;
  const permissions = page.permissions.map((permission) => `"${permission}"`).join(", ");

  return `<script setup>
import { onMounted } from "vue";
import { ${storeFn} } from "../stores/${storeImport}";
import { ${actionsFn} } from "../actions/${actionsImport}";
import ${panelClass} from "../components/${buildPagePanelFileName(context, page)}";

defineOptions({
  name: "${viewDisplayName}",
});

const pageMeta = {
  masterPageName: ${page.masterPageName ? `"${page.masterPageName}"` : "null"},
  permissions: [${permissions}],
};

const store = ${storeFn}();
const actions = ${actionsFn}(store);

onMounted(async () => {
  await actions.onPageLoad();
});
</script>

<template>
  <section class="page-shell ${buildPageCssToken(context, page)}">
    <header class="page-header">
      <div>
        <h1>${page.name}</h1>
        <p v-if="pageMeta.masterPageName">母版页：{{ pageMeta.masterPageName }}</p>
      </div>
      <div v-if="pageMeta.permissions.length" class="page-tags">
        <span v-for="permission in pageMeta.permissions" :key="permission" class="page-tag">
          {{ permission }}
        </span>
      </div>
    </header>

    <${panelClass}
      :controls="store.controls"
      :form="store.form"
      :list-views="store.listViews"
      :active-popup="store.activePopup"
    />
  </section>
</template>
`;
}

function renderPagePanelComponent(context: NamingContext, page: PageDefinition): string {
  const panelDisplayName = `${getPageViewName(context, page.name)}Panel`;
  const pageAlias = buildPageCssToken(context, page);

  return `<script setup>
defineOptions({
  name: "${panelDisplayName}",
});

defineProps({
  controls: {
    type: Array,
    default: () => [],
  },
  form: {
    type: Object,
    default: () => ({}),
  },
  listViews: {
    type: Object,
    default: () => ({}),
  },
  activePopup: {
    type: Object,
    default: () => null,
  },
});

function formatValue(value) {
  if (Array.isArray(value)) {
    return value.length > 0 ? \`\${value.length} 条记录\` : "暂无数据";
  }

  if (value && typeof value === "object") {
    return JSON.stringify(value);
  }

  return value ?? "";
}

function formatListSize(value) {
  const rows = Array.isArray(value?.data) ? value.data : Array.isArray(value) ? value : [];
  return rows.length > 0 ? \`\${rows.length} 条记录\` : "暂无数据";
}
</script>

<template>
  <div class="page-content">
    <main class="page-grid page-grid-${pageAlias}">
      <section
        v-for="control in controls"
        :key="control.cell"
        class="control-block"
      >
        <header>
          <strong>{{ control.name }}</strong>
          <span>{{ control.type }}</span>
        </header>
        <p>{{ formatValue(form[control.fieldKey]) }}</p>
      </section>
    </main>

    <section v-if="Object.keys(listViews).length" class="list-view-section">
      <article
        v-for="(rows, name) in listViews"
        :key="name"
        class="list-view-card"
      >
        <strong>{{ name }}</strong>
        <p>{{ formatListSize(rows) }}</p>
      </article>
    </section>

    <section v-if="activePopup" class="popup-preview">
      <strong>弹窗页面：{{ activePopup.pageName }}</strong>
      <p>传参：{{ formatValue(activePopup.passValues) }}</p>
    </section>
  </div>
</template>
`;
}

function renderPageStore(context: NamingContext, page: PageDefinition): string {
  const storeFn = buildPageStoreFunctionName(context, page);
  const controlList = page.controls
    .map(
      (control) => `{
      cell: "${control.cell}",
      name: "${control.name}",
      type: "${control.type}",
      fieldKey: "${control.name}",
    }`,
    )
    .join(",\n");

  return `import { reactive } from "vue";
import type { ControlMeta, PageStoreContext } from "../types/app.types";
import { api } from "../services/api";

export function ${storeFn}(): PageStoreContext {
  const state = reactive<PageStoreContext>({
    form: {},
    runtimeParams: {},
    listViews: {},
    activePopup: null,
    controls: [
${indent(controlList || "", "      ")}
    ] as ControlMeta[],
    async loadBinding(sourceName: string, targetName: string, cell: string) {
      const result = await api.get<unknown>("/api/builtin-data", {
        params: { sourceName, targetName, cell },
      });
      state.form[targetName] = result.data ?? result;
    },
  });

  state.runtimeParams.listViewSources = {
${indent(
    page.listViews.map((listView) => `"${listView.name}": "${listView.tableName}"`).join(",\n"),
    "    ",
  )}
  };

  return state;
}
`;
}

function renderApiModule(): string {
  return `import type { ApiRequestConfig, ApiResponse } from "../types/app.types";

function buildUrl(url: string, params?: Record<string, unknown>): string {
  if (!params || Object.keys(params).length === 0) {
    return url;
  }

  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null) {
      return;
    }
    searchParams.append(key, String(value));
  });

  const query = searchParams.toString();
  return query ? \`\${url}?\${query}\` : url;
}

async function request<T>(method: string, url: string, options: ApiRequestConfig = {}): Promise<ApiResponse<T>> {
  const response = await fetch(buildUrl(url, options.params), {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers ?? {}),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  const contentType = response.headers.get("content-type") ?? "";
  const data = contentType.includes("application/json")
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    throw new Error(\`\${method} \${url} failed with status \${response.status}\`);
  }

  return {
    method,
    url,
    params: options.params,
    body: options.body,
    data: data as T,
  };
}

export const api = {
  async get<T = unknown>(url: string, config: ApiRequestConfig = {}): Promise<ApiResponse<T>> {
    return await request<T>("GET", url, config);
  },

  async post<T = unknown>(url: string, payload: unknown, config: ApiRequestConfig = {}): Promise<ApiResponse<T>> {
    return await request<T>("POST", url, {
      ...config,
      body: payload,
    });
  },
};
`;
}

function renderBuiltinDataServiceModule(): string {
  return `import type { ApiResponse } from "../types/app.types";
import { api } from "./api";

export function useBuiltinDataService() {
  async function fetch(sourceName: string, targetName: string, cell: string): Promise<ApiResponse<unknown>> {
    return await api.get<unknown>("/api/builtin-data", { params: { sourceName, targetName, cell } });
  }

  async function fetchList(tableName: string): Promise<ApiResponse<unknown[]>> {
    return await api.get<unknown[]>("/api/builtin-data/list", { params: { tableName } });
  }

  async function fetchBinding(
    sourceName: string,
    targetName: string,
    bindings: Array<{ tableName: string; columnName?: string }>
  ): Promise<ApiResponse<unknown>> {
    return await api.get<unknown>("/api/builtin-data/binding", {
      params: {
        sourceName,
        targetName,
        bindings: JSON.stringify(bindings),
      },
    });
  }

  return {
    fetch,
    fetchList,
    fetchBinding,
  };
}
`;
}

function renderFrontendTypesModule(): string {
  return `export interface ApiRequestConfig {
  params?: Record<string, unknown>;
  body?: unknown;
  headers?: Record<string, string>;
}

export interface ApiResponse<T = unknown> {
  method: string;
  url: string;
  params?: Record<string, unknown>;
  body?: unknown;
  data: T;
}

export interface ControlMeta {
  cell: string;
  name: string;
  type: string;
  fieldKey: string;
}

export interface PopupState {
  pageName: string;
  passValues: Record<string, unknown>;
  popupDisplayMode?: number;
  drawerDirection?: number;
  showDrawerHeader?: boolean;
}

export interface PageStoreState {
  form: Record<string, unknown>;
  runtimeParams: Record<string, unknown>;
  listViews: Record<string, unknown>;
  activePopup: PopupState | null;
  controls: ControlMeta[];
}

export interface PageStoreContext extends PageStoreState {
  loadBinding(sourceName: string, targetName: string, cell: string): Promise<void>;
}
`;
}

function renderCommandServiceModule(): string {
  return `import type { ApiResponse } from "../types/app.types";
import { api } from "./api";

export function useCommandService() {
  async function execute(endpoint: string, payload: Record<string, unknown>): Promise<ApiResponse<unknown>> {
    return await api.post<unknown>(endpoint, payload);
  }

  return {
    execute,
  };
}
`;
}

function renderFrontendRouter(context: NamingContext, analysis: ProjectAnalysis): string {
  const routeLines = analysis.pages
    .map(
      (page) =>
        `{ path: "/${toKebabFromAlias(getPageAlias(context, page.name))}", name: "${page.name}", component: () => import("../views/${buildPageViewFileName(context, page)}") }`,
    )
    .join(",\n");

  return `export const routes = [
${indent(routeLines, "  ")}
];
`;
}

function renderFrontendAppShell(analysis: ProjectAnalysis): string {
  return `<script setup>
import { routes } from "./router/routes";

defineOptions({
  name: "AppShell",
});

const navigation = routes;
</script>

<template>
  <div class="app-shell">
    <aside class="app-nav">
      <h1>${analysis.projectName}</h1>
      <p>业务页面导航</p>
      <ul>
        <li v-for="route in navigation" :key="route.path">{{ route.name }}</li>
      </ul>
    </aside>
  </div>
</template>
`;
}

function renderFrontendReadme(analysis: ProjectAnalysis): string {
  return `# Frontend Structure

- views: page entry components
- actions: page interaction orchestration
- components: view-level composed blocks
- services: API access modules
- stores: page state containers
- types: shared frontend contracts
- router: route definitions generated from Forguncy pages

Project: ${analysis.projectName}
`;
}

function renderPageStyle(context: NamingContext, page: PageDefinition): string {
  const pageAlias = buildPageCssToken(context, page);

  return `/* Page styles for ${page.name} */
.${pageAlias} {
  display: grid;
  gap: 24px;
  padding: 24px;
  background: var(--app-bg);
  color: var(--text-main);
}

.${pageAlias} .page-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  border-bottom: 2px solid var(--header-border);
  padding-bottom: 12px;
}

.${pageAlias} .page-tags {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.${pageAlias} .page-tag {
  background: rgba(201, 180, 138, 0.16);
  border: 1px solid var(--header-border);
  border-radius: 999px;
  padding: 4px 10px;
  font-size: 12px;
}

.${pageAlias} .page-content {
  display: grid;
  gap: 20px;
}

.page-grid-${pageAlias} {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 16px;
}

.page-grid-${pageAlias} .control-block {
  border: 1px solid var(--panel-border);
  background: var(--panel-bg);
  padding: 14px;
  border-radius: 10px;
}

.page-grid-${pageAlias} .control-block header {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}

.page-grid-${pageAlias} .control-block p {
  margin: 0;
  color: #5d5341;
  word-break: break-word;
}

.${pageAlias} .list-view-section {
  display: grid;
  gap: 12px;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
}

.${pageAlias} .list-view-card {
  border: 1px solid var(--panel-border);
  background: rgba(255, 255, 255, 0.78);
  padding: 14px;
  border-radius: 10px;
}
`;
}

function renderDesignTokens(): string {
  return `:root {
  --app-bg: linear-gradient(180deg, #f7f4ea 0%, #f2efe5 100%);
  --panel-bg: rgba(255, 252, 245, 0.92);
  --panel-border: #d8ceb8;
  --header-border: #c9b48a;
  --text-main: #2b2f33;
}
`;
}

function renderDatabaseNote(analysis: ProjectAnalysis): string {
  return analysis.databases
    .map((database) => {
      const tableLines = database.tables.map((tableName) => `- ${tableName}`).join("\n");
      return `### ${database.fileName}

Tables:
${tableLines || "- none"}
`;
    })
    .join("\n");
}

function renderPageFlow(page: PageDefinition): string {
  const lines = [
    `# ${page.name} 页面流程`,
    "",
    `- 母版页: ${page.masterPageName ?? "none"}`,
    `- 权限: ${renderList(page.permissions, "public")}`,
    `- 页面加载阶段: ${page.pageLoadedCommands.map((command) => command.summary).join(" | ") || "none"}`,
    "",
    "## 绑定模型",
    ...(
      page.namedBindings.length > 0
        ? page.namedBindings.map(
            (binding) =>
              `- ${binding.cell} ${binding.name} <- ${binding.binding.tableName}.${binding.binding.columnName ?? "value"}`,
          )
        : ["- none"]
    ),
    "",
    "## 交互控件",
    ...(
      page.controls.length > 0
        ? page.controls.map(
            (control) =>
              `- ${control.cell} ${control.type} | 数据源: ${control.dataSource ?? "none"} | 绑定: ${renderBindingList(control.bindings)} | 动作: ${control.commands.map((command) => command.summary).join(" | ") || "none"}`,
          )
        : ["- none"]
    ),
  ];

  return `${lines.join("\n")}\n`;
}

function renderSystemOverview(analysis: ProjectAnalysis): string {
  return `# ${analysis.projectName} 系统总览

## 技术方向

- 前端: Vue 单文件组件
- 后端: Spring Boot Controller / Service / Repository / DTO
- 数据库: SQLite
- 检测到的 UI 库: ${renderList(analysis.uiLibraries)}
- 插件目录: ${renderList(analysis.pluginNames)}
- 自定义 JS: ${renderList(analysis.customLibraries.jsFiles)}
- 自定义 CSS: ${renderList(analysis.customLibraries.cssFiles)}

## 领域规模

- 页面: ${analysis.pages.length}
- 数据表: ${analysis.tables.length}
- 服务端命令: ${analysis.serverCommands.length}
- SQLite 文件: ${analysis.databases.length}

## 后端职责

${analysis.tables
  .map(
    (table) =>
      `- ${table.name}: 通过 BuiltinDataService 与 Repository 组合暴露页面加载查询，主键 ${renderList(table.primaryKey)}`,
  )
  .join("\n")}

## 前端职责

${analysis.pages
  .map(
    (page) =>
      `- ${page.name}: 页面加载时先执行 ${page.pageLoadedCommands.length} 个初始化动作，再按控件绑定读取内置数据服务`,
  )
  .join("\n")}
`;
}

function renderSummary(analysis: ProjectAnalysis): string {
  return `# ${analysis.projectName} 系统分析结果

## 总览

- 页面数量: ${analysis.pages.length}
- 数据表数量: ${analysis.tables.length}
- 服务端命令数量: ${analysis.serverCommands.length}
- SQLite 文件数量: ${analysis.databases.length}
- UI 库: ${renderList(analysis.uiLibraries)}
- 插件: ${renderList(analysis.pluginNames)}

## 架构约定

- 前台按 views/actions/components/services/stores 的结构组织。
- 前台共享类型集中放在 types 目录。
- 数据绑定统一改写为页面加载时调用内置数据服务并回填状态。
- 后台按 controller/service/repository/dto/config 的结构组织。
- 服务端命令、前端页面视图、数据表相关类名优先使用原始名称。
- 数据库优先使用项目中真实 SQLite schema，内置库为 SQLite。

## 数据库

${renderDatabaseNote(analysis)}

## 页面说明

${analysis.pages
  .map(
    (page) => `### ${page.name}

- 母版页: ${page.masterPageName ?? "none"}
- 权限: ${page.permissions.join(", ") || "public"}
- 页面加载命令: ${page.pageLoadedCommands.map((command) => command.summary).join(" | ") || "none"}
- 控件数量: ${page.controls.length}
- 直接绑定数量: ${page.namedBindings.length}
- 列表视图数量: ${page.listViews.length}
`,
  )
  .join("\n")}
`;
}

export async function generateOutput(
  analysis: ProjectAnalysis,
  outputDir: string,
  basePackage: string,
): Promise<void> {
  const context = buildNamingContext(analysis);
  const architectureDir = path.join(outputDir, "architecture");
  const backendDir = path.join(outputDir, "backend");
  const backendControllerDir = path.join(backendDir, "controller");
  const backendServiceDir = path.join(backendDir, "service");
  const backendRepositoryDir = path.join(backendDir, "repository");
  const backendDtoDir = path.join(backendDir, "dto");
  const backendConfigDir = path.join(backendDir, "config");
  const frontendDir = path.join(outputDir, "frontend");
  const frontendViewsDir = path.join(frontendDir, "views");
  const frontendActionsDir = path.join(frontendDir, "actions");
  const frontendComponentsDir = path.join(frontendDir, "components");
  const frontendServicesDir = path.join(frontendDir, "services");
  const frontendStoresDir = path.join(frontendDir, "stores");
  const frontendRouterDir = path.join(frontendDir, "router");
  const frontendTypesDir = path.join(frontendDir, "types");
  const stylesDir = path.join(outputDir, "styles");

  await writeTextFile(path.join(outputDir, "summary.md"), renderSummary(analysis));
  await writeTextFile(path.join(architectureDir, "system-overview.md"), renderSystemOverview(analysis));
  await writeTextFile(
    path.join(backendConfigDir, `${buildApplicationClassName(analysis.projectName)}.java`),
    renderBackendApplication(basePackage, analysis),
  );
  await writeTextFile(
    path.join(backendControllerDir, "BuiltinDataController.java"),
    renderBuiltinDataController(basePackage, context, analysis),
  );
  await writeTextFile(path.join(backendDir, "README.md"), renderBackendReadme(analysis));
  await writeTextFile(path.join(frontendDir, "app-shell.vue"), renderFrontendAppShell(analysis));
  await writeTextFile(path.join(frontendRouterDir, "routes.ts"), renderFrontendRouter(context, analysis));
  await writeTextFile(path.join(frontendTypesDir, "app.types.ts"), renderFrontendTypesModule());
  await writeTextFile(path.join(frontendServicesDir, "api.ts"), renderApiModule());
  await writeTextFile(
    path.join(frontendServicesDir, "builtin-data.service.ts"),
    renderBuiltinDataServiceModule(),
  );
  await writeTextFile(path.join(frontendServicesDir, "command.service.ts"), renderCommandServiceModule());
  await writeTextFile(path.join(frontendDir, "README.md"), renderFrontendReadme(analysis));
  await writeTextFile(path.join(stylesDir, "design-tokens.css"), renderDesignTokens());

  const commandGroups = new Map<string, ServerCommandDefinition[]>();
  for (const command of analysis.serverCommands) {
    const current = commandGroups.get(command.groupPath) ?? [];
    current.push(command);
    commandGroups.set(command.groupPath, current);
  }

  for (const commands of commandGroups.values()) {
    const groupPath = commands[0]?.groupPath ?? "";
    const controllerClass = buildCommandControllerClassName(groupPath);
    await writeTextFile(
      path.join(backendControllerDir, `${controllerClass}.java`),
      renderCommandController(basePackage, context, groupPath, commands),
    );
  }

  for (const command of analysis.serverCommands) {
    const serviceClass = buildCommandServiceClassName(context, command);
    const requestClass = buildCommandRequestClassName(context, command);
    const responseClass = buildCommandResponseClassName(context, command);
    await writeTextFile(
      path.join(backendServiceDir, `${serviceClass}.java`),
      renderCommandService(basePackage, context, analysis, command),
    );
    await writeTextFile(
      path.join(backendDtoDir, `${requestClass}.java`),
      renderCommandRequestDto(basePackage, context, command),
    );
    await writeTextFile(
      path.join(backendDtoDir, `${responseClass}.java`),
      renderCommandResponseDto(basePackage, context, command),
    );
  }

  for (const table of analysis.tables) {
    const repositoryClass = buildTableRepositoryClassName(context, table);
    const serviceClass = buildTableServiceClassName(context, table);
    const recordClass = buildTableRecordClassName(context, table);

    await writeTextFile(
      path.join(backendRepositoryDir, `${repositoryClass}.java`),
      renderTableRepository(basePackage, context, table),
    );
    await writeTextFile(
      path.join(backendServiceDir, `${serviceClass}.java`),
      renderTableService(basePackage, context, table),
    );
    await writeTextFile(
      path.join(backendDtoDir, `${recordClass}.java`),
      renderTableRecordDto(basePackage, context, table),
    );
  }

  for (const page of analysis.pages) {
    await writeTextFile(path.join(architectureDir, buildPageFlowFileName(context, page)), renderPageFlow(page));
    await writeTextFile(
      path.join(frontendViewsDir, buildPageViewFileName(context, page)),
      renderViewComponent(context, page),
    );
    await writeTextFile(
      path.join(frontendActionsDir, buildPageActionsFileName(context, page)),
      renderPageActions(context, page),
    );
    await writeTextFile(
      path.join(frontendComponentsDir, buildPagePanelFileName(context, page)),
      renderPagePanelComponent(context, page),
    );
    await writeTextFile(
      path.join(frontendStoresDir, buildPageStoreFileName(context, page)),
      renderPageStore(context, page),
    );
    await writeTextFile(path.join(stylesDir, buildPageStyleFileName(context, page)), renderPageStyle(context, page));
  }
}
