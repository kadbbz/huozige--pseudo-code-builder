import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { analyzeProject } from "../src/analysis/project-analyzer.js";
import { generateOutput } from "../src/generation/output-generator.js";

async function createFixture(rootDir: string): Promise<string> {
  const projectDir = path.join(rootDir, "fixture-project");
  await fs.mkdir(path.join(projectDir, "Pages"), { recursive: true });
  await fs.mkdir(path.join(projectDir, "Tables"), { recursive: true });
  await fs.mkdir(path.join(projectDir, "ServerCommands"), { recursive: true });
  await fs.mkdir(path.join(projectDir, "Plugin"), { recursive: true });

  await fs.writeFile(
    path.join(projectDir, "Pages", "首页.json"),
    JSON.stringify(
      {
        AttachInfos: {
          "1,1": {
            CellType: {
              $type: "ElementUI.TableCellType, ElementUI",
              DataSource: "数据表A",
              CommandList: [
                {
                  $type: "Forguncy.Model.RequestServerCommand, ServerDesignerCommon",
                  ServerCommandName: "加载首页",
                  Parameters: [
                    {
                      ParamName: "单号",
                      Value: {
                        SerializeProperty: "=首页!标题",
                      },
                    },
                  ],
                  ResultErrorCodeTo: {
                    SerializeProperty: "code",
                  },
                  ResultMessageTo: {
                    SerializeProperty: "=首页!message",
                  },
                  ReturnPropertiesTo: [
                    {
                      ResultPropertyName: "list",
                      ResultTo: {
                        SerializeProperty: "=首页!list",
                      },
                    },
                  ],
                },
                {
                  $type: "Forguncy.Model.NavigateCommand, ServerDesignerCommon",
                  PageName: "详情页",
                  PassValues: [
                    {
                      Source: "查看",
                      TargetCell: {
                        SerializeProperty: "=详情页!Button1",
                      },
                    },
                  ],
                },
              ],
            },
          },
          "1,2": {
            CellType: {
              $type: "Forguncy.ButtonCellType, ServerDesignerCommon",
              Text: "选择账号",
              CommandList: [
                {
                  $type: "Forguncy.Model.SetCellPropertyCommand, ServerDesignerCommon",
                  PropertyItemsList: [
                    {
                      TargetCells: {
                        SerializeProperty: "=首页!用户名",
                      },
                      Value: {
                        SerializeProperty: "=首页!C3",
                      },
                    },
                  ],
                },
                {
                  $type: "ElementUI.Commands.ShowMessageBox, ElementUI",
                  Title: "确认",
                  Message: "是否继续？",
                  DialogResult: "result",
                },
                {
                  $type: "Forguncy.Model.ConditionCommand, ServerDesignerCommon",
                  ConditionAndCommandPairList: [
                    {
                      Condition: {
                        $type: "Forguncy.Model.IfCondition, ServerDesignerCommon",
                        param: {
                          $type: "Forguncy.Model.IfConditionPageElementParam, ServerDesignerCommon",
                          cellLocations: [
                            {
                              SerializeProperty: "=首页!result",
                            },
                          ],
                        },
                        value: "confirm",
                      },
                      CommandList: [
                        {
                          $type: "Forguncy.Model.ShowPopupCommand, ServerDesignerCommon",
                          PageName: "详情页",
                          PassValues: [
                            {
                              Source: {
                                SerializeProperty: "=首页!用户名",
                              },
                              TargetCell: {
                                SerializeProperty: "=详情页!Input1",
                              },
                            },
                          ],
                          PopupDisplayMode: 3,
                          DrawerDirection: 1,
                          ShowDrawerHeader: true,
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          },
          "2,1": {
            NameUsedInJavaScript: "标题",
            BindingInfo: {
              TableName: "数据表A",
              ColumnName: "标题",
            },
          },
        },
        PageInfo: {
          MasterPageName: "主模板",
          PageLoadedCommandList: [
            {
              $type: "Forguncy.Model.RequestServerCommand, ServerDesignerCommon",
              ServerCommandName: "加载首页",
            },
            {
              $type: "Forguncy.Model.SetParameterCommand, ServerDesignerCommon",
              ParameterName: "首页参数",
              TableValue: {
                TableName: "数据表A",
                BindingInfos: [
                  {
                    BindingInfo: {
                      TableName: "数据表A",
                      ColumnName: "标题",
                    },
                  },
                ],
              },
            },
            {
              $type: "Forguncy.Model.ConditionCommand, ServerDesignerCommon",
              ConditionAndCommandPairList: [
                {
                  Condition: {
                    $type: "Forguncy.Model.IfCondition, ServerDesignerCommon",
                    param: {
                      $type: "Forguncy.Model.IfConditionCurrentUserInfoParam, ServerDesignerCommon",
                      currentUserProperty: {
                        UserProperty: "角色",
                      },
                    },
                    value: "管理员",
                    compareType: 10,
                  },
                  CommandList: [
                    {
                      $type: "Forguncy.Model.NavigateCommand, ServerDesignerCommon",
                      PageName: "详情页",
                    },
                  ],
                },
              ],
            },
          ],
          PermissionData: {
            permissionBindings: [
              {
                roleNames: ["FGC_LoginUser"],
              },
            ],
          },
        },
      },
      null,
      2,
    ),
    "utf8",
  );

  await fs.writeFile(
    path.join(projectDir, "Pages", "详情页.json"),
    JSON.stringify(
      {
        AttachInfos: {},
        PageInfo: {
          MasterPageName: "主模板",
          PageLoadedCommandList: [],
        },
      },
      null,
      2,
    ),
    "utf8",
  );

  await fs.writeFile(
    path.join(projectDir, "Pages", "123页面.json"),
    JSON.stringify(
      {
        AttachInfos: {},
        PageInfo: {
          MasterPageName: "主模板",
          PageLoadedCommandList: [],
        },
      },
      null,
      2,
    ),
    "utf8",
  );

  await fs.writeFile(
    path.join(projectDir, "Tables", "数据表A.json"),
    JSON.stringify(
      {
        Name: "数据表A",
        Columns: [
          {
            Name: "ID",
            ColumnType: "System.Int64",
            DatabaseColumnType: "System.Int64",
          },
          {
            Name: "标题",
            ColumnType: "System.String",
            DatabaseColumnType: "System.String",
          },
        ],
        PrimaryKey: ["ID"],
        Relations: [],
      },
      null,
      2,
    ),
    "utf8",
  );

  await fs.writeFile(
    path.join(projectDir, "ServerCommands", "加载首页.json"),
    JSON.stringify(
      {
        Name: "加载首页",
        Description: "初始化首页",
        Triggers: {
          $values: [
            {
              $type: "Forguncy.SaveLoad.PostRequestTriggerSaveData, ServerDesignerCommon",
              Parameters: {
                $values: [
                  {
                    Name: "单号",
                    Type: 0,
                  },
                ],
              },
            },
          ],
        },
        ReturnProperties: {
          $values: [
            {
              Name: "list",
            },
          ],
        },
      },
      null,
      2,
    ),
    "utf8",
  );

  await fs.writeFile(
    path.join(projectDir, "CustomLibraries.json"),
    JSON.stringify(
      {
        UserJSFileList: ["custom-a.js"],
        UserCSSFileList: ["theme-a.css"],
      },
      null,
      2,
    ),
    "utf8",
  );

  await fs.writeFile(path.join(projectDir, "Plugin", "ElementUI.zip"), "", "utf8");

  return projectDir;
}

test("generateOutput creates architecture and code skeleton files", async () => {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "hzg-builder-test-"));
  const projectDir = await createFixture(tempRoot);
  const outputDir = path.join(tempRoot, "result");

  const analysis = await analyzeProject(projectDir, "fixture-project");
  await generateOutput(analysis, outputDir, "com.grapecity.wms");

  const summary = await fs.readFile(path.join(outputDir, "summary.md"), "utf8");
  const systemOverview = await fs.readFile(
    path.join(outputDir, "architecture", "system-overview.md"),
    "utf8",
  );
  const architectureDir = path.join(outputDir, "architecture");
  const architectureFiles = await fs.readdir(architectureDir);
  const pageFlowContents = await Promise.all(
    architectureFiles
      .filter((fileName) => fileName.endsWith("-flow.md"))
      .map((fileName) => fs.readFile(path.join(architectureDir, fileName), "utf8")),
  );
  const pageFlow = pageFlowContents.find((content) => content.includes("# 首页 页面流程")) ?? "";
  const appShell = await fs.readFile(path.join(outputDir, "frontend", "app-shell.vue"), "utf8");
  const viewFile = await fs.readFile(
    path.join(outputDir, "frontend", "views", "首页View.vue"),
    "utf8",
  );
  const storeFile = await fs.readFile(
    path.join(outputDir, "frontend", "stores", "use首页Store.ts"),
    "utf8",
  );
  const actionFile = await fs.readFile(
    path.join(outputDir, "frontend", "actions", "use首页Actions.ts"),
    "utf8",
  );
  const apiFile = await fs.readFile(
    path.join(outputDir, "frontend", "services", "api.ts"),
    "utf8",
  );
  const numericViewFile = await fs.readFile(
    path.join(outputDir, "frontend", "views", "123页面View.vue"),
    "utf8",
  );
  const typesFile = await fs.readFile(
    path.join(outputDir, "frontend", "types", "app.types.ts"),
    "utf8",
  );
  const commandController = await fs.readFile(
    path.join(outputDir, "backend", "controller", "DefaultController.java"),
    "utf8",
  );
  const commandService = await fs.readFile(
    path.join(outputDir, "backend", "service", "加载首页Service.java"),
    "utf8",
  );
  const commandRequest = await fs.readFile(
    path.join(outputDir, "backend", "dto", "加载首页Request.java"),
    "utf8",
  );
  const commandResponse = await fs.readFile(
    path.join(outputDir, "backend", "dto", "加载首页Response.java"),
    "utf8",
  );
  const tableRepository = await fs.readFile(
    path.join(outputDir, "backend", "repository", "数据表ARepository.java"),
    "utf8",
  );

  assert.match(summary, /fixture-project 系统分析结果/);
  assert.match(summary, /服务端命令、前端页面视图、数据表相关类名优先使用原始名称/);
  assert.match(systemOverview, /插件目录: ElementUI/);
  assert.match(pageFlow, /加载首页/);
  assert.match(appShell, /fixture-project/);
  assert.match(viewFile, /name: "首页View"/);
  assert.match(viewFile, /use首页Store/);
  assert.match(viewFile, /use首页Actions/);
  assert.doesNotMatch(viewFile, /pageState/);
  assert.match(storeFile, /api\.get/);
  assert.match(storeFile, /PageStoreContext/);
  assert.match(actionFile, /async function onPageLoad/);
  assert.match(actionFile, /PageStoreContext/);
  assert.match(actionFile, /executeServerCommand\(/);
  assert.match(actionFile, /"单号"/);
  assert.match(actionFile, /"code"/);
  assert.match(actionFile, /loadParameterValue\("首页参数", "数据表A"/);
  assert.match(actionFile, /navigateToPage\("详情页", "\/page-\d+"/);
  assert.match(actionFile, /setCellValue\("=首页!用户名"/);
  assert.match(actionFile, /confirmDialog\("确认", "是否继续？", "result"\)/);
  assert.match(actionFile, /openPopup\("详情页"/);
  assert.match(actionFile, /evaluateCondition\(/);
  assert.doesNotMatch(actionFile, /return;\s+await store\.loadBinding/);
  assert.match(numericViewFile, /import Page123页面Panel from "\.\.\/components\/123页面Panel\.vue";/);
  assert.match(numericViewFile, /import \{ usePage123页面Store \} from "\.\.\/stores\/use123页面Store";/);
  assert.match(apiFile, /export const api/);
  assert.match(typesFile, /export interface PopupState/);
  assert.match(typesFile, /export interface PageStoreContext/);
  assert.match(commandController, /class DefaultController/);
  assert.match(commandController, /package com\.grapecity\.wms\.controller/);
  assert.match(commandController, /@RequestMapping\("\/api\/commands\/default"\)/);
  assert.match(commandController, /@PostMapping\("\/加载首页"\)/);
  assert.match(commandService, /class 加载首页Service/);
  assert.match(commandService, /normalizePayload/);
  assert.match(commandRequest, /private String 单号;/);
  assert.match(commandRequest, /values\.put\("单号", 单号\);/);
  assert.match(commandResponse, /private Object list;/);
  assert.match(tableRepository, /class 数据表ARepository/);
});
