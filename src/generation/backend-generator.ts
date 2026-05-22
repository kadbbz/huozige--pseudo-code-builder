import type {
  ProjectAnalysis,
  ServerCommandDefinition,
  ServerCommandParameter,
  TableDefinition,
} from "../core/types.js";
import { indent } from "../core/utils.js";
import {
  type NamingContext,
  buildAccessorName,
  buildApplicationClassName,
  buildCommandControllerClassName,
  buildCommandGroupSlug,
  buildCommandRequestClassName,
  buildCommandResponseClassName,
  buildCommandServiceClassName,
  buildJavaPackage,
  buildTableRecordClassName,
  buildTableRepositoryClassName,
  buildTableServiceClassName,
  collectPageTableHints,
  getCommandAlias,
  getCommandReturnAlias,
  getCommandParameterAlias,
  getTableAlias,
  getTableFieldAlias,
  lowerFirst,
  pageInvokesServerCommand,
} from "./naming.js";

function mapJavaParameterType(parameter: ServerCommandParameter): string {
  if (parameter.type === "array") {
    return "List<Map<String, Object>>";
  }
  if (parameter.type === "file") {
    return "String";
  }
  return "String";
}

function mapJavaResponseType(): string {
  return "Object";
}

function inferCommandCategory(commandName: string): string {
  if (commandName.includes("审核通过")) {
    return "approve";
  }
  if (commandName.includes("审核拒绝")) {
    return "reject";
  }
  if (commandName.includes("提交审核") || commandName.includes("提交审核申请")) {
    return "submit-approval";
  }
  if (commandName.includes("校验") || commandName.includes("检查")) {
    return "validate";
  }
  if (commandName.includes("释放")) {
    return "release";
  }
  if (commandName.includes("更新真实库存") || commandName.includes("更新预占库存")) {
    return "stock-adjustment";
  }
  if (commandName.includes("删除") || commandName.includes("取消")) {
    return "delete";
  }
  if (
    commandName.includes("修改") ||
    commandName.includes("维护") ||
    commandName.includes("更新") ||
    commandName.includes("关联")
  ) {
    return "update";
  }
  if (commandName.includes("新建") || commandName.includes("添加") || commandName.includes("开始盘点")) {
    return "create";
  }
  if (commandName.includes("根据") && commandName.includes("出入库")) {
    return "derive";
  }
  return "general";
}

function matchCommandTables(
  analysis: ProjectAnalysis,
  command: ServerCommandDefinition,
): TableDefinition[] {
  const pageHintTables = new Set<string>();
  analysis.pages.forEach((page) => {
    if (!pageInvokesServerCommand(page, command.name)) {
      return;
    }

    collectPageTableHints(page).forEach((tableName) => pageHintTables.add(tableName));
  });

  if (pageHintTables.size > 0) {
    return analysis.tables.filter((table) => pageHintTables.has(table.name));
  }

  return [];
}

function renderCommandRepositoryImports(
  basePackage: string,
  context: NamingContext,
  tables: TableDefinition[],
): string {
  return tables
    .map(
      (table) =>
        `import ${buildJavaPackage(basePackage, "repository")}.${buildTableRepositoryClassName(context, table)};`,
    )
    .join("\n");
}

function renderCommandRepositoryFields(context: NamingContext, tables: TableDefinition[]): string {
  return tables
    .map((table) => {
      const repositoryClass = buildTableRepositoryClassName(context, table);
      return `private final ${repositoryClass} ${lowerFirst(repositoryClass)};`;
    })
    .join("\n");
}

function renderCommandRepositoryConstructorArgs(
  context: NamingContext,
  tables: TableDefinition[],
): string {
  return tables
    .map((table) => {
      const repositoryClass = buildTableRepositoryClassName(context, table);
      return `${repositoryClass} ${lowerFirst(repositoryClass)}`;
    })
    .join(",\n        ");
}

