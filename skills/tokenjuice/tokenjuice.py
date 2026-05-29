#!/usr/bin/env python3
"""
TokenJuice — 文本压缩工具
借鉴 OpenHuman TokenJuice 规则，将长文本压缩为 LLM 友好的精简格式。
"""

import re
import sys
import argparse
from dataclasses import dataclass, field
from typing import Optional
from html.parser import HTMLParser


# ============================================================
# 配置
# ============================================================

MAX_LINE_LENGTH = 500
MAX_LINES_DEFAULT = 500
URL_SHORTEN_THRESHOLD = 80
CONTEXT_LINES_GIT = 3
DEDUP_THRESHOLD = 2


@dataclass
class CompressStats:
    original_chars: int = 0
    compressed_chars: int = 0
    original_lines: int = 0
    compressed_lines: int = 0
    rules_applied: list = field(default_factory=list)

    @property
    def ratio(self) -> float:
        if self.original_chars == 0:
            return 1.0
        return self.compressed_chars / self.original_chars

    @property
    def saved_chars(self) -> int:
        return self.original_chars - self.compressed_chars

    @property
    def saved_pct(self) -> float:
        return (1 - self.ratio) * 100


@dataclass
class CompressResult:
    text: str
    stats: CompressStats


# ============================================================
# HTML → Markdown 转换
# ============================================================

class HTMLToMarkdown(HTMLParser):
    def __init__(self):
        super().__init__()
        self.result = []
        self.current_tag = None
        self.tag_stack = []
        self.skip = False
        self.skip_tags = {"script", "style", "svg", "noscript", "iframe"}
        self.list_depth = 0

    def handle_starttag(self, tag, attrs):
        tag = tag.lower()
        self.tag_stack.append(tag)
        self.current_tag = tag
        attrs_dict = dict(attrs)

        if tag in self.skip_tags:
            self.skip = True
            return

        if self.skip:
            return

        if tag in ("h1", "h2", "h3", "h4", "h5", "h6"):
            level = int(tag[1])
            self.result.append("\n" + "#" * level + " ")
        elif tag == "p":
            self.result.append("\n\n")
        elif tag == "br":
            self.result.append("\n")
        elif tag == "a":
            self._link_href = attrs_dict.get("href", "")
            self._link_text = ""
        elif tag == "img":
            alt = attrs_dict.get("alt", "image")
            self.result.append(f"[img: {alt}]")
        elif tag in ("ul", "ol"):
            self.list_depth += 1
            self.result.append("\n")
        elif tag == "li":
            indent = "  " * (self.list_depth - 1)
            if self.tag_stack[-2:] == ["ol", "li"]:
                self.result.append(f"\n{indent}1. ")
            else:
                self.result.append(f"\n{indent}- ")
        elif tag == "blockquote":
            self.result.append("\n> ")
        elif tag in ("strong", "b"):
            self.result.append("**")
        elif tag in ("em", "i"):
            self.result.append("*")
        elif tag == "code":
            self.result.append("`")
        elif tag == "pre":
            self.result.append("\n```\n")
        elif tag == "table":
            self.result.append("\n")
        elif tag == "tr":
            self.result.append("| ")
        elif tag in ("td", "th"):
            pass
        elif tag == "hr":
            self.result.append("\n---\n")

    def handle_endtag(self, tag):
        tag = tag.lower()
        if tag in self.skip_tags:
            self.skip = False
            if self.tag_stack and self.tag_stack[-1] == tag:
                self.tag_stack.pop()
            return

        if self.tag_stack and self.tag_stack[-1] == tag:
            self.tag_stack.pop()

        if self.skip:
            return

        if tag in ("h1", "h2", "h3", "h4", "h5", "h6"):
            self.result.append("\n")
        elif tag == "a":
            href = getattr(self, "_link_href", "")
            text = getattr(self, "_link_text", "").strip()
            if href and len(href) > URL_SHORTEN_THRESHOLD:
                href = shorten_url(href)
            if text and href:
                self.result.append(f" ({href})")
            elif href:
                self.result.append(href)
        elif tag == "code":
            self.result.append("`")
        elif tag == "pre":
            self.result.append("\n```\n")
        elif tag in ("ul", "ol"):
            self.list_depth = max(0, self.list_depth - 1)
            self.result.append("\n")
        elif tag in ("td", "th"):
            self.result.append(" | ")
        elif tag == "tr":
            self.result.append("\n")
        elif tag in ("strong", "b"):
            self.result.append("**")
        elif tag in ("em", "i"):
            self.result.append("*")

    def handle_data(self, data):
        if self.skip:
            return
        if self.current_tag == "a" and hasattr(self, "_link_text"):
            self._link_text += data
        self.result.append(data)

    def get_markdown(self) -> str:
        text = "".join(self.result)
        text = re.sub(r"\n{3,}", "\n\n", text)
        return text.strip()


