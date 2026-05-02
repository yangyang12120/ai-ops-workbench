import fs from "node:fs/promises";
import path from "node:path";

function escapeHtml(text) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function applyInlineMarkdown(text) {
  return escapeHtml(text)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (match, alt, src) => {
      if (!/^https?:\/\//i.test(src)) {
        return `<span>[local image skipped: ${escapeHtml(src)}]</span>`;
      }

      return `<img alt="${escapeHtml(alt)}" src="${escapeHtml(src)}" />`;
    })
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
}

function flushParagraph(buffer, out) {
  if (!buffer.length) {
    return;
  }

  out.push(`<p>${applyInlineMarkdown(buffer.join(" "))}</p>`);
  buffer.length = 0;
}

function flushList(tag, items, out) {
  if (!items.length) {
    return;
  }

  out.push(
    `<${tag}>${items.map((item) => `<li>${applyInlineMarkdown(item)}</li>`).join("")}</${tag}>`,
  );
  items.length = 0;
}

export function markdownToHtml(markdown) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const out = [];
  const paragraph = [];
  const unordered = [];
  const ordered = [];

  for (const raw of lines) {
    const line = raw.trim();

    if (!line) {
      flushParagraph(paragraph, out);
      flushList("ul", unordered, out);
      flushList("ol", ordered, out);
      continue;
    }

    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      flushParagraph(paragraph, out);
      flushList("ul", unordered, out);
      flushList("ol", ordered, out);
      out.push(`<h${heading[1].length}>${applyInlineMarkdown(heading[2])}</h${heading[1].length}>`);
      continue;
    }

    const quote = /^>\s?(.*)$/.exec(line);
    if (quote) {
      flushParagraph(paragraph, out);
      flushList("ul", unordered, out);
      flushList("ol", ordered, out);
      out.push(`<blockquote><p>${applyInlineMarkdown(quote[1])}</p></blockquote>`);
      continue;
    }

    const unorderedItem = /^[-*+]\s+(.*)$/.exec(line);
    if (unorderedItem) {
      flushParagraph(paragraph, out);
      flushList("ol", ordered, out);
      unordered.push(unorderedItem[1]);
      continue;
    }

    const orderedItem = /^\d+\.\s+(.*)$/.exec(line);
    if (orderedItem) {
      flushParagraph(paragraph, out);
      flushList("ul", unordered, out);
      ordered.push(orderedItem[1]);
      continue;
    }

    paragraph.push(line);
  }

  flushParagraph(paragraph, out);
  flushList("ul", unordered, out);
  flushList("ol", ordered, out);

  return out.join("\n");
}

function normalizeContentType(articlePath, inputType, contentPath) {
  if (inputType) {
    return inputType.toLowerCase();
  }

  const source = contentPath ?? articlePath;
  const ext = path.extname(source).toLowerCase();
  if (ext === ".md" || ext === ".markdown") {
    return "markdown";
  }

  if (ext === ".html" || ext === ".htm") {
    return "html";
  }

  return "plain";
}

export async function normalizeArticle(article, options = {}) {
  const baseDir = path.resolve(options.baseDir ?? process.cwd());
  const articlePath = options.articlePath ? path.resolve(options.articlePath) : null;
  if (!article.title?.trim()) {
    throw new Error("article.title is required");
  }

  if (!article.coverImagePath?.trim()) {
    throw new Error("article.coverImagePath is required");
  }

  let content = article.content ?? article.markdown ?? article.html ?? "";
  let sourcePath = null;

  if (article.contentPath) {
    sourcePath = path.resolve(baseDir, article.contentPath);
    content = await fs.readFile(sourcePath, "utf8");
  }

  if (!String(content).trim()) {
    throw new Error("article content is empty");
  }

  const contentType = normalizeContentType(articlePath ?? baseDir, article.contentType, sourcePath);
  let html = "";

  if (contentType === "html") {
    html = String(content).trim();
  } else if (contentType === "markdown") {
    html = markdownToHtml(String(content));
  } else {
    html = String(content)
      .split(/\r?\n+/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => `<p>${escapeHtml(line)}</p>`)
      .join("\n");
  }

  return {
    title: article.title.trim(),
    author: article.author?.trim() ?? "",
    digest: article.digest?.trim() ?? "",
    publishImmediately: article.publishImmediately !== false,
    coverImagePath: path.resolve(baseDir, article.coverImagePath),
    html,
    articlePath,
    contentPath: sourcePath,
  };
}

export async function loadArticle(articlePath) {
  const resolved = path.resolve(articlePath);
  const baseDir = path.dirname(resolved);
  const raw = await fs.readFile(resolved, "utf8");
  const article = JSON.parse(raw);

  return normalizeArticle(article, { baseDir, articlePath: resolved });
}
