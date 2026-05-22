# huozige-pseudo-code-builder

将活字格应用仓库拉取到本地，并生成后端、前端、样式和分析结果文件。

## 安装

```bash
npm install
```

## 用法

```bash
hzg-pseudo-code-builder <gitRepoUrl> --packageName <java.package> [--workDir /path/to/workdir]
```

```bash
hzg-pseudo-code-builder --help
```

```bash
hzg-pseudo-code-builder --version
```

参数说明：

- `gitRepoUrl`: 活字格应用仓库地址
- `--packageName`: 必填，生成后端 Java 代码时使用的基础包名，例如 `com.grapecity.wms`
- `--workDir`: 可选，工作目录；默认是当前目录

示例：

```bash
hzg-pseudo-code-builder https://gitee.com/example/project --packageName com.grapecity.wms --workDir /tmp/hzg-output
```

执行后，`workDir` 下会生成：

- `src/`: 克隆下来的活字格应用仓库
- `result/`: 生成结果目录
- `result/backend/`: 后端代码
- `result/frontend/`: 前端代码
- `result/styles/`: 样式文件
- `result/architecture/`: 页面流程和总览
- `result/summary.md`: 汇总说明

## 开发

```bash
npm run build
npm test
```

- `npm run build`: 编译 `src/` 到 `dist/`
- `npm test`: 编译源码和测试，再执行 `dist/test/test/*.test.js`