def html_to_markdown(html: str) -> str:
    parser = HTMLToMarkdown()
    try:
        parser.feed(html)
        return parser.get_markdown()
    except Exception:
        return html


# ============================================================
# URL 缩短
# ============================================================

def shorten_url(url: str) -> str:
    if len(url) <= URL_SHORTEN_THRESHOLD:
        return url
    # 剥离 fragment (#...)
    url = re.sub(r"#.*$", "", url)
    # 剥离查询参数 (?key=value&...)
    url = re.sub(r"\?.*$", "", url)
    if len(url) <= URL_SHORTEN_THRESHOLD:
        return url
    m = re.match(r"(https?://[^/]+)(/.*)?", url)
    if not m:
        return url[:URL_SHORTEN_THRESHOLD] + "..."
    domain = m.group(1)
    path = m.group(2) or ""
    if not path:
        return domain
    parts = [p for p in path.split("/") if p]
    if len(parts) <= 1:
        return domain + path
    return f"{domain}/.../{parts[-1]}"


def shorten_urls(text: str) -> str:
    def replacer(m):
        return shorten_url(m.group(0))

    return re.sub(r"https?://\S+", replacer, text)


# ============================================================
# 行去重
# ============================================================

def dedup_lines(text: str) -> str:
    lines = text.split("\n")
    result = []
    i = 0
    while i < len(lines):
        count = 1
        while i + count < len(lines) and lines[i + count] == lines[i]:
            count += 1
        if count >= DEDUP_THRESHOLD:
            result.append(f"{lines[i]} (×{count})")
        else:
            for j in range(count):
                result.append(lines[i + j])
        i += count
    return "\n".join(result)


# ============================================================
# 空白折叠
# ============================================================

def fold_whitespace(text: str) -> str:
    lines = text.split("\n")
    result = []
    blank_count = 0
    for line in lines:
        stripped = line.rstrip()
        if not stripped:
            blank_count += 1
            if blank_count <= 1:
                result.append("")
        else:
            blank_count = 0
            result.append(stripped)
    return "\n".join(result)


# ============================================================
# 注释剥离
# ============================================================

COMMENT_PATTERNS = [
    # C-style single line: // ...
    re.compile(r"^\s*//(?!\s*(?:eslint|tslint|noinspection|todo|fixme|hack|xxx|@)\b).*", re.I),
    # Python/Ruby single line: # ... (not shebang, not encoding)
    re.compile(r"^\s*#\s*(?!(?:!|.*(?:coding|encoding|type:|noqa|pragma|region|endregion))\b).*"),
    # HTML comments
    re.compile(r"<!--.*?-->", re.DOTALL),
]

DOC_COMMENT_PATTERNS = [
    # Javadoc / docstrings: /** ... */
    re.compile(r"/\*\*.*?\*/", re.DOTALL),
    # Triple-quote docstrings
    re.compile(r'"""[\s\S]*?"""', re.DOTALL),
    re.compile(r"'''[\s\S]*?'''", re.DOTALL),
    # C# /// doc comments
    re.compile(r"^\s*///.*", re.MULTILINE),
]

BLOCK_COMMENT_PATTERN = re.compile(r"/\*.*?\*/", re.DOTALL)