function renderCommandRepositoryAssignments(context: NamingContext, tables: TableDefinition[]): string {
  return tables
    .map((table) => {
      const repositoryClass = buildTableRepositoryClassName(context, table);
      const fieldName = lowerFirst(repositoryClass);
      return `this.${fieldName} = ${fieldName};`;
    })
    .join("\n");
}

export function renderCommandService(
  basePackage: string,
  context: NamingContext,
  analysis: ProjectAnalysis,
  command: ServerCommandDefinition,
): string {
  const serviceClass = buildCommandServiceClassName(context, command);
  const requestClass = buildCommandRequestClassName(context, command);
  const responseClass = buildCommandResponseClassName(context, command);
  const category = inferCommandCategory(command.name);
  const matchedTables = matchCommandTables(analysis, command);
  const needsTransaction = [
    "create",
    "update",
    "delete",
    "stock-adjustment",
    "release",
    "submit-approval",
    "approve",
    "reject",
    "derive",
  ].includes(category);
  const returnAssignments =
    command.returnProperties.length > 0
      ? command.returnProperties
          .map((property) => {
            const alias = getCommandReturnAlias(context, command.name, property);
            return `response.set${buildAccessorName(alias)}(resolveReturnValue("${property}", payload, relatedRows));`;
          })
          .join("\n")
      : `response.setStatus("SUCCESS");
        response.setMessage("${command.name} processed successfully.");`;
  const repositoryImports = renderCommandRepositoryImports(basePackage, context, matchedTables);
  const repositoryFields = renderCommandRepositoryFields(context, matchedTables);
  const constructorArgs = renderCommandRepositoryConstructorArgs(context, matchedTables);
  const constructorAssignments = renderCommandRepositoryAssignments(context, matchedTables);
  const primaryRepositoryField =
    matchedTables.length > 0
      ? lowerFirst(buildTableRepositoryClassName(context, matchedTables[0]))
      : null;

  return `package ${buildJavaPackage(basePackage, "service")};

import ${buildJavaPackage(basePackage, "dto")}.${requestClass};
import ${buildJavaPackage(basePackage, "dto")}.${responseClass};
${repositoryImports}
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.stereotype.Service;
${needsTransaction ? "import org.springframework.transaction.annotation.Transactional;" : ""}

@Service
public class ${serviceClass} {

${repositoryFields ? `${indent(repositoryFields, "    ")}\n` : ""}

    public ${serviceClass}(${constructorArgs ? `\n        ${constructorArgs}\n    ` : ""}) {
${constructorAssignments ? `${indent(constructorAssignments, "        ")}\n` : ""}
    }

    ${needsTransaction ? "@Transactional" : ""}
    public ${responseClass} execute(${requestClass} request) {
        ${responseClass} response = new ${responseClass}();
        Map<String, Object> payload = normalizePayload(request.toMap());
        List<Map<String, Object>> relatedRows = loadRelatedRows(payload);

${indent(returnAssignments, "        ")}
        return response;
    }

    private Map<String, Object> normalizePayload(Map<String, Object> payload) {
        Map<String, Object> normalized = new LinkedHashMap<>();
        if (payload == null) {
            return normalized;
        }

        payload.forEach((key, value) -> {
            if (value instanceof String text) {
                normalized.put(key, text.trim());
                return;
            }
            normalized.put(key, value);
        });

        return normalized;
    }

    private List<Map<String, Object>> loadRelatedRows(Map<String, Object> payload) {
${primaryRepositoryField ? `        return ${primaryRepositoryField}.queryForPageLoad(payload);` : "        return Collections.emptyList();"}
    }

    private Object resolveReturnValue(
        String propertyName,
        Map<String, Object> payload,
        List<Map<String, Object>> relatedRows
    ) {
        Object directValue = payload.get(propertyName);
        if (directValue != null) {
            return directValue;
        }

        String normalizedProperty = propertyName.toLowerCase(Locale.ROOT);
        if (!relatedRows.isEmpty() && (
            normalizedProperty.contains("list")
            || normalizedProperty.contains("rows")
            || propertyName.contains("列表")
            || propertyName.contains("明细")
        )) {
            return relatedRows;
        }

        return payload;
    }
}
`;
}

