---
name: tokenjuice
description: "TokenJuice 文本压缩工具 — 借鉴 OpenHuman TokenJuice 规则，将长文本/代码/日志压缩为 LLM 友好的精简格式，降低 40-70% token 消耗。支持 HTML→Markdown、去重、折叠空白、URL 缩短、注释剥离、工具输出优化等。"
version: "1.0.0"
agent_created: true
allowed-tools:
  - Bash
  - Read
  - Write
  - Glob
---

# TokenJuice — 文本压缩 Skill

将长文本在发送给 LLM 之前压缩，剥离噪音保留信号，降低 token 消耗。

## 使用场景

- 代码审查前压缩 diff
- 日志分析前压缩输出
- 文档/网页内容压缩
- API 响应压缩
- 任何需要发送长文本给 LLM 的场景

## 使用方法

### 快速压缩（单文件/文本）

```bash
python3 ~/.workbuddy/skills/tokenjuice/tokenjuice.py compress <文件路径>
```

### 压缩并保存

```bash
python3 ~/.workbuddy/skills/tokenjuice/tokenjuice.py compress <输入路径> -o <输出路径>
```

### 管道模式（配合其他命令）

```bash
cat somefile.log | python3 ~/.workbuddy/skills/tokenjuice/tokenjuice.py compress -
```

### 指定压缩级别

```bash
# light: 轻度（保留注释和空白）— 适合代码审查
python3 ~/.workbuddy/skills/tokenjuice/tokenjuice.py compress file.py --level light

# normal: 标准（默认）— 适合大多数场景
python3 ~/.workbuddy/skills/tokenjuice/tokenjuice.py compress file.py --level normal

# aggressive: 激进（剥离一切非核心）— 适合日志/数据
python3 ~/.workbuddy/skills/tokenjuice/tokenjuice.py compress file.log --level aggressive
```

### 查看压缩统计

```bash
python3 ~/.workbuddy/skills/tokenjuice/tokenjuice.py compress file.txt --stats
```

## 压缩规则（按执行顺序）

### 1. HTML→Markdown 转换
- 剥离 `<script>`, `<style>`, `<svg>` 标签及内容
- `<h1>`-`<h6>` → `#` 标题
- `<p>`, `<div>` → 段落分隔
- `<a href="url">text</a>` → `text (url)` 或仅 `text`（URL 过长时）
- `<img>` → `[img: alt]`
- `<ul>/<ol>/<li>` → 列表
- `<table>` → 简化表格
- `<code>/<pre>` → 保留内容
- 剥离所有其他标签，保留文本

### 2. URL 缩短
- 超过 80 字符的 URL 保留域名 + 路径末段
- 查询参数（`?key=value&...`）全部剥离
- 示例: `https://example.com/very/long/path?foo=bar&baz=qux` → `https://example.com/.../path`

### 3. 行去重（Dedup）
- 连续重复行合并为 `×N` 标记
- 示例: 5 行相同的 `at com.foo.Bar.method(Bar.java:42)` → `at com.foo.Bar.method(Bar.java:42) (×5)`

### 4. 空白折叠
- 连续空行（≥2）合并为 1 个空行
- 行尾空白清除
- 缩进超过 4 级的折叠到 4 级

### 5. 注释剥离（代码专用）
- `light`: 保留所有注释
- `normal`: 保留文档注释（`/** */`, `///`, `# ...` 开头的有意义注释），剥离行内注释
- `aggressive`: 剥离所有注释

### 6. 工具输出优化（正则匹配）

| 输出来源 | 优化规则 |
|----------|----------|
| `git diff` | 保留变更行，剥离未变更的上下文行（默认 3 行上下文） |
| `git log` | 保留 hash + 日期 + 标题，剥离 body |
| `npm/pnpm` | 剥离 `npm WARN`, `npm ERR!` 重复堆栈，保留关键错误 |
| `cargo` | 剥离 `Compiling` 行，保留 error/warning |
| `docker build` | 剥离 `--->` 层信息，保留 `ERROR` 和 `Successfully` |
| `pytest/jest` | 保留失败用例和断言，剥离通过用例 |
| `tsc/eslint` | 保留 error 行，剥离 warning（light 级别保留全部） |

### 7. 噪音行丢弃
- 匹配以下模式的行被丢弃：
  - 纯装饰线（`===`, `---`, `***` 连续 10+ 字符）
  - 版本声明行（`Version X.Y.Z`）
  - 版权声明（`Copyright (c) ...`）
  - `node_modules/` 路径行
  - `.git/` 路径行

### 8. 截断
- 超过 max_lines（默认 500）的输出截断并添加 `[... truncated N lines]` 标记
- 单行超过 500 字符的截断到 500 字符

### 9. 多字节字符保护
- 中文、日文、韩文字符完整保留
- Emoji 完整保留
- 不会在多字节字符中间截断

## 作为 Python 库调用

```python
from tokenjuice import compress, compress_file

# 压缩文本
result = compress("your long text here", level="normal")

# 压缩文件
result = compress_file("path/to/file.txt", level="aggressive")

# 获取统计
result = compress("text", stats=True)
print(result.stats)  # {'original': 1000, 'compressed': 450, 'ratio': 0.55}
```

## 规则自定义

用户可创建自定义规则文件覆盖内置规则：

```
~/.workbuddy/skills/tokenjuice/rules/custom.json
```

规则格式：

```json
{
  "name": "my-rule",
  "match": {
    "tool": "git",
    "pattern": "git diff"
  },
  "reduce": {
    "strategy": "truncate",
    "max_lines": 200
  }
}
```

支持的 reduce strategy:
- `truncate`: 截断到指定行数
- `dedup_lines`: 去重连续重复行
- `fold_whitespace`: 折叠空白
- `drop_regex`: 丢弃匹配正则的行
- `strip_comments`: 剥离注释
- `html_to_md`: HTML 转 Markdown
- `shorten_urls`: 缩短 URL