def strip_comments(text: str, level: str = "normal") -> str:
    if level == "light":
        return text

    if level == "normal":
        # Preserve doc comments, strip inline/block comments
        doc_comments = {}
        placeholder_idx = 0

        def save_doc(m):
            nonlocal placeholder_idx
            key = f"__DOC_COMMENT_{placeholder_idx}__"
            doc_comments[key] = m.group(0)
            placeholder_idx += 1
            return key

        for pat in DOC_COMMENT_PATTERNS:
            text = pat.sub(save_doc, text)

        for pat in COMMENT_PATTERNS:
            text = pat.sub("", text)

        text = BLOCK_COMMENT_PATTERN.sub("", text)

        for key, val in doc_comments.items():
            text = text.replace(key, val)

    elif level == "aggressive":
        for pat in DOC_COMMENT_PATTERNS + COMMENT_PATTERNS:
            text = pat.sub("", text)
        text = BLOCK_COMMENT_PATTERN.sub("", text)

    return text


# ============================================================
# 工具输出优化
# ============================================================

def optimize_git_diff(text: str) -> str:
    """优化 git diff 输出：保留变更行，精简上下文"""
    lines = text.split("\n")
    result = []
    for line in lines:
        # 保留文件头、变更行、hunk 头
        if re.match(r"^(diff --git|index |---|\+\+\+|@@)", line):
            result.append(line)
        elif line.startswith("+") or line.startswith("-"):
            result.append(line)
        elif line.startswith(" ") and len(line.strip()) > 0:
            # 上下文行：只保留前 3 行
            if len(result) > 0 and not result[-1].startswith("..."):
                result.append("  ...")
        else:
            result.append(line)
    return "\n".join(result)


def optimize_git_log(text: str) -> str:
    """保留 hash + 日期 + 标题"""
    lines = text.split("\n")
    result = []
    for line in lines:
        # Match git log one-line format: hash Author Date message
        if re.match(r"^[0-9a-f]{7,40}", line):
            parts = line.split(" ", 4)
            if len(parts) >= 5:
                result.append(f"{parts[0]} {parts[3]} {parts[4]}")
            else:
                result.append(line)
        elif re.match(r"^commit [0-9a-f]{40}", line):
            result.append(line)
        elif re.match(r"^(Date|Author|Merge):", line):
            result.append(line)
        elif line.strip() and not line.startswith(" "):
            result.append(line)
    return "\n".join(result)


def optimize_npm_output(text: str) -> str:
    """剥离 npm/pnpm 的噪音"""
    lines = text.split("\n")
    result = []
    warn_count = 0
    for line in lines:
        if re.match(r"^npm WARN", line) or re.match(r"^warn\b", line, re.I):
            warn_count += 1
            if warn_count == 1:
                result.append(f"[npm warnings: {warn_count} suppressed]")
        elif "Compiling" in line or "Already up to date" in line:
            continue
        elif re.match(r"^npm ERR!", line):
            result.append(line)
        else:
            result.append(line)
    if warn_count > 1 and result and "[npm warnings:" in result[0]:
        result[0] = f"[npm warnings: {warn_count} suppressed]"
    return "\n".join(result)


def optimize_cargo_output(text: str) -> str:
    """剥离 cargo 的 Compiling 行"""
    lines = text.split("\n")
    compile_count = 0
    result = []
    for line in lines:
        if re.match(r"^\s*(Compiling|Checking|Downloading|Fetched)\b", line):
            compile_count += 1
        elif "error" in line.lower() or "warning" in line.lower():
            result.append(line)
        elif "Finished" in line or "Downloading" in line:
            result.append(line)
        else:
            result.append(line)
    if compile_count > 0:
        result.insert(0, f"[cargo: {compile_count} compile/check steps omitted]")
    return "\n".join(result)


def optimize_test_output(text: str) -> str:
    """保留失败用例，精简通过用例"""
    lines = text.split("\n")
    result = []
    pass_count = 0
    for line in lines:
        if re.search(r"\b(PASSED|✓|√|ok)\b", line):
            pass_count += 1
        elif re.search(r"\b(FAILED|✗|×|FAIL|Error|AssertionError)\b", line):
            if pass_count > 0:
                result.append(f"[{pass_count} tests passed]")
                pass_count = 0
            result.append(line)
        else:
            result.append(line)
    if pass_count > 0:
        result.append(f"[{pass_count} tests passed]")
    return "\n".join(result)