export function renderCommandController(
  basePackage: string,
  context: NamingContext,
  groupPath: string,
  commands: ServerCommandDefinition[],
): string {
  const controllerClass = buildCommandControllerClassName(groupPath);
  const endpoint = `/api/commands/${buildCommandGroupSlug(groupPath)}`;
  const imports = [
    ...new Set(
      commands.flatMap((command) => {
        const requestClass = buildCommandRequestClassName(context, command);
        const responseClass = buildCommandResponseClassName(context, command);
        const serviceClass = buildCommandServiceClassName(context, command);
        return [
          `import ${buildJavaPackage(basePackage, "dto")}.${requestClass};`,
          `import ${buildJavaPackage(basePackage, "dto")}.${responseClass};`,
          `import ${buildJavaPackage(basePackage, "service")}.${serviceClass};`,
        ];
      }),
    ),
  ].join("\n");
  const fields = commands
    .map((command) => {
      const serviceClass = buildCommandServiceClassName(context, command);
      return `private final ${serviceClass} ${lowerFirst(serviceClass)};`;
    })
    .join("\n");
  const constructorArgs = commands
    .map((command) => {
      const serviceClass = buildCommandServiceClassName(context, command);
      return `${serviceClass} ${lowerFirst(serviceClass)}`;
    })
    .join(",\n        ");
  const constructorAssignments = commands
    .map((command) => {
      const serviceClass = buildCommandServiceClassName(context, command);
      const fieldName = lowerFirst(serviceClass);
      return `this.${fieldName} = ${fieldName};`;
    })
    .join("\n");
  const methods = commands
    .map((command) => {
      const serviceClass = buildCommandServiceClassName(context, command);
      const requestClass = buildCommandRequestClassName(context, command);
      const responseClass = buildCommandResponseClassName(context, command);
      const methodName = `execute${getCommandAlias(context, command.name)}`;
      const commandPath = context.commandEndpoints.get(command.name) ?? "generated-command";
      return `@PostMapping("/${commandPath}")\n    public ${responseClass} ${methodName}(@RequestBody ${requestClass} request) {\n        return ${lowerFirst(serviceClass)}.execute(request);\n    }`;
    })
    .join("\n\n    ");

  return `package ${buildJavaPackage(basePackage, "controller")};

${imports}
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("${endpoint}")
public class ${controllerClass} {

${indent(fields, "    ")}

    public ${controllerClass}(
        ${constructorArgs}
    ) {
${indent(constructorAssignments, "        ")}
    }

    ${methods}
}
`;
}

export function renderCommandRequestDto(
  basePackage: string,
  context: NamingContext,
  command: ServerCommandDefinition,
): string {
  const className = buildCommandRequestClassName(context, command);
  const fields =
    command.parameters.length > 0
      ? command.parameters.map((parameter) => ({
          originalName: parameter.name,
          alias: getCommandParameterAlias(context, command.name, parameter.name),
          type: mapJavaParameterType(parameter),
        }))
      : [{ originalName: "payload", alias: "payload", type: "Map<String, Object>" }];
  const fieldBlocks = fields.map((field) => `private ${field.type} ${field.alias};`).join("\n\n");
  const accessors = fields
    .map((field) => {
      const accessor = buildAccessorName(field.alias);
      return `public ${field.type} get${accessor}() {\n    return ${field.alias};\n}\n\npublic void set${accessor}(${field.type} ${field.alias}) {\n    this.${field.alias} = ${field.alias};\n}`;
    })
    .join("\n\n");
  const mapAssignments =
    command.parameters.length > 0
      ? fields.map((field) => `values.put("${field.originalName}", ${field.alias});`).join("\n")
      : 'if (this.payload != null) {\n      return this.payload;\n    }\n    return new LinkedHashMap<>();';

  return `package ${buildJavaPackage(basePackage, "dto")};

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public class ${className} {

${indent(fieldBlocks, "    ")}

${indent(accessors, "    ")}

    public Map<String, Object> toMap() {
${command.parameters.length > 0 ? "        Map<String, Object> values = new LinkedHashMap<>();\n" : ""}
${indent(mapAssignments, "        ")}
${command.parameters.length > 0 ? "        return values;" : ""}
    }
}
`;
}