TOOL_OPTIMIZERS = [
    (re.compile(r"^diff --git", re.M), optimize_git_diff),
    (re.compile(r"^[0-9a-f]{7,40}\s", re.M), optimize_git_log),
    (re.compile(r"^(npm|pnpm|yarn)\s", re.M | re.I), optimize_npm_output),
    (re.compile(r"^cargo\s|^\s*Compiling\b", re.M | re.I), optimize_cargo_output),
    (re.compile(r"\b(PASSED|FAILED|test suite)\b", re.M | re.I), optimize_test_output),
]


def apply_tool_optimizations(text: str) -> list:
    applied = []
    for pattern, optimizer in TOOL_OPTIMIZERS:
        if pattern.search(text[:2000]):  # Check first 2000 chars
            text = optimizer(text)
            applied.append(optimizer.__name__)
    return text, applied


# ============================================================
# 噪音行丢弃
# ============================================================

NOISE_PATTERNS = [
    re.compile(r"^[=\-*]{10,}\s*$"),
    re.compile(r"^Copyright\s+\(c\)", re.I),
    re.compile(r"^Version\s+\d+\.\d+", re.I),
    re.compile(r"node_modules/"),
    re.compile(r"\.git/"),
    re.compile(r"^\s*$"),
]

NOISE_LINES_TO_DROP = re.compile(
    r"^(\s*[=\-*]{10,}\s*$"
    r"|.*node_modules/.*"
    r"|.*\.git/.*"
    r"|.*Copyright\s+\(c\).*"
    r"|.*Version\s+\d+\.\d+\.\d+.*)",
    re.MULTILINE | re.IGNORECASE,
)


def drop_noise_lines(text: str) -> str:
    lines = text.split("\n")
    result = []
    for line in lines:
        skip = False
        for pat in NOISE_PATTERNS:
            if pat.search(line):
                skip = True
                break
        if not skip:
            result.append(line)
    return "\n".join(result)


# ============================================================
# 截断
# ============================================================

def truncate_text(text: str, max_lines: int = MAX_LINES_DEFAULT) -> str:
    lines = text.split("\n")
    if len(lines) <= max_lines:
        return text
    truncated = lines[:max_lines]
    remaining = len(lines) - max_lines
    truncated.append(f"\n[... truncated {remaining} more lines]")
    return "\n".join(truncated)


def truncate_long_lines(text: str, max_len: int = MAX_LINE_LENGTH) -> str:
    lines = text.split("\n")
    result = []
    for line in lines:
        if len(line) > max_len:
            result.append(line[:max_len] + f" [+{len(line) - max_len} chars]")
        else:
            result.append(line)
    return "\n".join(result)


# ============================================================
# 检测是否为 HTML
# ============================================================

def is_html(text: str) -> bool:
    html_indicators = [
        r"<!DOCTYPE\s+html",
        r"<html[\s>]",
        r"<head[\s>]",
        r"<body[\s>]",
        r"<div[\s>]",
        r"<span[\s>]",
        r"<p[\s>]",
    ]
    head = text[:1000]
    matches = sum(1 for p in html_indicators if re.search(p, head, re.I))
    return matches >= 2


# ============================================================
# 多字节字符保护（截断安全）
# ============================================================

def safe_truncate(text: str, max_chars: int) -> str:
    """在多字节字符边界安全截断"""
    if len(text) <= max_chars:
        return text
    truncated = text[:max_chars]
    # 检查最后一个字符是否完整
    try:
        truncated.encode("utf-8").decode("utf-8")
    except UnicodeDecodeError:
        truncated = truncated[:-1]
    return truncated + "..."


# ============================================================
# 主压缩函数
# ============================================================