export function renderCommandResponseDto(
  basePackage: string,
  context: NamingContext,
  command: ServerCommandDefinition,
): string {
  const className = buildCommandResponseClassName(context, command);
  const fields =
    command.returnProperties.length > 0
      ? command.returnProperties.map((property) => ({
          alias: getCommandReturnAlias(context, command.name, property),
          type: mapJavaResponseType(),
        }))
      : [
          { alias: "status", type: "String" },
          { alias: "message", type: "String" },
        ];
  const propertyBlocks = fields.map((field) => `private ${field.type} ${field.alias};`).join("\n\n");
  const accessorBlocks = fields
    .map((field) => {
      const accessor = buildAccessorName(field.alias);
      return `public ${field.type} get${accessor}() {\n    return ${field.alias};\n}\n\npublic void set${accessor}(${field.type} ${field.alias}) {\n    this.${field.alias} = ${field.alias};\n}`;
    })
    .join("\n\n");

  return `package ${buildJavaPackage(basePackage, "dto")};

public class ${className} {

${indent(propertyBlocks, "    ")}

${indent(accessorBlocks, "    ")}
}
`;
}

export function renderTableRepository(
  basePackage: string,
  context: NamingContext,
  table: TableDefinition,
): string {
  const repositoryClass = buildTableRepositoryClassName(context, table);
  const tableName = table.name.replace(/"/g, '""');
  const relationLines =
    table.relations.length > 0
      ? table.relations
          .map(
            (relation) =>
              `// ${relation.foreignTable}.${relation.foreignColumn} -> ${relation.primaryTable}.${relation.primaryColumn}`,
          )
          .join("\n")
      : "// no explicit cross-table relation metadata";

  return `package ${buildJavaPackage(basePackage, "repository")};

import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class ${repositoryClass} {

    private final NamedParameterJdbcTemplate jdbcTemplate;

    public ${repositoryClass}(NamedParameterJdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public List<Map<String, Object>> queryForPageLoad(Map<String, Object> filters) {
        Map<String, Object> parameters = filters == null ? Map.of() : filters;
        String sql = """
            SELECT *
            FROM "${tableName}"
        """;

        return jdbcTemplate.queryForList(sql, parameters);
    }

${indent(relationLines, "    ")}
}
`;
}

export function renderTableRecordDto(
  basePackage: string,
  context: NamingContext,
  table: TableDefinition,
): string {
  const className = buildTableRecordClassName(context, table);
  const fields = table.columns
    .map((column) => ({
      alias: getTableFieldAlias(context, table.name, column.name),
      type: column.columnType,
    }))
    .filter(Boolean);
  const fieldBlocks = fields.map((field) => `private ${field.type} ${field.alias};`).join("\n\n");
  const accessorBlocks = fields
    .map((field) => {
      const accessor = buildAccessorName(field.alias);
      return `public ${field.type} get${accessor}() {\n    return ${field.alias};\n}\n\npublic void set${accessor}(${field.type} ${field.alias}) {\n    this.${field.alias} = ${field.alias};\n}`;
    })
    .join("\n\n");

  return `package ${buildJavaPackage(basePackage, "dto")};

public class ${className} {

${indent(fieldBlocks, "    ")}

${indent(accessorBlocks, "    ")}
}
`;
}

export function renderTableService(
  basePackage: string,
  context: NamingContext,
  table: TableDefinition,
): string {
  const serviceClass = buildTableServiceClassName(context, table);
  const repositoryClass = buildTableRepositoryClassName(context, table);

  return `package ${buildJavaPackage(basePackage, "service")};

import ${buildJavaPackage(basePackage, "repository")}.${repositoryClass};
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;

@Service
public class ${serviceClass} {

    private final ${repositoryClass} repository;

    public ${serviceClass}(${repositoryClass} repository) {
        this.repository = repository;
    }

    public List<Map<String, Object>> loadPageData(Map<String, Object> filters) {
        return repository.queryForPageLoad(filters);
    }
}
`;
}

export function renderBuiltinDataController(
  basePackage: string,
  context: NamingContext,
  analysis: ProjectAnalysis,
): string {
  const serviceCases =
    analysis.tables.length > 0
      ? analysis.tables
          .map((table) => {
            const fieldName = `${lowerFirst(getTableAlias(context, table.name))}Service`;
            return `if ("${table.name}".equals(sourceName)) {\n            return ${fieldName}.loadPageData(filters);\n        }`;
          })
          .join("\n\n        ")
      : "return List.of();";
  const listCases =
    analysis.tables.length > 0
      ? analysis.tables
          .map((table) => {
            const fieldName = `${lowerFirst(getTableAlias(context, table.name))}Service`;
            return `if ("${table.name}".equals(tableName)) {\n            return ${fieldName}.loadPageData(Map.of());\n        }`;
          })
          .join("\n\n        ")
      : "return List.of();";
  const fields =
    analysis.tables.length > 0
      ? analysis.tables
          .map((table) => {
            const serviceClass = buildTableServiceClassName(context, table);
            const fieldName = `${lowerFirst(getTableAlias(context, table.name))}Service`;
            return `private final ${serviceClass} ${fieldName};`;
          })
          .join("\n")
      : "";
  const constructorArgs =
    analysis.tables.length > 0
      ? analysis.tables
          .map((table) => {
            const serviceClass = buildTableServiceClassName(context, table);
            const fieldName = `${lowerFirst(getTableAlias(context, table.name))}Service`;
            return `${serviceClass} ${fieldName}`;
          })
          .join(",\n        ")
      : "";
  const constructorAssigns =
    analysis.tables.length > 0
      ? analysis.tables
          .map((table) => {
            const fieldName = `${lowerFirst(getTableAlias(context, table.name))}Service`;
            return `this.${fieldName} = ${fieldName};`;
          })
          .join("\n")
      : "";

  return `package ${buildJavaPackage(basePackage, "controller")};

import ${buildJavaPackage(basePackage, "service")}.*;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/builtin-data")
public class BuiltinDataController {

${fields ? `${indent(fields, "    ")}\n` : ""}

    public BuiltinDataController(${constructorArgs ? `\n        ${constructorArgs}\n    ` : ""}) {
${constructorAssigns ? `${indent(constructorAssigns, "        ")}\n` : ""}
    }

    @GetMapping
    public Object getData(@RequestParam String sourceName, @RequestParam String targetName, @RequestParam String cell) {
        Map<String, Object> filters = Map.of(
            "sourceName", sourceName,
            "targetName", targetName,
            "cell", cell
        );

        ${serviceCases}

        return List.of();
    }

    @GetMapping("/list")
    public Object getList(@RequestParam String tableName) {
        ${listCases}

        return List.of();
    }

    @GetMapping("/binding")
    public Object getBinding(
        @RequestParam String sourceName,
        @RequestParam String targetName,
        @RequestParam String bindings
    ) {
        Map<String, Object> filters = Map.of(
            "sourceName", sourceName,
            "targetName", targetName,
            "bindings", bindings
        );

        ${serviceCases}

        return List.of();
    }
}
`;
}

export function renderBackendApplication(basePackage: string, analysis: ProjectAnalysis): string {
  const applicationClass = buildApplicationClassName(analysis.projectName);

  return `package ${buildJavaPackage(basePackage, "config")};

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class ${applicationClass} {

    public static void main(String[] args) {
        SpringApplication.run(${applicationClass}.class, args);
    }
}
`;
}

export function renderBackendReadme(analysis: ProjectAnalysis): string {
  return `# Backend Structure

- controller: HTTP entry points for built-in data and server commands
- service: command orchestration and page-level query services
- repository: JDBC access for built-in data queries
- dto: request/response and record objects
- config: Spring Boot application bootstrap

Project: ${analysis.projectName}
`;
}