def compress(
    text: str,
    level: str = "normal",
    max_lines: int = MAX_LINES_DEFAULT,
    stats: bool = False,
) -> CompressResult:
    """
    压缩文本。

    Args:
        text: 输入文本
        level: 压缩级别 (light/normal/aggressive)
        max_lines: 最大行数
        stats: 是否返回统计信息

    Returns:
        CompressResult 对象
    """
    original_chars = len(text)
    original_lines = text.count("\n") + 1
    applied_rules = []

    # Step 1: HTML → Markdown
    if is_html(text):
        text = html_to_markdown(text)
        applied_rules.append("html_to_md")

    # Step 2: URL 缩短
    text = shorten_urls(text)
    applied_rules.append("shorten_urls")

    # Step 3: 工具输出优化
    text, tool_rules = apply_tool_optimizations(text)
    applied_rules.extend(tool_rules)

    # Step 4: 噪音行丢弃
    text = drop_noise_lines(text)
    applied_rules.append("drop_noise")

    # Step 5: 行去重
    text = dedup_lines(text)
    applied_rules.append("dedup_lines")

    # Step 6: 空白折叠
    text = fold_whitespace(text)
    applied_rules.append("fold_whitespace")

    # Step 7: 注释剥离（代码专用）
    if level in ("normal", "aggressive"):
        text = strip_comments(text, level)
        applied_rules.append(f"strip_comments_{level}")

    # Step 8: 截断长行
    text = truncate_long_lines(text)
    applied_rules.append("truncate_long_lines")

    # Step 9: 截断总行数
    if level == "aggressive":
        max_lines = min(max_lines, 300)
    text = truncate_text(text, max_lines)
    applied_rules.append("truncate")

    compress_stats = CompressStats(
        original_chars=original_chars,
        compressed_chars=len(text),
        original_lines=original_lines,
        compressed_lines=text.count("\n") + 1,
        rules_applied=applied_rules,
    )

    return CompressResult(text=text, stats=compress_stats)


def compress_file(
    filepath: str,
    level: str = "normal",
    max_lines: int = MAX_LINES_DEFAULT,
    stats: bool = False,
) -> CompressResult:
    """压缩文件"""
    with open(filepath, "r", encoding="utf-8", errors="replace") as f:
        text = f.read()
    return compress(text, level=level, max_lines=max_lines, stats=stats)


# ============================================================
# CLI
# ============================================================

def format_stats(s: CompressStats) -> str:
    return (
        f"压缩统计:\n"
        f"  原始: {s.original_chars:,} 字符 / {s.original_lines:,} 行\n"
        f"  压缩: {s.compressed_chars:,} 字符 / {s.compressed_lines:,} 行\n"
        f"  节省: {s.saved_chars:,} 字符 ({s.saved_pct:.1f}%)\n"
        f"  规则: {', '.join(s.rules_applied)}"
    )


def main():
    parser = argparse.ArgumentParser(
        description="TokenJuice — 文本压缩工具，降低 LLM token 消耗"
    )
    parser.add_argument(
        "command", choices=["compress"], help="执行的操作"
    )
    parser.add_argument(
        "input", help="输入文件路径（使用 - 表示 stdin）"
    )
    parser.add_argument(
        "-o", "--output", help="输出文件路径（不指定则输出到 stdout）"
    )
    parser.add_argument(
        "--level",
        choices=["light", "normal", "aggressive"],
        default="normal",
        help="压缩级别 (默认: normal)",
    )
    parser.add_argument(
        "--max-lines",
        type=int,
        default=MAX_LINES_DEFAULT,
        help=f"最大输出行数 (默认: {MAX_LINES_DEFAULT})",
    )
    parser.add_argument(
        "--stats", action="store_true", help="显示压缩统计"
    )

    args = parser.parse_args()

    if args.input == "-":
        text = sys.stdin.read()
        result = compress(text, level=args.level, max_lines=args.max_lines)
    else:
        result = compress_file(
            args.input, level=args.level, max_lines=args.max_lines
        )

    if args.output:
        with open(args.output, "w", encoding="utf-8") as f:
            f.write(result.text)
        print(f"已写入: {args.output}", file=sys.stderr)
    else:
        print(result.text)

    if args.stats:
        print(format_stats(result.stats), file=sys.stderr)


if __name__ == "__main__":
    main()
