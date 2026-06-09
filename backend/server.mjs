import express from "express";
import ExcelJS from "exceljs";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import os from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import mammoth from "mammoth";
import multer from "multer";
import dotenv from "dotenv";
import { Readable } from "node:stream";
import { PDFParse } from "pdf-parse";
import { fileURLToPath } from "node:url";
import {
  launchFeishuShareContext,
  launchGeminiContext,
  launchWechatContext,
} from "./browser.mjs";
import { normalizeArticle } from "./article.mjs";
import { generateGeminiImage } from "./gemini-image.mjs";
import { generateGeminiWebImage, initGeminiWebLogin } from "./gemini-web.mjs";
import { composeArticlePackage } from "./openai-article.mjs";
import { topicTemplates } from "./topic-templates.mjs";
import {
  createRunDir,
  publishArticle,
  writeRunMeta,
} from "./wechat-publisher.mjs";
import { crawlWechatOfficialAccount } from "./wechat-crawler.mjs";
import {
  clearWechatWebSession,
  hasUsableWechatWebSession,
  initWechatWebLogin,
  readWechatWebSession,
} from "./wechat-web-session.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");
dotenv.config({ path: path.join(projectRoot, ".env"), override: false });
dotenv.config({ path: path.join(__dirname, ".env"), override: false });
const distDir = path.join(projectRoot, "frontend", "dist");
const logsDir = path.join(projectRoot, "logs");
const workspaceDir = path.join(projectRoot, "workspace");
const uploadsDir = path.join(workspaceDir, "uploads");
const generatedDir = path.join(workspaceDir, "generated");
const feishuImportDir = path.join(uploadsDir, "feishu-share-imports");
const aiMemoryDir = path.join(workspaceDir, "ai-memory");
const archiveIndexPath = path.join(workspaceDir, "archive-index.json");
const fileMetadataPath = path.join(workspaceDir, "file-metadata.json");
// ── UI 偏好：按 session token 隔离存储 ────────────────
// 每个浏览器登录后拿到独立 token，偏好互不干扰
const uiPrefsByToken = new Map(); // token → { sceneId: string }
// 注意：具体读写函数定义在 readUiPreferencesLegacy 之后
const sessionDir = path.join(projectRoot, "sessions", "chrome-profile");
const wechatSessionMarkerPath = path.join(sessionDir, "wechat-session.json");
const wechatWebSessionPath = path.join(workspaceDir, "wechat-web-session.json");
const geminiWebSessionDir = path.join(projectRoot, "sessions", "gemini-profile");
const feishuShareSessionDir = path.join(projectRoot, "sessions", "feishu-share-profile");
const feishuShareCookiePath = path.join(feishuShareSessionDir, "Default", "Cookies");
const FEISHU_SHARE_HOME_URL = process.env.FEISHU_SHARE_HOME_URL || "https://your-org.feishu.cn/wiki/example";

const app = express();
const upload = multer({ dest: uploadsDir, limits: { fileSize: 15 * 1024 * 1024 } });
const mediaUpload = multer({ dest: uploadsDir, limits: { fileSize: 500 * 1024 * 1024 } });
const execFileAsync = promisify(execFile);

const PUBLIC_ORIGINS = new Set([
  "https://www.xiaoyingying.top",
  "https://xiaoyingying.top",
  "https://mp.xiaoyingying.top",
  "http://www.xiaoyingying.top",
  "http://xiaoyingying.top",
  "http://mp.xiaoyingying.top",
]);
const CANONICAL_PUBLIC_ORIGIN = process.env.CANONICAL_PUBLIC_ORIGIN || "https://www.xiaoyingying.top";

function isPublicStaticRequest(req) {
  return (
    req.path === "/login.html" ||
    req.path === "/login" ||
    req.path === "/" ||
    req.path === "/index.html" ||
    req.path.startsWith("/assets/") ||
    req.path.startsWith("/logs/") ||
    req.path.startsWith("/uploads/") ||
    req.path.startsWith("/generated/")
  );
}

function canonicalizePublicPageHost(req, res, next) {
  if (!["GET", "HEAD"].includes(req.method)) {
    return next();
  }

  if (req.path.startsWith("/api/")) {
    return next();
  }

  const accept = req.headers.accept || "";
  if (accept && !accept.includes("text/html") && !accept.includes("*/*")) {
    return next();
  }

  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim().toLowerCase();
  const proto = String(req.headers["x-forwarded-proto"] || req.protocol || "").split(",")[0].trim().toLowerCase();
  const shouldNormalizeHost = host === "xiaoyingying.top";
  const shouldNormalizeProto = (host === "xiaoyingying.top" || host === "www.xiaoyingying.top") && proto === "http";

  if (!shouldNormalizeHost && !shouldNormalizeProto) {
    return next();
  }

  const target = new URL(req.originalUrl || req.url || "/", CANONICAL_PUBLIC_ORIGIN);
  return res.redirect(308, target.toString());
}

function setPublicStaticHeaders(req, res, next) {
  if (!isPublicStaticRequest(req)) {
    return next();
  }

  const origin = req.headers.origin;
  if (origin && PUBLIC_ORIGINS.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin, Accept-Encoding");
  } else {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Vary", "Accept-Encoding");
  }

  res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Origin, Range, Content-Type, Accept");
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");

  if (req.path.startsWith("/logs/")) {
    res.setHeader("Cache-Control", "no-store, no-cache, max-age=0, must-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
  } else if (req.path.endsWith(".html")) {
    res.setHeader("Cache-Control", "no-cache, max-age=0, must-revalidate");
  }

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  return next();
}

function isAuthStateRequestPath(pathname) {
  return (
    pathname === "/api/state"
    || pathname === "/api/auth/login"
    || pathname === "/api/auth/logout"
    || pathname === "/api/v1/ui-preferences"
  );
}

function setAuthNoStoreHeaders(req, res, next) {
  if (isAuthStateRequestPath(req.path)) {
    res.setHeader("Cache-Control", "no-store, no-cache, max-age=0, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    res.setHeader("Surrogate-Control", "no-store");
    res.setHeader("Vary", "Cookie, Authorization, Origin, Accept-Encoding");
  }

  return next();
}

const state = {
  activeTask: null,
};

const feishuDocSyncJobs = new Map();

// ── 认证模块 ──────────────────────────────────────────────────
const UI_USERNAME = process.env.UI_USERNAME || "admin";
const UI_PASSWORD = process.env.UI_PASSWORD || "change-me-in-env";
const TOKEN_COOKIE = "mp_token";
const TOKEN_EXPIRY_MS = 24 * 60 * 60 * 1000; // 24 小时

const activeSessions = new Map(); // token → { expiresAt, ip }

function generateToken() {
  return crypto.randomBytes(32).toString("hex");
}

/** 从请求中提取客户端真实 IP（兼容 Cloudflare / Nginx 反代） */
function getClientIp(req) {
  // Cloudflare 真实 IP 头（最可靠）
  const cfIp = req.headers["cf-connecting-ip"];
  if (cfIp) return cfIp.trim();
  // Nginx 反代标准头
  const xff = req.headers["x-forwarded-for"];
  if (xff) return xff.split(",")[0].trim();
  // Express trust proxy 启用后的 req.ip
  if (req.ip) return req.ip;
  // 直连
  return req.socket?.remoteAddress || "unknown";
}

/** 踢掉所有与指定 IP 不同的旧 session（同 IP 设备保留） */
function kickSessionsFromOtherIp(newIp) {
  const tokensToKick = [];
  for (const [token, session] of activeSessions) {
    if (session.ip && session.ip !== newIp) {
      tokensToKick.push(token);
    }
  }
  for (const token of tokensToKick) {
    activeSessions.delete(token);
    uiPrefsByToken.delete(token);
  }
  return tokensToKick.length; // 返回踢掉的数量
}

function isValidToken(token) {
  if (!token) return false;
  const session = activeSessions.get(token);
  if (!session) return false;
  if (Date.now() > session.expiresAt) {
    activeSessions.delete(token);
    return false;
  }
  return true;
}

function extractToken(req) {
  // 优先从 Cookie 读，其次从 Authorization: Bearer <token> 读
  const cookie = req.headers.cookie ?? "";
  const match = cookie.match(new RegExp(`(?:^|;\\s*)${TOKEN_COOKIE}=([^;]+)`));
  if (match) return match[1];
  const auth = req.headers.authorization ?? "";
  if (auth.startsWith("Bearer ")) return auth.slice(7);
  return null;
}

const AUTH_WHITELIST = [
  "/login", "/login.html", "/styles.css", "/api/auth/login",
  "/api/state",   // 认证状态查询（公开，返回 loggedIn 布尔值）
  "/api/feishu/webhook",
  "/favicon.ico",
  "/assets/",
];

function authMiddleware(req, res, next) {
  const url = req.path;
  // 白名单放行（精确匹配或前缀匹配）
  if (AUTH_WHITELIST.some((p) => (
    p.endsWith("/")
      ? url.startsWith(p)
      : url === p || url.startsWith(`${p}?`) || url.startsWith(`${p}/`)
  ))) {
    return next();
  }
  const token = extractToken(req);
  if (isValidToken(token)) {
    return next();
  }
  // API 请求返回 401
  if (url.startsWith("/api/")) {
    return res.status(401).json({ ok: false, error: "Unauthorized" });
  }
  // 页面请求重定向到登录页
  res.redirect("/login");
}
// ─────────────────────────────────────────────────────────────

function ensureBool(value, fallback = false) {
  if (value == null || value === "") {
    return fallback;
  }

  if (typeof value === "boolean") {
    return value;
  }

  return ["1", "true", "yes", "on"].includes(String(value).toLowerCase());
}

function normalizeSceneId(value, fallback = "investment") {
  const sceneId = String(value ?? "").trim();
  return sceneId === "operation" || sceneId === "investment" ? sceneId : fallback;
}

function sanitizeName(value) {
  return String(value ?? "")
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

function normalizeContentType(value) {
  const raw = String(value ?? "").trim();
  const allowed = new Set([
    "hot-commentary",
    "ai-explainer",
    "github-project",
    "commodity-analysis",
    "tutorial",
    "interview",
    "general",
  ]);
  return allowed.has(raw) ? raw : "general";
}

function normalizeEnum(value, allowed, fallback = "") {
  const raw = String(value ?? "").trim();
  return allowed.includes(raw) ? raw : fallback;
}

function countMojibakeSignals(value) {
  return (String(value ?? "").match(/[ÃÂÄÅÆÇÈÉäåæçèé�]/g) || []).length;
}

function decodePossiblyMojibakeFilename(value) {
  const original = String(value ?? "").trim();
  if (!original || !/[ÃÂÄÅÆÇÈÉäåæçèé�]/.test(original)) {
    return original;
  }

  try {
    const decoded = Buffer.from(original, "latin1").toString("utf8").trim();
    const originalScore = countMojibakeSignals(original);
    const decodedScore = countMojibakeSignals(decoded);
    if (decoded && decodedScore < originalScore) {
      return decoded;
    }
  } catch {
    // Keep the original name if decoding fails.
  }

  return original;
}

function decodeTextBufferBestEffort(buffer) {
  const source = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer ?? "");
  const utf8 = source.toString("utf8");
  const utf8Badness = (utf8.match(/\uFFFD/g) || []).length;
  if (utf8Badness === 0) {
    return utf8;
  }

  try {
    const gb18030 = new TextDecoder("gb18030").decode(source);
    const gbBadness = (gb18030.match(/\uFFFD/g) || []).length;
    if (gbBadness < utf8Badness) {
      return gb18030;
    }
  } catch {
    // TextDecoder may not support gb18030 in very old runtimes.
  }

  return utf8;
}

async function readTextFileBestEffort(filePath) {
  return decodeTextBufferBestEffort(await fs.readFile(filePath));
}

function captureRawJsonBody(req, res, buf) {
  req.rawBodyBuffer = Buffer.from(buf ?? Buffer.alloc(0));
  req.rawBodyText = req.rawBodyBuffer.toString("utf8");
}

async function ensureBaseDirs() {
  await fs.mkdir(workspaceDir, { recursive: true });
  await fs.mkdir(logsDir, { recursive: true });
  await fs.mkdir(uploadsDir, { recursive: true });
  await fs.mkdir(generatedDir, { recursive: true });
  await fs.mkdir(feishuImportDir, { recursive: true });
  await fs.mkdir(aiMemoryDir, { recursive: true });
  await fs.mkdir(sessionDir, { recursive: true });
  await fs.mkdir(geminiWebSessionDir, { recursive: true });
  await fs.mkdir(feishuShareSessionDir, { recursive: true });
  await ensureDocsDir();
}

async function fileExists(targetPath) {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

async function readUiPreferencesLegacy() {
  // 兼容旧版：启动时读取全局 ui-preferences.json 作为默认值
  const legacyPath = path.join(workspaceDir, "ui-preferences.json");
  try {
    const raw = await fs.readFile(legacyPath, "utf8");
    const parsed = JSON.parse(raw);
    return {
      sceneId: normalizeSceneId(parsed?.sceneId),
    };
  } catch {
    return { sceneId: "investment" };
  }
}

// ── 启动时加载旧全局偏好作为所有 session 的默认值 ──
let _legacyPrefsLoaded = false;
async function getLegacyDefaultPrefs() {
  if (!_legacyPrefsLoaded) {
    _legacyPrefsLoaded = true;
    const legacy = await readUiPreferencesLegacy();
    // 保存到内存，给新登录用户做默认值
    uiPrefsByToken.set("__default__", legacy);
  }
  return uiPrefsByToken.get("__default__") || { sceneId: "investment" };
}

function getUiPrefsForToken(token) {
  if (token && uiPrefsByToken.has(token)) {
    return { ...uiPrefsByToken.get(token) };
  }
  // 未找到则返回默认值（兼容已登录但还没写入偏好的 session）
  const def = uiPrefsByToken.get("__default__");
  return def ? { ...def } : { sceneId: "investment" };
}

function setUiPrefsForToken(token, prefs) {
  if (!token) return { sceneId: "investment" };
  const current = getUiPrefsForToken(token);
  const merged = { ...current, ...prefs };
  merged.sceneId = normalizeSceneId(merged.sceneId, current.sceneId);
  uiPrefsByToken.set(token, merged);
  return merged;
}

function getSessionForRequest(req) {
  const token = extractToken(req);
  const session = token ? activeSessions.get(token) : null;
  return { token, session };
}

function getUsernameForRequest(req) {
  const { session } = getSessionForRequest(req);
  return ensureString(session?.username, UI_USERNAME) || "default";
}

function normalizeMemoryScope(value) {
  return sanitizeName(ensureString(value, "copilot").toLowerCase()) || "copilot";
}

function getAiMemoryPath(username, scope = "copilot") {
  const safeUser = sanitizeName(username) || "default";
  const safeScope = normalizeMemoryScope(scope);
  return path.join(aiMemoryDir, safeUser, `${safeScope}.json`);
}

function getDocumentIntelCachePath(username) {
  const safeUser = sanitizeName(username) || "default";
  return path.join(aiMemoryDir, safeUser, "document-intel-cache.json");
}

function hashDocumentIntelKey(key) {
  const normalizedKey = ensureString(key);
  if (!normalizedKey) return "";
  return crypto.createHash("sha256").update(normalizedKey).digest("hex").slice(0, 40);
}

function normalizeDocumentIntelRecord(record = {}, fallbackKey = "") {
  const source = record && typeof record === "object" ? record : {};
  const key = ensureString(source.key || fallbackKey);
  const content = normalizeImportedText(source.content || source.answer || "");
  if (!key || !content) return null;

  return {
    key,
    title: ensureString(source.title || ""),
    itemTitle: ensureString(source.itemTitle || ""),
    fileName: ensureString(source.fileName || ""),
    model: ensureString(source.model || OPENAI_MODEL),
    content: content.slice(0, 50000),
    sop: Array.isArray(source.sop) ? source.sop.slice(0, 30) : [],
    flowchart: ensureString(source.flowchart || "").slice(0, 12000),
    status: ensureString(source.status || "completed"),
    createdAt: ensureString(source.createdAt || new Date().toISOString()),
    updatedAt: ensureString(source.updatedAt || new Date().toISOString()),
  };
}

async function readDocumentIntelCache(username) {
  const cachePath = getDocumentIntelCachePath(username);
  try {
    const parsed = JSON.parse(await fs.readFile(cachePath, "utf8"));
    const entries = parsed?.entries && typeof parsed.entries === "object" ? parsed.entries : {};
    return {
      version: 1,
      updatedAt: ensureString(parsed?.updatedAt || ""),
      entries,
    };
  } catch {
    return { version: 1, updatedAt: "", entries: {} };
  }
}

async function writeDocumentIntelCache(username, cache) {
  const cachePath = getDocumentIntelCachePath(username);
  const payload = {
    version: 1,
    updatedAt: new Date().toISOString(),
    entries: cache?.entries && typeof cache.entries === "object" ? cache.entries : {},
  };
  await fs.mkdir(path.dirname(cachePath), { recursive: true });
  await fs.writeFile(cachePath, JSON.stringify(payload, null, 2), "utf8");
  return payload;
}

async function readDocumentIntelRecord(username, key) {
  const hashedKey = hashDocumentIntelKey(key);
  if (!hashedKey) return null;
  const cache = await readDocumentIntelCache(username);
  const record = cache.entries[hashedKey];
  return normalizeDocumentIntelRecord(record, key);
}

async function writeDocumentIntelRecord(username, record) {
  const normalized = normalizeDocumentIntelRecord(record);
  if (!normalized) {
    throw new Error("Invalid document intel record");
  }

  const hashedKey = hashDocumentIntelKey(normalized.key);
  const cache = await readDocumentIntelCache(username);
  const now = new Date().toISOString();
  const previous = cache.entries[hashedKey] || {};
  cache.entries[hashedKey] = {
    ...previous,
    ...normalized,
    createdAt: previous.createdAt || normalized.createdAt || now,
    updatedAt: now,
  };

  const keys = Object.entries(cache.entries)
    .sort((a, b) => String(b[1]?.updatedAt || "").localeCompare(String(a[1]?.updatedAt || "")))
    .slice(0, 120);
  cache.entries = Object.fromEntries(keys);
  await writeDocumentIntelCache(username, cache);
  return normalizeDocumentIntelRecord(cache.entries[hashedKey], normalized.key);
}

function normalizeAiMemoryMessage(message) {
  const source = message && typeof message === "object" ? message : {};
  const role = source.role === "user" ? "user" : "assistant";
  const content = normalizeImportedText(source.content || "");
  if (!content) return null;

  return {
    role,
    content: content.slice(0, 12000),
    strategyId: ensureString(source.strategyId || ""),
    kanbanCards: Array.isArray(source.kanbanCards) ? source.kanbanCards.slice(0, 20) : null,
    pushed: Boolean(source.pushed),
    createdAt: ensureString(source.createdAt) || new Date().toISOString(),
  };
}

function normalizeAiMemoryMessages(messages, limit = 80) {
  return (Array.isArray(messages) ? messages : [])
    .map(normalizeAiMemoryMessage)
    .filter(Boolean)
    .slice(-limit);
}

async function readAiMemory(username, scope = "copilot") {
  const memoryPath = getAiMemoryPath(username, scope);
  try {
    const parsed = JSON.parse(await fs.readFile(memoryPath, "utf8"));
    return {
      scope: normalizeMemoryScope(parsed?.scope || scope),
      username,
      updatedAt: ensureString(parsed?.updatedAt),
      messages: normalizeAiMemoryMessages(parsed?.messages, 100),
    };
  } catch {
    return {
      scope: normalizeMemoryScope(scope),
      username,
      updatedAt: "",
      messages: [],
    };
  }
}

async function writeAiMemory(username, scope = "copilot", messages = []) {
  const normalized = normalizeAiMemoryMessages(messages, 100);
  const memoryPath = getAiMemoryPath(username, scope);
  const payload = {
    scope: normalizeMemoryScope(scope),
    username,
    updatedAt: new Date().toISOString(),
    messages: normalized,
  };
  await fs.mkdir(path.dirname(memoryPath), { recursive: true });
  await fs.writeFile(memoryPath, JSON.stringify(payload, null, 2), "utf8");
  return payload;
}

function buildAiMemoryMessagesForModel(memory) {
  return normalizeAiMemoryMessages(memory?.messages, 12)
    .filter((message) => !message.content.startsWith("你好，我是 AI "))
    .map((message) => ({
      role: message.role,
      content: message.content.length > 3000 ? `${message.content.slice(0, 3000)}\n\n... [历史对话已截断]` : message.content,
    }));
}

async function listScreenshots(runDir) {
  const files = await fs.readdir(runDir).catch(() => []);
  return files
    .filter((file) => file.endsWith(".png"))
    .sort()
    .map((file) => ({
      name: file,
      url: buildRunLogFileUrl(runDir, file),
    }));
}

function buildRunLogFileUrl(runDirOrName, fileName) {
  const runName = path.basename(String(runDirOrName || "").trim());
  const safeFileName = path.basename(String(fileName || "").trim());
  if (!runName || !safeFileName) {
    return "";
  }
  return `/logs/${runName}/${encodeURIComponent(safeFileName)}`;
}

function attachWechatLoginPreviewUrls(task) {
  if (!task?.id) {
    return task;
  }
  task.qrcodePreviewUrl = buildRunLogFileUrl(task.id, "login-qrcode.png");
  task.previewUrl = task.qrcodePreviewUrl;
  task.readyPreviewUrl = null;
  return task;
}

async function appendFeishuImportDebug(runDir, payload = {}) {
  const targetDir = ensureString(runDir).trim();
  if (!targetDir) {
    return;
  }

  const debugPath = path.join(targetDir, "debug.jsonl");
  const entry = {
    ts: new Date().toISOString(),
    ...payload,
  };

  await fs.mkdir(targetDir, { recursive: true }).catch(() => {});
  await fs.appendFile(debugPath, `${JSON.stringify(entry)}\n`, "utf8").catch(() => {});
}

async function readRunSummary(runName) {
  const runDir = path.join(logsDir, runName);
  const resultPath = path.join(runDir, "result.json");
  if (!(await fileExists(resultPath))) {
    return null;
  }

  const raw = await fs.readFile(resultPath, "utf8");
  const result = JSON.parse(raw);
  const screenshots = await listScreenshots(runDir);

  return {
    id: runName,
    runDir,
    command: result.command,
    ok: Boolean(result.ok),
    error: result.error?.message ?? null,
    article: result.article ?? null,
    publish: result.publish ?? null,
    startedAt: runName,
    screenshots,
  };
}

async function readJsonFile(filePath) {
  try {
    return JSON.parse(await fs.readFile(filePath, "utf8"));
  } catch {
    return null;
  }
}

async function writeWechatSessionMarker(payload = {}) {
  await fs.mkdir(sessionDir, { recursive: true });
  const marker = {
    ok: true,
    savedAt: new Date().toISOString(),
    profileDir: sessionDir,
    ...payload,
    token: undefined,
  };
  await fs.writeFile(wechatSessionMarkerPath, `${JSON.stringify(marker, null, 2)}\n`, "utf8");
  return marker;
}

async function clearWechatSessionMarker() {
  await fs.rm(wechatSessionMarkerPath, { force: true }).catch(() => {});
  await clearWechatWebSession(wechatWebSessionPath);
}

async function getWechatSessionStatus() {
  const hasProfile = await fileExists(path.join(sessionDir, "Default", "Cookies"));
  const marker = await readJsonFile(wechatSessionMarkerPath);
  const webSession = await readWechatWebSession(wechatWebSessionPath);
  const hasWebSession = hasUsableWechatWebSession(webSession);
  const ready = Boolean(hasWebSession || (hasProfile && marker?.ok));
  return {
    hasProfile,
    hasWebSession,
    ready,
    savedAt: webSession?.savedAt ?? marker?.savedAt ?? null,
    lastRunId: marker?.lastRunId ?? null,
  };
}

async function listRunHistory(limit = 12) {
  await ensureBaseDirs();
  const entries = await fs.readdir(logsDir, { withFileTypes: true }).catch(() => []);
  const runNames = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .reverse()
    .slice(0, limit);

  const results = [];
  for (const runName of runNames) {
    const summary = await readRunSummary(runName);
    if (summary) {
      results.push(summary);
    }
  }

  return results;
}

function createTaskRecord(kind, runDir) {
  const messages = {
    login: "Waiting for WeChat login",
    "wechat-crawl": "Fetching public account articles",
    "compose-article": "Generating article package",
    "gemini-web-login": "Waiting for Gemini web login",
    "feishu-share-login": "Waiting for Feishu share-drive login",
    publish: "Running publish flow",
    "gemini-image-api": "Generating image with Gemini API",
    "gemini-image-web": "Generating image with Gemini Web",
  };

  return {
    id: path.basename(runDir),
    kind,
    runDir,
    startedAt: new Date().toISOString(),
    status: "running",
    message: messages[kind] ?? "Running task",
    error: null,
  };
}

async function runAutomation(kind, taskFn) {
  if (state.activeTask && state.activeTask.status === "running") {
    const busy = new Error("Another task is already running");
    busy.statusCode = 409;
    throw busy;
  }

  const runDir = await createRunDir(logsDir);
  const task = createTaskRecord(kind, runDir);
  state.activeTask = task;

  try {
    const payload = await taskFn(runDir, task);
    task.status = "completed";
    task.message =
      kind === "login"
        ? "WeChat login session saved"
        : kind === "gemini-web-login"
          ? "Gemini web session saved"
          : kind === "feishu-share-login"
            ? "Feishu share-drive session saved"
          : "Task completed";
    task.result = payload;
    return task;
  } catch (error) {
    task.status = "failed";
    task.error = error instanceof Error ? error.message : String(error);
    task.message = task.error;
    throw error;
  } finally {
    task.finishedAt = new Date().toISOString();
    setTimeout(() => {
      if (state.activeTask?.id === task.id) {
        state.activeTask = null;
      }
    }, 1500);
  }
}

async function startAutomation(kind, taskFn) {
  if (state.activeTask && state.activeTask.status === "running") {
    const busy = new Error("Another task is already running");
    busy.statusCode = 409;
    throw busy;
  }

  const runDir = await createRunDir(logsDir);
  const task = createTaskRecord(kind, runDir);
  state.activeTask = task;

  (async () => {
    try {
      const payload = await taskFn(runDir, task);
      task.status = "completed";
      task.message =
        kind === "login"
          ? "WeChat login session saved"
          : kind === "gemini-web-login"
            ? "Gemini web session saved"
            : kind === "feishu-share-login"
              ? "Feishu share-drive session saved"
              : "Task completed";
      task.result = payload;
    } catch (error) {
      task.status = "failed";
      task.error = error instanceof Error ? error.message : String(error);
      task.message = task.error;
    } finally {
      task.finishedAt = new Date().toISOString();
      setTimeout(() => {
        if (state.activeTask?.id === task.id) {
          state.activeTask = null;
        }
      }, 1500);
    }
  })().catch(() => {});

  return task;
}

async function persistUploadedFile(file, label) {
  const originalName = decodePossiblyMojibakeFilename(file.originalname || file.filename || "");
  const ext = path.extname(originalName || "") || ".bin";
  const nextName = `${Date.now()}-${sanitizeName(label)}${ext}`;
  const destination = path.join(uploadsDir, nextName);
  await fs.rename(file.path, destination);
  return destination;
}

function resolvePublishCoverPath(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";

  const servedPath = resolveWorkspaceServedFilePath(raw);
  if (servedPath) return servedPath;

  const resolvedPath = path.resolve(raw);
  return [generatedDir, uploadsDir].some((dir) => {
    const root = path.resolve(dir);
    return resolvedPath.startsWith(`${root}${path.sep}`);
  })
    ? resolvedPath
    : "";
}

async function buildArticleFromRequest(req) {
  const coverUpload = req.files?.coverImage?.[0];
  const generatedCoverPath = String(req.body.generatedCoverPath ?? "").trim();

  if (!coverUpload && !generatedCoverPath) {
    throw new Error("Cover image is required");
  }

  let coverImagePath = "";
  if (coverUpload) {
    coverImagePath = await persistUploadedFile(coverUpload, "cover");
  } else if (generatedCoverPath) {
    coverImagePath = resolvePublishCoverPath(generatedCoverPath);
    if (!coverImagePath) {
      throw new Error("Selected cover image must be an uploaded or generated workspace file");
    }
  }

  if (!(await fileExists(coverImagePath))) {
    throw new Error("Selected cover image does not exist");
  }

  let contentPath = null;
  let content = req.body.content ?? "";

  const contentUpload = req.files?.contentFile?.[0];
  if (contentUpload) {
    contentPath = await persistUploadedFile(contentUpload, "content");
    content = "";
  }

  return normalizeArticle(
    {
      title: req.body.title,
      author: req.body.author,
      digest: req.body.digest,
      coverImagePath,
      contentPath,
      content,
      contentType: req.body.contentType || undefined,
      publishImmediately: ensureBool(req.body.publishImmediately, true),
    },
    { baseDir: projectRoot },
  );
}

function buildComposeRequest(body) {
  const allowClientOpenAiConfig = ensureBool(process.env.ALLOW_CLIENT_OPENAI_CONFIG, false);
  const contentType = normalizeContentType(body?.contentType);
  const commodity = String(body?.commodity ?? "").trim();
  const commodityTimeRange = normalizeEnum(
    body?.commodityTimeRange,
    ["today", "last-3-days", "last-7-days", "this-week"],
    "today",
  );
  const commodityStyle = normalizeEnum(
    body?.commodityStyle,
    ["quick", "deep", "beginner", "trading-review"],
    "quick",
  );
  const commodityUseCase = normalizeEnum(
    body?.commodityUseCase,
    ["wechat-long", "short-video-script", "xiaohongshu-note"],
    "wechat-long",
  );

  const theme = String(body?.theme ?? "").trim()
    || (contentType === "commodity-analysis" && commodity ? `${commodity}期货品种解读` : "");
  return {
    contentType,
    theme,
    audience: String(body?.audience ?? "").trim(),
    tone: String(body?.tone ?? "").trim(),
    length: String(body?.length ?? "").trim(),
    angle: String(body?.angle ?? "").trim(),
    notes: String(body?.notes ?? "").trim(),
    sourceRequirement: String(body?.sourceRequirement ?? "").trim(),
    factRequirement: String(body?.factRequirement ?? "").trim(),
    riskLevel: normalizeEnum(body?.riskLevel, ["low", "medium", "high"], "medium"),
    needsLatestNews: ensureBool(body?.needsLatestNews, contentType === "commodity-analysis"),
    needsFundamentalFramework: ensureBool(body?.needsFundamentalFramework, contentType === "commodity-analysis"),
    generateLayoutReady: ensureBool(body?.generateLayoutReady, true),
    commodity,
    commodityTimeRange,
    commodityStyle,
    commodityUseCase,
    baseUrl: allowClientOpenAiConfig ? String(body?.openaiBaseUrl ?? "").trim() : "",
    apiKey: allowClientOpenAiConfig ? String(body?.openaiApiKey ?? "").trim() : "",
    model: allowClientOpenAiConfig ? String(body?.openaiModel ?? "").trim() : "",
    imageProvider: String(body?.imageProvider ?? "web").trim().toLowerCase(),
    autoGenerateCover: ensureBool(body?.autoGenerateCover, true),
    geminiApiKey: String(body?.geminiApiKey ?? "").trim(),
    geminiModel: String(body?.geminiModel ?? "").trim(),
    geminiAspectRatio: String(body?.geminiAspectRatio ?? "9:16").trim(),
  };
}

function buildCommodityQuery(request) {
  const parts = [request.commodity || request.theme, "期货", "基本面", "库存", "供需", "最新"];
  if (request.commodityTimeRange === "today") {
    parts.push("今日");
  } else if (request.commodityTimeRange === "last-3-days") {
    parts.push("近三天");
  } else if (request.commodityTimeRange === "last-7-days") {
    parts.push("近一周");
  } else {
    parts.push("本周");
  }
  return parts.filter(Boolean).join(" ");
}

function commoditySearchAliases(value) {
  const normalized = String(value ?? "").trim();
  const aliasMap = new Map([
    ["纯碱", "soda ash futures"],
    ["玻璃", "glass futures"],
    ["螺纹钢", "rebar futures"],
    ["铁矿石", "iron ore futures"],
    ["豆粕", "soybean meal futures"],
    ["原油", "crude oil futures"],
    ["黄金", "gold futures"],
    ["铜", "copper futures"],
    ["铝", "aluminum futures"],
    ["白糖", "sugar futures"],
    ["棉花", "cotton futures"],
    ["橡胶", "rubber futures"],
  ]);
  return aliasMap.get(normalized) || "";
}

function buildNewsSearchQuery(request) {
  if (request.contentType === "commodity-analysis") {
    return buildCommodityQuery(request);
  }
  if (request.contentType === "ai-explainer") {
    return `${request.theme} AI 最新`;
  }
  if (request.contentType === "hot-commentary") {
    return `${request.theme} 最新`;
  }
  return request.theme;
}

function buildNewsSearchQueries(request) {
  const queries = [buildNewsSearchQuery(request)];
  if (request.contentType === "commodity-analysis") {
    const alias = commoditySearchAliases(request.commodity);
    if (alias) {
      queries.push(`${alias} fundamentals inventory supply demand latest`);
    }
  }
  return [...new Set(queries.filter(Boolean))];
}

function decodeXmlEntities(value) {
  return String(value ?? "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'");
}

function stripTags(value) {
  return String(value ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function extractRssTag(item, tagName) {
  const match = String(item ?? "").match(new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, "i"));
  return decodeXmlEntities(match?.[1] || "").trim();
}

function parseNewsRss(xml, provider = "Bing News") {
  const text = String(xml ?? "");
  const items = [...text.matchAll(/<item\b[\s\S]*?<\/item>/gi)].map((match) => match[0]);
  return items.map((item) => {
    const title = stripTags(extractRssTag(item, "title"));
    const url = stripTags(extractRssTag(item, "link"));
    const summary = stripTags(extractRssTag(item, "description"));
    const publishedAt = stripTags(extractRssTag(item, "pubDate"));
    const source = stripTags(extractRssTag(item, "source"));
    return {
      title,
      url,
      summary,
      publishedAt,
      provider: source || provider,
    };
  }).filter((item) => item.title && item.url);
}

async function fetchNewsRssSources(queries, limit = 6) {
  const searchQueries = Array.isArray(queries) ? queries : [queries];
  const feedUrls = searchQueries.flatMap((query) => [
    `https://www.bing.com/news/search?format=rss&q=${encodeURIComponent(query)}`,
    `https://www.bing.com/search?format=rss&q=${encodeURIComponent(query)}`,
    `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=zh-CN&gl=CN&ceid=CN%3Azh-Hans`,
  ]);
  let lastError = "";

  for (const feedUrl of feedUrls) {
    try {
      const response = await fetch(feedUrl, {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; neirong-yunying/1.0; +https://www.xiaoyingying.top)",
          Accept: "application/rss+xml,text/xml,*/*",
        },
        signal: AbortSignal.timeout(15_000),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const text = await response.text();
      if (!/<item\b/i.test(text)) {
        throw new Error("RSS feed returned no items");
      }

      const provider = feedUrl.includes("news.google.com")
        ? "Google News"
        : feedUrl.includes("/search?")
          ? "Bing Search"
          : "Bing News";
      const sources = parseNewsRss(text, provider).slice(0, limit);
      if (sources.length) {
        return sources;
      }
      lastError = `${provider} returned no parsable items`;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }

  throw new Error(lastError || "News RSS request failed");
}

function normalizeHotspotQuery(value) {
  return ensureString(value).replace(/\s+/g, " ").trim().slice(0, 120);
}

function normalizeHotspotSources(rawSources = []) {
  const seen = new Set();
  return rawSources
    .filter((item) => item?.title && item?.url)
    .filter((item) => {
      const key = String(item.url || item.title).trim();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((item) => ({
      title: ensureString(item.title),
      url: ensureString(item.url),
      summary: ensureString(item.summary),
      provider: ensureString(item.provider || "news"),
      publishedAt: ensureString(item.publishedAt),
    }));
}

async function handleNewMediaHotspots(req, res) {
  try {
    const rawQuery = normalizeHotspotQuery(req.query.q || req.query.keyword || req.body?.q || req.body?.keyword);
    const category = normalizeHotspotQuery(req.query.category || req.body?.category || "综合热点");
    const limit = Math.min(Math.max(Number(req.query.limit || req.body?.limit) || 8, 1), 20);
    const query = rawQuery || category || "AI 工具 新媒体 期货 市场热点";
    const queryExpansions = [
      query,
      category && !query.includes(category) ? `${query} ${category}` : "",
      /ai|人工智能|模型/i.test(query) ? `${query} AI tools product update` : "",
      /期货|商品|市场|财经|宏观/i.test(query) ? `${query} 期货 市场 供需 库存` : "",
    ].filter(Boolean);
    const sources = normalizeHotspotSources(await fetchNewsRssSources([...new Set(queryExpansions)], limit));
    res.json({
      ok: true,
      data: {
        query,
        category,
        fetchedAt: new Date().toISOString(),
        items: sources.slice(0, limit),
      },
      items: sources.slice(0, limit),
    });
  } catch (error) {
    res.status(502).json({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

function buildResearchBriefText(request, sources = [], error = "") {
  const labels = {
    "hot-commentary": "热点快评",
    "ai-explainer": "AI 更新解读",
    "github-project": "GitHub 项目解读",
    "commodity-analysis": "期货品种解读",
    general: "通用内容",
  };
  const timeRangeLabels = {
    today: "今日",
    "last-3-days": "近 3 天",
    "last-7-days": "近 7 天",
    "this-week": "本周",
  };
  const styleLabels = {
    quick: "快评",
    deep: "深度",
    beginner: "小白解释",
    "trading-review": "交易复盘",
  };
  const useCaseLabels = {
    "wechat-long": "公众号长文",
    "short-video-script": "短视频口播",
    "xiaohongshu-note": "小红书笔记",
  };

  const lines = [
    `内容类型：${labels[request.contentType] || request.contentType}`,
    `检索时间：${new Date().toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" })}`,
  ];

  if (request.contentType === "commodity-analysis") {
    lines.push(
      `品种：${request.commodity || request.theme}`,
      `时间范围：${timeRangeLabels[request.commodityTimeRange] || request.commodityTimeRange}`,
      `内容风格：${styleLabels[request.commodityStyle] || request.commodityStyle}`,
      `文章用途：${useCaseLabels[request.commodityUseCase] || request.commodityUseCase}`,
      "基本面框架：最新新闻、供给、需求、库存、政策、宏观、季节性、价格结构、市场情绪、风险点、后续观察指标。",
      "财经合规边界：不得给买卖建议、目标价、仓位建议；必须加入风险提示。",
    );
  }

  if (sources.length) {
    lines.push("可参考的最新资料：");
    sources.forEach((source, index) => {
      lines.push(
        `${index + 1}. ${source.title} | ${source.provider || "news"} | ${source.publishedAt || "时间未知"} | ${source.url}`,
      );
      if (source.summary) {
        lines.push(`   摘要：${source.summary.slice(0, 220)}`);
      }
    });
  } else {
    lines.push("可参考的最新资料：未抓取到可用结果，写作时必须明确说明缺少实时资料，不能虚构数据或新闻。");
    if (error) {
      lines.push(`资料抓取错误：${error}`);
    }
  }

  return lines.join("\n");
}

async function buildComposeResearchBrief(request) {
  if (!request.needsLatestNews && !request.needsFundamentalFramework) {
    return null;
  }

  const queries = buildNewsSearchQueries(request);
  let sources = [];
  let error = "";

  if (request.needsLatestNews) {
    try {
      sources = await fetchNewsRssSources(queries, 6);
    } catch (err) {
      error = err instanceof Error ? err.message : String(err);
    }
  }

  return {
    query: queries[0] || "",
    queries,
    fetchedAt: new Date().toISOString(),
    sources,
    error,
    text: buildResearchBriefText(request, sources, error),
  };
}

async function generateCoverViaProvider(options, runDir) {
  return generateGptImage({
    prompt: options.prompt,
    size: options.size || imageSizeFromAspectRatio(options.aspectRatio || "9:16"),
    quality: options.quality || "high",
    outputDir: generatedDir,
  });
}

function imageSizeFromAspectRatio(aspectRatio = "9:16") {
  const map = {
    "9:16": "1024x1536",
    "3:4": "1024x1536",
    "1:1": "1024x1024",
    "16:9": "1536x1024",
  };
  return map[String(aspectRatio || "").trim()] || "1024x1536";
}

function detectImageExtensionFromBuffer(buffer) {
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "jpg";
  if (buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP") return "webp";
  if (buffer.subarray(0, 3).toString("ascii") === "GIF") return "gif";
  return "png";
}

function extractImageBase64FromResponsesPayload(payload) {
  if (!payload || typeof payload !== "object") return "";
  const response = payload.response;
  if (response && Array.isArray(response.output)) {
    for (const item of response.output) {
      if (item?.type === "image_generation_call" && item.result) return item.result;
    }
  }
  if (payload.result) return payload.result;
  return "";
}

function extractResponsesErrorMessage(payload) {
  if (!payload || typeof payload !== "object") return "";
  if (payload.error?.message) return payload.error.message;
  if (payload.response?.error?.message) return payload.response.error.message;
  return "";
}

async function generateGptImage(options = {}) {
  const prompt = ensureString(options.prompt).trim();
  if (!prompt) throw new Error("prompt is required");
  const authorization = getOpenAiAuthorizationHeader();

  const responsesUrl = buildOpenAiUrl("responses");
  const routeModel = process.env.OPENAI_IMAGE_ROUTE_MODEL || OPENAI_MODEL || "gpt-5.5";
  const imageModel = process.env.OPENAI_IMAGE_MODEL || "gpt-image-2";
  const size = ensureString(options.size, "1024x1536");
  const quality = ensureString(options.quality, "high");
  const outputDir = options.outputDir || generatedDir;

  const upstream = await fetch(responsesUrl, {
    method: "POST",
    headers: {
      Authorization: authorization,
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify(withOpenAiResponsesReasoning({
      model: routeModel,
      input: prompt,
      tools: [{ type: "image_generation", model: imageModel, size, quality, output_format: "png" }],
      tool_choice: { type: "image_generation" },
      stream: true,
    })),
  });

  if (!upstream.ok) {
    const detail = await upstream.text().catch(() => "");
    throw new Error(`GPT image request failed (${upstream.status}): ${detail.slice(0, 500)}`);
  }

  const text = await upstream.text();
  let currentEvent = "";
  let latestPartial = "";
  let latestFinal = "";
  let eventError = "";
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith("event: ")) {
      currentEvent = line.slice(7);
      continue;
    }
    if (!line.startsWith("data: ")) continue;
    let payload = null;
    try {
      payload = JSON.parse(line.slice(6));
    } catch {
      continue;
    }
    if (currentEvent === "response.image_generation_call.partial_image" && payload.partial_image_b64) {
      latestPartial = payload.partial_image_b64;
      continue;
    }
    if (["response.image_generation_call.completed", "response.completed", "response.failed"].includes(currentEvent)) {
      const image = extractImageBase64FromResponsesPayload(payload);
      if (image) latestFinal = image;
      const message = extractResponsesErrorMessage(payload);
      if (message) eventError = message;
    }
    if (currentEvent === "error") {
      const message = extractResponsesErrorMessage(payload);
      if (message) eventError = message;
    }
  }

  const selectedImage = latestFinal || latestPartial;
  if (!selectedImage) throw new Error(eventError || "GPT image response completed without image data");

  const imageBytes = Buffer.from(selectedImage, "base64");
  const extension = detectImageExtensionFromBuffer(imageBytes);
  const safeBase = sanitizeName(prompt.slice(0, 32)) || "gpt-image";
  const filename = `${Date.now()}-${safeBase}-${crypto.randomUUID().slice(0, 8)}.${extension}`;
  const filePath = path.join(outputDir, filename);
  await fs.mkdir(outputDir, { recursive: true });
  await fs.writeFile(filePath, imageBytes);
  return { filename, path: filePath, prompt, provider: "gpt-image", model: imageModel, routeModel, size, quality };
}

async function createRuntimeInfo(token) {
  const geminiWebProfileReady = await fileExists(path.join(geminiWebSessionDir, "Default", "Cookies"));
  const feishuShareProfileReady = await fileExists(feishuShareCookiePath);
  const wechatSessionStatus = await getWechatSessionStatus();
  const wechatProfileReady = wechatSessionStatus.hasProfile;
  const session = token ? activeSessions.get(token) : null;
  const uiPreferences = getUiPrefsForToken(token);
  uiPreferences.sceneId = normalizeSceneId(session?.sceneId ?? uiPreferences.sceneId);
  const activeTask = state.activeTask
    ? {
        id: state.activeTask.id,
        kind: state.activeTask.kind,
        status: state.activeTask.status,
        message: state.activeTask.message,
        startedAt: state.activeTask.startedAt,
        finishedAt: state.activeTask.finishedAt ?? null,
        error: state.activeTask.error ?? null,
        previewUrl: state.activeTask.previewUrl ?? null,
        qrcodePreviewUrl: state.activeTask.qrcodePreviewUrl ?? null,
        readyPreviewUrl: state.activeTask.readyPreviewUrl ?? null,
      }
    : null;

  return {
    activeTask,
    activeScene: uiPreferences.sceneId,
    uiPreferences,
    lockedScene: uiPreferences.sceneId,
    sessionDir,
    hasSession: true,
    wechatSession: wechatSessionStatus.ready ? "已就绪" : "未登录",
    wechatProfileReady,
    wechatSessionReady: wechatSessionStatus.ready,
    wechatSessionSavedAt: wechatSessionStatus.savedAt,
    wechatSessionLastRunId: wechatSessionStatus.lastRunId,
    geminiWebSessionDir,
    geminiWebProfileReady,
    feishuShareSessionDir,
    feishuShareProfileReady,
    browserChannel: process.env.WECHAT_MP_BROWSER_CHANNEL ?? "chrome",
    headless: ensureBool(process.env.WECHAT_MP_HEADLESS, false),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    openaiConfigured: hasUsableOpenAiKey(),
    openaiModel: process.env.OPENAI_MODEL || "gpt-5.5",
    openaiReasoningEffort: OPENAI_REASONING_EFFORT || "default",
    openaiBaseUrl: normalizeOpenAiBaseUrl(OPENAI_BASE_URL),
    gptImageConfigured: hasUsableOpenAiKey(),
    gptImageModel: process.env.OPENAI_IMAGE_MODEL || "gpt-image-2",
    gptImageRouteModel: process.env.OPENAI_IMAGE_ROUTE_MODEL || OPENAI_MODEL || "gpt-5.5",
    feishuWebhook: {
      publicUrl: buildAbsoluteUrl(FEISHU_WEBHOOK_PUBLIC_BASE_URL, FEISHU_WEBHOOK_PATH),
      validationMode: getFeishuWebhookValidationMode(),
      encryptKeyConfigured: Boolean(FEISHU_WEBHOOK_ENCRYPT_KEY),
      verificationTokenConfigured: Boolean(FEISHU_WEBHOOK_VERIFICATION_TOKEN),
    },
  };
}

app.use(express.json({ limit: "1mb", verify: captureRawJsonBody }));
app.use(canonicalizePublicPageHost);
app.use(setPublicStaticHeaders);
app.use(setAuthNoStoreHeaders);

// 认证中间件（在所有路由前挂载）
app.use(authMiddleware);

// ── 认证接口 ──────────────────────────────────────────────────
app.post("/api/auth/login", (req, res) => {
  const { username, password } = req.body ?? {};
  const sceneId = normalizeSceneId(req.body?.sceneId);
  if (username === UI_USERNAME && password === UI_PASSWORD) {
    const clientIp = getClientIp(req);
    // 踢掉所有来自不同 IP 的旧 session（同 IP 设备保留，如手机+电脑+平板）
    const kickedCount = kickSessionsFromOtherIp(clientIp);

    const token = generateToken();
    activeSessions.set(token, { expiresAt: Date.now() + TOKEN_EXPIRY_MS, ip: clientIp, username, sceneId });
    setUiPrefsForToken(token, { sceneId });
    // 根据请求协议动态设置 Secure 标志（HTTP 下不设置 Secure）
    const isSecure = req.secure || req.headers['x-forwarded-proto'] === 'https';
    const cookieFlags = isSecure ? 'SameSite=None; Secure' : 'SameSite=Lax';
    res.setHeader(
      "Set-Cookie",
      `${TOKEN_COOKIE}=${token}; Path=/; HttpOnly; ${cookieFlags}; Max-Age=${TOKEN_EXPIRY_MS / 1000}`,
    );
    return res.json({ ok: true, sceneId, kickedSessions: kickedCount });
  }
  res.status(401).json({ ok: false, error: "用户名或密码错误" });
});

app.post("/api/auth/logout", (req, res) => {
  const token = extractToken(req);
  if (token) {
    activeSessions.delete(token);
    uiPrefsByToken.delete(token); // 清理该 session 的 UI 偏好
  }
  res.setHeader("Set-Cookie", `${TOKEN_COOKIE}=; Path=/; HttpOnly; Max-Age=0`);
  res.json({ ok: true });
});

// 认证状态查询（公开接口，供前端判断是否需要展示登录 UI）
app.get("/api/state", async (req, res) => {
  const token = extractToken(req);
  const loggedIn = isValidToken(token);
  await getLegacyDefaultPrefs(); // 确保旧偏好已加载
  const runtimeInfo = await createRuntimeInfo(token).catch(() => ({}));
  const history = await listRunHistory(8).catch(() => []);
  res.json({
    code: 0,
    data: { loggedIn },
    ...runtimeInfo,
    history,
  });
});
// ─────────────────────────────────────────────────────────────

// ── /login → login.html 显式路由 ───────────────────
// express.static 不会自动将 /login 映射到 login.html，
// 而 SPA 兜底又排除了 /login，所以需要显式处理。
// 放在 static 中间件之前，确保优先匹配。
app.get("/api/v1/ui-preferences", async (req, res) => {
  try {
    const token = extractToken(req);
    const data = getUiPrefsForToken(token);
    res.json({ ok: true, data });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

app.post("/api/v1/ui-preferences", async (req, res) => {
  try {
    const token = extractToken(req);
    const session = token ? activeSessions.get(token) : null;
    const sceneId = String(req.body?.sceneId ?? "").trim();
    const lockedScene = normalizeSceneId(session?.sceneId);
    const data = setUiPrefsForToken(token, { sceneId: lockedScene });
    res.json({ ok: true, data });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

app.get("/api/v1/ai/memory", async (req, res) => {
  try {
    await ensureBaseDirs();
    const username = getUsernameForRequest(req);
    const scope = normalizeMemoryScope(req.query.scope);
    const data = await readAiMemory(username, scope);
    res.json({ ok: true, data });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

app.post("/api/v1/ai/memory", async (req, res) => {
  try {
    await ensureBaseDirs();
    const username = getUsernameForRequest(req);
    const scope = normalizeMemoryScope(req.body?.scope);
    const data = await writeAiMemory(username, scope, req.body?.messages);
    res.json({ ok: true, data });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

app.delete("/api/v1/ai/memory", async (req, res) => {
  try {
    await ensureBaseDirs();
    const username = getUsernameForRequest(req);
    const scope = normalizeMemoryScope(req.query.scope || req.body?.scope);
    const memoryPath = getAiMemoryPath(username, scope);
    await fs.rm(memoryPath, { force: true });
    res.json({ ok: true, data: { scope, messages: [] } });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

app.get("/api/v1/ai/document-intel", async (req, res) => {
  try {
    await ensureBaseDirs();
    const username = getUsernameForRequest(req);
    const key = ensureString(req.query.key);
    const data = key ? await readDocumentIntelRecord(username, key) : null;
    res.json({ ok: true, data });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

app.post("/api/v1/ai/document-intel", async (req, res) => {
  try {
    await ensureBaseDirs();
    const username = getUsernameForRequest(req);
    const data = await writeDocumentIntelRecord(username, req.body);
    res.json({ ok: true, data });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

function normalizeDocumentRefFromBody(body = {}) {
  const file = ensureObject(body.file, {});
  return {
    id: ensureString(body.fileId || file.id),
    name: ensureString(body.name || file.name || body.title),
    title: ensureString(body.title || file.title || file.name),
    url: ensureString(body.url || file.url),
  };
}

function extractJsonObjectFromText(text) {
  const raw = ensureString(text);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch {
      return null;
    }
  }
}

function fallbackDocumentRefinement(parsed, sourceText = "") {
  const compact = normalizeImportedText(sourceText).replace(/\s+/g, " ");
  const sentences = compact.split(/[。！？!?；;]/).map((item) => item.trim()).filter(Boolean);
  const title = decodePossiblyMojibakeFilename(parsed?.fileName || parsed?.title || "文档精炼");
  const highlights = sentences.slice(0, 5);
  const actionSeeds = buildSopSentencesFromText(sourceText).slice(0, 5);
  return {
    concise: {
      title: `${title} - 精简版`,
      summary: highlights.slice(0, 2).join("；") || compact.slice(0, 180) || "当前文件可读内容较少，请打开原文核对。",
      keyPoints: highlights.length ? highlights : ["当前文件内容较少，建议先核对原文。"],
    },
    execution: {
      title: `${title} - 执行版`,
      objective: "把文档内容转成可执行事项。",
      actions: (actionSeeds.length ? actionSeeds : highlights).slice(0, 5).map((text, index) => ({
        step: index + 1,
        action: text,
        owner: inferSopOwner(text, inferSopArea(sourceText)),
        output: "处理结果与记录",
      })),
      risks: ["如原文信息不足，先补充资料来源和负责人。"],
    },
    report: {
      title: `${title} - 汇报版`,
      background: highlights[0] || "根据所选档案文件生成。",
      findings: highlights.slice(1, 5),
      recommendation: actionSeeds[0] || "建议按执行版动作拆入任务看板。",
    },
  };
}

function normalizeDocumentRefinementPayload(value, parsed, sourceText) {
  const source = ensureObject(value, {});
  const fallback = fallbackDocumentRefinement(parsed, sourceText);
  return {
    concise: {
      ...fallback.concise,
      ...ensureObject(source.concise, {}),
      keyPoints: normalizeStringArray(source.concise?.keyPoints, fallback.concise.keyPoints),
    },
    execution: {
      ...fallback.execution,
      ...ensureObject(source.execution, {}),
      actions: ensureArray(source.execution?.actions).length ? ensureArray(source.execution.actions).slice(0, 8).map((item, index) => ({
        step: Number(item?.step || index + 1),
        action: ensureString(item?.action || item?.text),
        owner: ensureString(item?.owner, "待分配"),
        output: ensureString(item?.output || item?.deliverable),
      })).filter((item) => item.action) : fallback.execution.actions,
      risks: normalizeStringArray(source.execution?.risks, fallback.execution.risks),
    },
    report: {
      ...fallback.report,
      ...ensureObject(source.report, {}),
      findings: normalizeStringArray(source.report?.findings, fallback.report.findings),
    },
  };
}

async function generateDocumentRefinement({ fileRef, username, force = false }) {
  const resolved = resolveWorkspaceFileReference(fileRef);
  if (!resolved || !(await fileExists(resolved.localPath))) {
    throw createHttpError(404, "file not found");
  }

  const cacheKey = `document-refine:${resolved.id}:${resolved.url}`;
  if (!force) {
    const cached = await readDocumentIntelRecord(username, cacheKey);
    if (cached?.content) {
      try {
        const parsedContent = JSON.parse(cached.content);
        return { ...parsedContent, cached: true, cacheKey };
      } catch {
        // Fall through and regenerate if the old cache is not structured.
      }
    }
  }

  const parsed = await parseImportedFile(resolved.localPath, {
    title: fileRef.title || fileRef.name || path.parse(resolved.name).name,
    fileUrl: resolved.url,
  });
  const sourceText = normalizeImportedText(parsed.text || stripHtmlToText(parsed.html || ""));
  if (!sourceText) {
    throw createHttpError(400, "Unable to extract readable text from this file");
  }

  let refinement = null;
  if (hasUsableOpenAiKey()) {
    try {
      const content = await callOpenAiChatJson({
        messages: [
          {
            role: "system",
            content: [
              "你是运营档案精炼助手，只输出 JSON，不输出 Markdown。",
              "JSON schema: { concise: { title, summary, keyPoints: [] }, execution: { title, objective, actions: [{ step, action, owner, output }], risks: [] }, report: { title, background, findings: [], recommendation } }",
              "要求：简体中文；不要乱码；不要复述无用表头；把文件内容转成可执行、可汇报、可留存的三种版本。",
            ].join("\n"),
          },
          {
            role: "user",
            content: `[文件：${decodePossiblyMojibakeFilename(parsed.fileName || resolved.name)}]\n${sourceText.slice(0, 12000)}`,
          },
        ],
        temperature: 0.2,
        maxTokens: 2800,
      });
      refinement = extractJsonObjectFromText(content);
    } catch (error) {
      console.warn("[ai] document refine falling back to local summary:", error.message);
    }
  }

  const variants = normalizeDocumentRefinementPayload(refinement, parsed, sourceText);
  const payload = {
    file: {
      id: resolved.id,
      name: decodePossiblyMojibakeFilename(parsed.fileName || resolved.name),
      url: resolved.url,
      parser: parsed.parser || fileTypeFromName(resolved.name),
    },
    variants,
    model: refinement ? OPENAI_MODEL : "local-fallback",
    generatedAt: new Date().toISOString(),
    cached: false,
  };

  await writeDocumentIntelRecord(username, {
    key: cacheKey,
    title: payload.file.name,
    fileName: payload.file.name,
    model: payload.model,
    content: JSON.stringify(payload),
    status: "completed",
  });

  return { ...payload, cacheKey };
}

app.post("/api/v1/ai/document-refine", async (req, res) => {
  try {
    await ensureBaseDirs();
    const username = getUsernameForRequest(req);
    const fileRef = normalizeDocumentRefFromBody(req.body);
    const data = await generateDocumentRefinement({
      fileRef,
      username,
      force: Boolean(req.body?.force),
    });
    res.json({ ok: true, data });
  } catch (error) {
    res.status(error?.statusCode || 500).json({ ok: false, error: error.message });
  }
});

app.get("/login", (req, res) => {
  res.sendFile(path.join(distDir, "login.html"));
});

app.get("/favicon.ico", (req, res) => {
  res.status(204).end();
});

app.use("/logs", express.static(logsDir));
app.use("/uploads", express.static(uploadsDir));
app.use("/generated", express.static(generatedDir));
app.use(express.static(distDir));

app.get("/api/history/:id", async (req, res) => {
  const summary = await readRunSummary(req.params.id);
  if (!summary) {
    res.status(404).json({ error: "Run not found" });
    return;
  }

  res.json(summary);
});

app.get("/api/feishu/share-login/:id/preview", async (req, res) => {
  try {
    const runName = path.basename(String(req.params.id || "").trim());
    if (!runName) {
      res.status(400).json({ ok: false, error: "task id is required" });
      return;
    }

    const requestedName = path.basename(String(req.query.file || "").trim());
    const candidates = [
      requestedName,
      "feishu-share-login-start.png",
      "feishu-share-login-ready.png",
      "feishu-share-login-timeout.png",
    ].filter(Boolean);

    const runDir = path.join(logsDir, runName);
    const normalizedRunDir = path.resolve(runDir);
    for (const fileName of candidates) {
      const targetPath = path.join(runDir, fileName);
      const normalized = path.resolve(targetPath);
      if (!normalized.startsWith(normalizedRunDir + path.sep)) {
        continue;
      }
      if (await fileExists(normalized)) {
        res.setHeader("Content-Type", "image/png");
        res.setHeader("Cache-Control", "no-store");
        res.sendFile(normalized);
        return;
      }
    }

    const entries = await fs.readdir(runDir, { withFileTypes: true }).catch(() => []);
    const imageEntries = [];
    for (const entry of entries) {
      if (!entry.isFile() || !/\.(png|jpe?g|webp)$/i.test(entry.name)) continue;
      const targetPath = path.join(runDir, entry.name);
      const normalized = path.resolve(targetPath);
      if (!normalized.startsWith(normalizedRunDir + path.sep)) continue;
      const stat = await fs.stat(normalized).catch(() => null);
      if (stat) imageEntries.push({ path: normalized, name: entry.name, mtimeMs: stat.mtimeMs });
    }

    const latest = imageEntries.sort((a, b) => b.mtimeMs - a.mtimeMs)[0];
    if (latest) {
      const ext = path.extname(latest.name).toLowerCase();
      const contentType = ext === ".jpg" || ext === ".jpeg" ? "image/jpeg" : ext === ".webp" ? "image/webp" : "image/png";
      res.setHeader("Content-Type", contentType);
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("X-Feishu-Preview-Fallback", latest.name);
      res.sendFile(latest.path);
      return;
    }

    res.status(404).json({ ok: false, error: "Feishu login preview image not found yet" });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

app.get("/api/topic-templates", async (req, res) => {
  res.json({
    ok: true,
    templates: topicTemplates,
  });
});

app.get("/api/templates", async (req, res) => {
  res.json({
    ok: true,
    templates: topicTemplates,
  });
});

app.get("/api/history", async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 20, 100);
  const runs = await listRunHistory(limit);
  res.json({ ok: true, runs });
});

async function handleWechatLoginRequest(req, res) {
  try {
    const runningLoginTask = ['login', 'wechat-login'].includes(state.activeTask?.kind) && state.activeTask?.status === "running"
      ? attachWechatLoginPreviewUrls(state.activeTask)
      : null;
    if (runningLoginTask) {
      res.status(202).json({
        ok: true,
        task: runningLoginTask,
        previewUrl: runningLoginTask.previewUrl,
        qrcodePreviewUrl: runningLoginTask.qrcodePreviewUrl,
        readyPreviewUrl: runningLoginTask.readyPreviewUrl,
        message: "WeChat login task is already running. Reconnected to the existing QR preview.",
      });
      return;
    }

    const task = await startAutomation("login", async (runDir) => {
      const result = {
        command: "init-login",
        runDir,
        sessionDir,
        loginMode: "wechat-web-api",
        ok: false,
        qrcodePreviewUrl: buildRunLogFileUrl(runDir, "login-qrcode.png"),
        previewUrl: buildRunLogFileUrl(runDir, "login-qrcode.png"),
        readyPreviewUrl: null,
      };

      try {
        const login = await initWechatWebLogin({
          runDir,
          sessionPath: wechatWebSessionPath,
          timeoutMs: 10 * 60 * 1000,
        });
        result.ok = true;
        result.login = {
          tokenCaptured: Boolean(login?.token),
          savedAt: login?.savedAt,
          cookieNames: login?.cookieNames ?? [],
        };
        await writeWechatSessionMarker({
          lastRunId: path.basename(runDir),
          savedBy: "wechat-web-api",
          tokenCaptured: Boolean(login?.token),
        });
        await writeRunMeta(runDir, result);
        return result;
      } catch (error) {
        result.error = {
          message: error instanceof Error ? error.message : String(error),
          stack: error instanceof Error ? error.stack : null,
        };
        await writeRunMeta(runDir, result);
        throw error;
      }
    });

    attachWechatLoginPreviewUrls(task);
    res.status(202).json({
      ok: true,
      task,
      previewUrl: task.previewUrl,
      qrcodePreviewUrl: task.qrcodePreviewUrl,
      readyPreviewUrl: task.readyPreviewUrl,
      message: "WeChat login task started. Scan the QR code in the preview image.",
    });
  } catch (error) {
    res.status(error.statusCode ?? 500).json({ ok: false, error: error.message });
  }
}

app.post("/api/login", handleWechatLoginRequest);
app.post("/api/wechat-login", handleWechatLoginRequest);

app.post("/api/gemini-web-login", async (req, res) => {
  try {
    const task = await runAutomation("gemini-web-login", async (runDir) => {
      const { context, page, userDataDir, channel, headless } = await launchGeminiContext({
        userDataDir: geminiWebSessionDir,
        headless: false,
      });

      const result = {
        command: "gemini-web-login",
        runDir,
        sessionDir: userDataDir,
        channel,
        headless,
        ok: false,
      };

      try {
        const login = await initGeminiWebLogin(page, runDir, 10 * 60 * 1000);
        result.ok = true;
        result.login = login;
        await writeRunMeta(runDir, result);
        return result;
      } catch (error) {
        result.error = {
          message: error instanceof Error ? error.message : String(error),
          stack: error instanceof Error ? error.stack : null,
        };
        await writeRunMeta(runDir, result);
        throw error;
      } finally {
        await context.close();
      }
    });

    res.json({ ok: true, task });
  } catch (error) {
    res.status(error.statusCode ?? 500).json({ ok: false, error: error.message });
  }
});

app.post("/api/v1/wechat/crawl", async (req, res) => {
  try {
    const keyword = ensureString(req.body?.keyword);
    if (!keyword) {
      return res.status(400).json({
        ok: false,
        error: "公众号文章抓取需要提供关键词",
      });
    }

    const task = await runAutomation("wechat-crawl", async (runDir) => {
      const webSession = await readWechatWebSession(wechatWebSessionPath);
      let context = null;
      let page = null;
      let userDataDir = sessionDir;
      let channel = "wechat-web-api";
      let headless = true;

      if (!hasUsableWechatWebSession(webSession)) {
        const launched = await launchWechatContext({
          userDataDir: sessionDir,
          headless: true,
        });
        context = launched.context;
        page = launched.page;
        userDataDir = launched.userDataDir;
        channel = launched.channel;
        headless = launched.headless;
      }

      const result = {
        command: "wechat-crawl",
        runDir,
        sessionDir: userDataDir,
        channel,
        headless,
        loginMode: hasUsableWechatWebSession(webSession) ? "wechat-web-api" : "playwright-profile",
        ok: false,
        keyword,
      };

      try {
        const crawl = await crawlWechatOfficialAccount(page, runDir, {
          webSession: hasUsableWechatWebSession(webSession) ? webSession : null,
          keyword,
          selectedFakeid: req.body?.selectedFakeid,
          accountLimit: req.body?.accountLimit,
          articleLimit: req.body?.articleLimit,
          includeContent: ensureBool(req.body?.includeContent, false),
        });

        const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
        const baseName = sanitizeName(crawl.selectedAccount?.nickname || crawl.keyword || "wechat-crawl") || "wechat-crawl";
        const exportName = `${timestamp}-${baseName}.json`;
        const exportPath = path.join(generatedDir, exportName);
        const exportPayload = {
          exportedAt: new Date().toISOString(),
          source: "wechat-mp-rpa",
          ...crawl,
        };

        await fs.writeFile(exportPath, `${JSON.stringify(exportPayload, null, 2)}\n`, "utf8");

        result.ok = true;
        result.crawl = crawl;
        result.export = {
          fileName: exportName,
          path: exportPath,
          url: `/generated/${encodeURIComponent(exportName)}`,
        };
        await writeRunMeta(runDir, result);
        return result;
      } catch (error) {
        result.error = {
          message: error instanceof Error ? error.message : String(error),
          stack: error instanceof Error ? error.stack : null,
        };
        await writeRunMeta(runDir, result);
        throw error;
      } finally {
        await context?.close().catch(() => {});
      }
    });

    const payload = task.result ?? {};
    res.json({
      ok: true,
      task,
      data: {
        keyword: payload.crawl?.keyword ?? "",
        accounts: payload.crawl?.accounts ?? [],
        selectedFakeid: payload.crawl?.selectedFakeid ?? "",
        selectedAccount: payload.crawl?.selectedAccount ?? null,
        articles: payload.crawl?.articles ?? [],
        export: payload.export ?? null,
      },
    });
  } catch (error) {
    if (error.statusCode === 428) {
      await clearWechatSessionMarker();
    }
    res.status(error.statusCode ?? 500).json({ ok: false, error: error.message });
  }
});

app.get("/api/feishu/share-session", async (req, res) => {
  try {
    const data = await getFeishuShareSessionStatus({
      verifyLive: req.query?.verify !== "0",
      url: typeof req.query?.url === "string" && req.query.url.trim() ? req.query.url.trim() : FEISHU_SHARE_HOME_URL,
    });
    res.json({ ok: true, data });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

app.post("/api/feishu/share-login", async (req, res) => {
  try {
    const entryUrl = String(req.body?.url ?? FEISHU_SHARE_HOME_URL).trim() || FEISHU_SHARE_HOME_URL;
    const timeoutMs = Math.max(30_000, Number(req.body?.timeoutMs ?? 10 * 60 * 1000));
    const loginMode = String(req.body?.mode ?? process.env.FEISHU_SHARE_LOGIN_MODE ?? "qr").trim().toLowerCase();
    const interactive = loginMode === "interactive";
    const task = await startAutomation("feishu-share-login", async (runDir) => {
      const runName = path.basename(runDir);
      const downloadsPath = path.join(feishuImportDir, `login-${path.basename(runDir)}`);
      const result = {
        command: "feishu-share-login",
        runDir,
        entryUrl,
        sessionDir: feishuShareSessionDir,
        channel: process.env.FEISHU_SHARE_BROWSER_CHANNEL ?? "chrome",
        headless: !interactive,
        loginMode: interactive ? "interactive" : "qr",
        previewUrl: buildRunLogFileUrl(runName, "feishu-share-login-start.png"),
        readyPreviewUrl: buildRunLogFileUrl(runName, "feishu-share-login-ready.png"),
        timeoutPreviewUrl: buildRunLogFileUrl(runName, "feishu-share-login-timeout.png"),
        ok: false,
      };

      try {
        const { context, page, userDataDir, channel, headless } = await launchFeishuShareContext({
          userDataDir: feishuShareSessionDir,
          headless: !interactive,
          acceptDownloads: true,
          downloadsPath,
        });
        result.sessionDir = userDataDir;
        result.channel = channel;
        result.headless = headless;
        await writeRunMeta(runDir, result);

        try {
          const login = await initFeishuShareLogin(page, runDir, timeoutMs, entryUrl, {
            interactive,
          });
          result.ok = true;
          result.login = login;
          result.session = {
            hasProfile: true,
            ready: true,
            currentUrl: login.currentUrl || entryUrl,
            title: login.title || "",
            message: "Feishu share-drive session is ready.",
          };
          await writeRunMeta(runDir, result);
          return result;
        } catch (error) {
          result.error = {
            message: error instanceof Error ? error.message : String(error),
            stack: error instanceof Error ? error.stack : null,
          };
          await writeRunMeta(runDir, result);
          throw error;
        } finally {
          await context.close().catch(() => {});
        }
      } catch (error) {
        result.error = {
          message: error instanceof Error ? error.message : String(error),
          stack: error instanceof Error ? error.stack : null,
        };
        await writeRunMeta(runDir, result);
        throw error;
      }
    });

    res.json({
      ok: true,
      task: {
        ...task,
        loginMode: interactive ? "interactive" : "qr",
        previewUrl: buildRunLogFileUrl(task.id, "feishu-share-login-start.png"),
        readyPreviewUrl: buildRunLogFileUrl(task.id, "feishu-share-login-ready.png"),
        timeoutPreviewUrl: buildRunLogFileUrl(task.id, "feishu-share-login-timeout.png"),
      },
    });
  } catch (error) {
    res.status(error.statusCode ?? 500).json({ ok: false, error: error.message });
  }
});

async function handleGptImageRequest(req, res) {
  try {
    const prompt = String(req.body?.prompt ?? "").trim();
    if (!prompt) {
      res.status(400).json({ ok: false, error: "prompt is required" });
      return;
    }

    const task = await runAutomation("gpt-image", async (runDir) => {
      const result = {
        command: "gpt-image",
        runDir,
        ok: false,
      };

      try {
        const image = await generateGptImage({
          prompt,
          size: req.body?.size?.trim() || imageSizeFromAspectRatio(req.body?.aspectRatio?.trim() || "9:16"),
          quality: req.body?.quality?.trim() || "high",
          outputDir: generatedDir,
        });
        result.ok = true;
        result.image = image;
        await writeRunMeta(runDir, result);
        return image;
      } catch (error) {
        result.error = {
          message: error instanceof Error ? error.message : String(error),
          stack: error instanceof Error ? error.stack : null,
        };
        await writeRunMeta(runDir, result);
        throw error;
      }
    });

    res.json({
      ok: true,
      task,
      image: {
        ...task.result,
        url: `/generated/${task.result.filename}`,
      },
    });
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

app.post("/api/gpt-image", handleGptImageRequest);
app.post("/api/gemini-image", handleGptImageRequest);

async function handleComposeArticleRequest(req, res) {
  try {
    const request = buildComposeRequest(req.body);
    if (!request.theme) {
      res.status(400).json({ ok: false, error: "theme is required" });
      return;
    }
    if (request.contentType === "commodity-analysis" && !request.commodity) {
      res.status(400).json({ ok: false, error: "commodity is required" });
      return;
    }

    const task = await runAutomation("compose-article", async (runDir) => {
      const result = {
        command: "compose-article",
        runDir,
        ok: false,
        request: {
          contentType: request.contentType,
          theme: request.theme,
          audience: request.audience,
          tone: request.tone,
          length: request.length,
          angle: request.angle,
          sourceRequirement: request.sourceRequirement,
          factRequirement: request.factRequirement,
          riskLevel: request.riskLevel,
          needsLatestNews: request.needsLatestNews,
          needsFundamentalFramework: request.needsFundamentalFramework,
          commodity: request.commodity,
          commodityTimeRange: request.commodityTimeRange,
          commodityStyle: request.commodityStyle,
          commodityUseCase: request.commodityUseCase,
          autoGenerateCover: request.autoGenerateCover,
          imageProvider: request.imageProvider,
        },
      };

      try {
        const researchBrief = await buildComposeResearchBrief(request);
        if (researchBrief) {
          result.researchBrief = researchBrief;
        }

        const article = await composeArticlePackage({
          contentType: request.contentType,
          theme: request.theme,
          audience: request.audience,
          tone: request.tone,
          length: request.length,
          angle: request.angle,
          notes: request.notes,
          sourceRequirement: request.sourceRequirement,
          factRequirement: request.factRequirement,
          riskLevel: request.riskLevel,
          needsFundamentalFramework: request.needsFundamentalFramework,
          generateLayoutReady: request.generateLayoutReady,
          researchBrief: researchBrief?.text || "",
          baseUrl: request.baseUrl || undefined,
          apiKey: request.apiKey || undefined,
          model: request.model || undefined,
          reasoningEffort: OPENAI_REASONING_EFFORT,
        });
        article.researchBrief = researchBrief;

        let image = null;
        let imageError = null;
        if (request.autoGenerateCover) {
          try {
            image = await generateCoverViaProvider(
              {
                provider: request.imageProvider === "api" ? "api" : "web",
                prompt: article.coverPrompt,
                apiKey: request.geminiApiKey,
                model: request.geminiModel,
                aspectRatio: request.geminiAspectRatio,
              },
              runDir,
            );
          } catch (error) {
            imageError = error instanceof Error ? error.message : String(error);
          }
        }

        result.ok = true;
        result.article = article;
        if (image) {
          result.image = image;
        }
        if (imageError) {
          result.imageError = imageError;
        }
        await writeRunMeta(runDir, result);
        return { article, image, imageError };
      } catch (error) {
        result.error = {
          message: error instanceof Error ? error.message : String(error),
          stack: error instanceof Error ? error.stack : null,
        };
        await writeRunMeta(runDir, result);
        throw error;
      }
    });

    res.json({
      ok: true,
      task,
      title: task.result.article?.title,
      digest: task.result.article?.digest,
      content: task.result.article?.markdown,
      geminiPrompt: task.result.article?.coverPrompt,
      theme: task.result.article?.sourceTheme,
      model: task.result.article?.model,
      keywords: task.result.article?.keywords ?? [],
      article: task.result.article,
      contentType: task.result.article?.contentType || request.contentType,
      researchBrief: task.result.article?.researchBrief || null,
      image: task.result.image
        ? {
            ...task.result.image,
            url: `/generated/${task.result.image.filename}`,
          }
        : null,
      imageError: task.result.imageError ?? null,
    });
  } catch (error) {
    res.status(error.statusCode ?? 500).json({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

app.post("/api/compose-article", handleComposeArticleRequest);
app.post("/api/compose", handleComposeArticleRequest);
app.get("/api/new-media/hotspots", handleNewMediaHotspots);
app.post("/api/new-media/hotspots", express.json({ limit: "256kb" }), handleNewMediaHotspots);

app.post(
  "/api/publish",
  upload.fields([
    { name: "coverImage", maxCount: 1 },
    { name: "contentFile", maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      const article = await buildArticleFromRequest(req);
      const task = await runAutomation("publish", async (runDir) => {
        const { context, page, userDataDir, channel, headless } = await launchWechatContext({
          userDataDir: sessionDir,
          headless: false,
        });

        const result = {
          command: "publish",
          runDir,
          sessionDir: userDataDir,
          channel,
          headless,
          ok: false,
          article: {
            title: article.title,
            coverImagePath: article.coverImagePath,
            contentPath: article.contentPath,
          },
        };

        try {
          const publish = await publishArticle(page, article, runDir);
          result.ok = true;
          result.publish = publish;
          await writeRunMeta(runDir, result);
          return result;
        } catch (error) {
          result.error = {
            message: error instanceof Error ? error.message : String(error),
            stack: error instanceof Error ? error.stack : null,
          };
          await writeRunMeta(runDir, result);
          throw error;
        } finally {
          await context.close();
        }
      });

      res.json({ ok: true, task });
    } catch (error) {
      res.status(error.statusCode ?? 500).json({ ok: false, error: error.message });
    }
  },
);

// ── 文件列表接口 ────────────────────────────────────────────────
// 扫描 workspace/uploads 和 workspace/generated 目录
const FILE_SCAN_DIRS = [uploadsDir, generatedDir];

const FILE_TYPE_MAP = {
  ".png": "image", ".jpg": "image", ".jpeg": "image", ".gif": "image",
  ".webp": "image", ".svg": "image", ".bmp": "image",
  ".pdf": "pdf",
  ".doc": "document", ".docx": "document", ".wps": "document",
  ".xls": "spreadsheet", ".xlsx": "spreadsheet", ".xlsm": "spreadsheet", ".csv": "spreadsheet",
  ".ppt": "presentation", ".pptx": "presentation",
  ".md": "markdown", ".txt": "text", ".json": "json",
  ".html": "html", ".htm": "html", ".css": "css",
  ".js": "code", ".mjs": "code", ".ts": "code",
};

function fileTypeFromName(name) {
  const ext = path.extname(name).toLowerCase();
  return FILE_TYPE_MAP[ext] ?? "other";
}

function splitLooseStringList(value) {
  if (Array.isArray(value)) {
    return value
      .flatMap((item) => splitLooseStringList(item))
      .filter(Boolean);
  }
  return ensureString(value)
    .split(/[,\n，、;；|]/)
    .map((item) => ensureString(item))
    .filter(Boolean);
}

function normalizeFileMetadata(value = {}) {
  const source = ensureObject(value, {});
  const moduleValue = ensureString(source.module, "archive") || "archive";
  return {
    module: moduleValue,
    relatedObjectType: ensureString(source.relatedObjectType),
    relatedObjectId: ensureString(source.relatedObjectId),
    tags: [...new Set(splitLooseStringList(source.tags))],
    notes: ensureString(source.notes),
    updatedAt: ensureString(source.updatedAt),
  };
}

async function readFileMetadataStore() {
  try {
    const parsed = JSON.parse(await fs.readFile(fileMetadataPath, "utf8"));
    const items = ensureObject(parsed?.items, {});
    return Object.fromEntries(
      Object.entries(items).map(([fileId, metadata]) => [fileId, normalizeFileMetadata(metadata)])
    );
  } catch {
    return {};
  }
}

async function writeFileMetadataStore(items = {}) {
  await fs.mkdir(path.dirname(fileMetadataPath), { recursive: true });
  const payload = {
    version: 1,
    updatedAt: new Date().toISOString(),
    items,
  };
  await fs.writeFile(fileMetadataPath, JSON.stringify(payload, null, 2), "utf8");
  return payload;
}

function mergeFileMetadata(file, metadataStore = {}) {
  const metadata = normalizeFileMetadata(metadataStore[file.id] ?? {});
  return {
    ...file,
    module: metadata.module,
    relatedObjectType: metadata.relatedObjectType,
    relatedObjectId: metadata.relatedObjectId,
    tags: [...new Set([...(metadata.tags || []), file.type, file.dir].filter(Boolean))],
    archiveMetadata: metadata,
  };
}

async function scanFiles(limit = 100) {
  const allFiles = [];
  const metadataStore = await readFileMetadataStore();
  for (const dir of FILE_SCAN_DIRS) {
    try {
      const entries = await fs.readdir(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isFile()) continue;
        const filePath = path.join(dir, entry.name);
        try {
          const stat = await fs.stat(filePath);
          const file = {
            id: `${path.basename(dir)}:${entry.name}`,
            name: entry.name,
            dir: path.basename(dir),        // "uploads" | "generated"
            type: fileTypeFromName(entry.name),
            size: stat.size,
            mtime: stat.mtimeMs,
            url: `/${path.basename(dir)}/${encodeURIComponent(entry.name)}`,
          };
          allFiles.push(mergeFileMetadata(file, metadataStore));
        } catch { /* skip */ }
      }
    } catch { /* dir may not exist yet */ }
  }
  // 按修改时间倒序
  allFiles.sort((a, b) => b.mtime - a.mtime);
  return allFiles.slice(0, limit);
}

function buildWorkspaceFileEntry(dirName, fileName, stat) {
  const file = {
    id: `${dirName}:${fileName}`,
    name: fileName,
    dir: dirName,
    type: fileTypeFromName(fileName),
    size: stat.size,
    mtime: stat.mtimeMs,
    url: `/${dirName}/${encodeURIComponent(fileName)}`,
  };
  return mergeFileMetadata(file, {});
}

function buildWorkspaceUploadUrl(filePath) {
  const resolvedPath = path.resolve(filePath);
  const uploadsRoot = path.resolve(uploadsDir);
  if (resolvedPath === uploadsRoot || resolvedPath.startsWith(`${uploadsRoot}${path.sep}`)) {
    const relativePath = path.relative(uploadsRoot, resolvedPath);
    const urlPath = relativePath.split(path.sep).map((segment) => encodeURIComponent(segment)).join("/");
    return `/uploads/${urlPath}`;
  }
  return "";
}

function resolveWorkspaceUploadPath(fileUrl) {
  const normalizedUrl = ensureString(fileUrl).trim().replace(/\\/g, "/");
  if (!/^\/uploads\//i.test(normalizedUrl)) {
    return "";
  }
  const relativePath = normalizedUrl
    .replace(/^\/uploads\//i, "")
    .split("/")
    .filter(Boolean)
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    })
    .join(path.sep);
  return relativePath ? path.resolve(uploadsDir, relativePath) : path.resolve(uploadsDir);
}

function resolveWorkspaceServedFilePath(fileUrl) {
  let normalizedUrl = ensureString(fileUrl).trim();
  if (!normalizedUrl) {
    return "";
  }

  if (/^https?:\/\//i.test(normalizedUrl)) {
    try {
      const parsed = new URL(normalizedUrl);
      normalizedUrl = parsed.pathname || "";
    } catch {
      return "";
    }
  }

  normalizedUrl = normalizedUrl.replace(/\\/g, "/");
  if (!normalizedUrl.startsWith("/")) {
    normalizedUrl = `/${normalizedUrl}`;
  }

  const matchedRoot = /^\/uploads\//i.test(normalizedUrl)
    ? { prefix: "/uploads/", root: uploadsDir }
    : /^\/generated\//i.test(normalizedUrl)
      ? { prefix: "/generated/", root: generatedDir }
      : null;

  if (!matchedRoot) {
    return "";
  }

  const relativePath = normalizedUrl
    .replace(new RegExp(`^${matchedRoot.prefix}`, "i"), "")
    .split("/")
    .filter(Boolean)
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    })
    .join(path.sep);
  if (!relativePath) {
    return "";
  }

  const resolvedPath = path.resolve(matchedRoot.root, relativePath);
  return isPathWithin(matchedRoot.root, resolvedPath) ? resolvedPath : "";
}

function isPathWithin(rootPath, candidatePath) {
  const resolvedRoot = path.resolve(rootPath);
  const resolvedCandidate = path.resolve(candidatePath);
  return resolvedCandidate === resolvedRoot || resolvedCandidate.startsWith(`${resolvedRoot}${path.sep}`);
}

function deriveFeishuImportCleanupRoot(candidatePath) {
  const normalizedPath = ensureString(candidatePath).trim();
  if (!normalizedPath) {
    return "";
  }
  const importRoot = path.resolve(feishuImportDir);
  const resolvedCandidate = path.resolve(normalizedPath);
  if (!isPathWithin(importRoot, resolvedCandidate) || resolvedCandidate === importRoot) {
    return "";
  }
  const relativePath = path.relative(importRoot, resolvedCandidate);
  const topLevelSegment = relativePath.split(path.sep).find(Boolean);
  return topLevelSegment ? path.join(importRoot, topLevelSegment) : "";
}

async function cleanupFeishuDocImportedArtifacts(content) {
  const importSource = content?.importSource ?? {};
  const cleanupCandidates = [
    ensureString(importSource.cleanupRoot),
    ensureString(importSource.localPath),
    resolveWorkspaceUploadPath(importSource.fileUrl),
  ].filter(Boolean);

  if (!cleanupCandidates.length) {
    return;
  }

  const cleanupRoots = new Set();
  const cleanupFiles = new Set();
  for (const candidate of cleanupCandidates) {
    const cleanupRoot = deriveFeishuImportCleanupRoot(candidate);
    if (cleanupRoot) {
      cleanupRoots.add(cleanupRoot);
      continue;
    }

    const resolvedCandidate = path.resolve(candidate);
    if (isPathWithin(uploadsDir, resolvedCandidate)) {
      cleanupFiles.add(resolvedCandidate);
    }
  }

  for (const cleanupRoot of cleanupRoots) {
    await fs.rm(cleanupRoot, { recursive: true, force: true });
  }

  for (const cleanupFile of cleanupFiles) {
    await fs.rm(cleanupFile, { force: true });
  }
}

async function moveWorkspaceUpload(file) {
  const originalName = decodePossiblyMojibakeFilename(file.originalname || file.filename || "file");
  const parsed = path.parse(originalName || "file");
  const baseName = sanitizeName(parsed.name) || "file";
  const ext = parsed.ext || path.extname(originalName || "") || ".bin";
  const nextName = `${Date.now()}-${baseName}-${crypto.randomUUID().slice(0, 8)}${ext}`;
  const destination = path.join(uploadsDir, nextName);
  await fs.rename(file.path, destination);
  return destination;
}

async function handleListFiles(req, res) {
  try {
    const limit = Math.min(Number(req.query.limit) || 100, 500);
    const typeFilter = req.query.type?.trim() || "";
    const moduleFilter = req.query.module?.trim() || "";
    const tagFilter = req.query.tag?.trim() || "";
    let files = await scanFiles(limit);
    if (typeFilter) {
      files = files.filter(f => f.type === typeFilter);
    }
    if (moduleFilter) {
      files = files.filter(f => ensureString(f.module) === moduleFilter);
    }
    if (tagFilter) {
      files = files.filter(f => Array.isArray(f.tags) && f.tags.includes(tagFilter));
    }
    const archivePayload = await readArchiveIndex();
    const archiveByFileId = new Map(archivePayload.items.map((item) => [item.fileId, item]));
    files = files.map((file) => {
      const indexed = archiveByFileId.get(file.id);
      if (!indexed) return file;
      return {
        ...file,
        summary: indexed.summary,
        archiveSummary: indexed.summary,
        keywords: indexed.keywords,
        indexStatus: indexed.indexStatus,
        indexedAt: indexed.indexedAt,
      };
    });
    res.json({ ok: true, data: files, files });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
}

async function handleUploadFiles(req, res) {
  const incomingFiles = Array.isArray(req.files) ? req.files : [];
  if (incomingFiles.length === 0) {
    return res.status(400).json({ ok: false, error: "No files uploaded" });
  }

  const storedPaths = [];
  try {
    const uploaded = [];
    const metadataStore = await readFileMetadataStore();
    const uploadMetadata = normalizeFileMetadata({
      module: req.body?.module || req.body?.archive_module || "archive",
      relatedObjectType: req.body?.related_object_type || req.body?.relatedObjectType || "",
      relatedObjectId: req.body?.related_object_id || req.body?.relatedObjectId || "",
      tags: req.body?.tags || req.body?.archive_tags || "",
      notes: req.body?.notes || "",
    });
    for (const file of incomingFiles) {
      const destination = await moveWorkspaceUpload(file);
      storedPaths.push(destination);
      const stat = await fs.stat(destination);
      const entry = buildWorkspaceFileEntry("uploads", path.basename(destination), stat);
      metadataStore[entry.id] = { ...uploadMetadata, updatedAt: new Date().toISOString() };
      uploaded.push(mergeFileMetadata(entry, metadataStore));
    }
    await writeFileMetadataStore(metadataStore);
    res.json({
      ok: true,
      sceneId: req.body?.scene_id ?? null,
      count: uploaded.length,
      data: uploaded,
      files: uploaded,
    });
  } catch (error) {
    await Promise.all([
      ...incomingFiles.map((file) => fs.unlink(file.path).catch(() => {})),
      ...storedPaths.map((targetPath) => fs.unlink(targetPath).catch(() => {})),
    ]);
    res.status(500).json({ ok: false, error: error.message });
  }
}

async function handleDeleteFile(req, res) {
  try {
    const [dirName, ...nameParts] = req.params.id.split(":");
    const fileName = nameParts.join(":");
    if (!dirName || !fileName) {
      return res.status(400).json({ ok: false, error: "Invalid file id" });
    }
    const safeDir = path.resolve(projectRoot, "workspace", dirName);
    if (![uploadsDir, generatedDir].map(d => path.resolve(d)).includes(safeDir)) {
      return res.status(403).json({ ok: false, error: "Forbidden directory" });
    }
    const target = path.join(safeDir, fileName);
    // 防止路径穿越
    if (!target.startsWith(safeDir + path.sep)) {
      return res.status(403).json({ ok: false, error: "Path traversal blocked" });
    }
    await fs.unlink(target);
    const metadataStore = await readFileMetadataStore();
    delete metadataStore[req.params.id];
    await writeFileMetadataStore(metadataStore);
    res.json({ ok: true });
  } catch (error) {
    if (error.code === "ENOENT") {
      return res.status(404).json({ ok: false, error: "File not found" });
    }
    res.status(500).json({ ok: false, error: error.message });
  }
}

async function handleOpenWorkspaceFile(req, res) {
  const targetPath = resolveWorkspaceServedFilePath(req.query.url || req.query.path || "");
  const forceDownload = ensureString(req.query.download || req.query.disposition).toLowerCase();
  if (!targetPath) {
    return res.status(400).json({ ok: false, error: "Invalid workspace file url" });
  }

  try {
    const stat = await fs.stat(targetPath);
    if (!stat.isFile()) {
      return res.status(404).json({ ok: false, error: "File not found" });
    }
    const fileName = path.basename(targetPath);
    res.setHeader("Cache-Control", "private, max-age=300");
    const disposition = ["1", "true", "download", "attachment"].includes(forceDownload) ? "attachment" : "inline";
    res.setHeader("Content-Disposition", `${disposition}; filename*=UTF-8''${encodeURIComponent(fileName)}`);
    return res.sendFile(targetPath);
  } catch (error) {
    if (error.code === "ENOENT") {
      return res.status(404).json({ ok: false, error: "File not found" });
    }
    return res.status(500).json({ ok: false, error: error.message });
  }
}

function buildWorkspaceServedUrl(targetPath) {
  const resolvedPath = path.resolve(targetPath);
  const roots = [
    { root: uploadsDir, prefix: "/uploads/" },
    { root: generatedDir, prefix: "/generated/" },
  ];
  for (const item of roots) {
    const resolvedRoot = path.resolve(item.root);
    if (resolvedPath === resolvedRoot || resolvedPath.startsWith(`${resolvedRoot}${path.sep}`)) {
      const relativePath = path.relative(resolvedRoot, resolvedPath);
      const urlPath = relativePath.split(path.sep).map((segment) => encodeURIComponent(segment)).join("/");
      return `${item.prefix}${urlPath}`;
    }
  }
  return "";
}

function sanitizeHtmlForWorkspaceViewer(html) {
  return ensureString(html)
    .replace(/<!doctype[\s\S]*?>/gi, "")
    .replace(/<html[\s\S]*?>/gi, "")
    .replace(/<\/html>/gi, "")
    .replace(/<head[\s\S]*?<\/head>/gi, "")
    .replace(/<body[^>]*>/gi, "")
    .replace(/<\/body>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, "")
    .replace(/<object[\s\S]*?<\/object>/gi, "")
    .replace(/<embed[\s\S]*?>/gi, "")
    .replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, "")
    .replace(/\son[a-z]+\s*=\s*'[^']*'/gi, "")
    .replace(/\shref\s*=\s*(['"])\s*javascript:[\s\S]*?\1/gi, " href=\"#\"")
    .trim();
}

function isNoisyArchiveLine(line) {
  const normalized = ensureString(line).trim();
  if (!normalized) return true;
  if (/^[\d.、\-\s]*$/.test(normalized)) return true;
  if (/^[□☐✓✔]+$/.test(normalized)) return true;
  return /^(上传|上传本地文件|添加|添加云文档的快捷方式|模板库|选择模板快速新建|名称|所有者|修改时间|描述|暂无描述|分享|协作者|返回主页|阅读提示|Local Archive Reader)$/i.test(normalized);
}

function extractCleanArchiveLines(text = "") {
  const lines = normalizeImportedText(text)
    .split(/\r?\n+/)
    .map((line) => line.replace(/[□☐✓✔]/g, "").replace(/\s+/g, " ").trim())
    .filter((line) => !isNoisyArchiveLine(line));
  const seen = new Set();
  return lines.filter((line) => {
    const key = line.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function buildCleanArchiveCardsHtml(text = "", title = "") {
  const lines = extractCleanArchiveLines(text);
  const filePattern = /\.(docx?|xlsx?|xlsm|wps|pdf|jpe?g|png|zip|pptx?|csv|txt|md)(?:\b|$)/i;
  const datePattern = /\d{4}\s*年\s*\d{1,2}\s*月\s*\d{1,2}\s*日|\d{4}[-/]\d{1,2}[-/]\d{1,2}/;
  const cards = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!filePattern.test(line)) continue;
    const owner = lines.slice(i + 1, i + 4).find((candidate) => (
      candidate
      && !filePattern.test(candidate)
      && !datePattern.test(candidate)
      && candidate.length <= 24
    )) || "";
    const date = lines.slice(i + 1, i + 5).find((candidate) => datePattern.test(candidate)) || "";
    cards.push({
      title: line.replace(/^\d+[\s._-]*/, "").trim(),
      owner,
      date,
    });
  }

  if (cards.length) {
    return `<section class="archive-section">
      <div class="section-head">
        <p class="eyebrow">Clean Catalog</p>
        <h2>留存文件清单</h2>
        <span>${cards.length} 项</span>
      </div>
      <div class="doc-grid">
        ${cards.slice(0, 80).map((card, index) => `<article class="doc-card">
          <span>${index + 1}</span>
          <strong>${escapeHtml(card.title)}</strong>
          <p>${escapeHtml([card.owner && `负责人：${card.owner}`, card.date && `时间：${card.date}`].filter(Boolean).join(" · ") || "已从飞书快照中整理")}</p>
        </article>`).join("")}
      </div>
    </section>`;
  }

  const paragraphs = lines
    .filter((line) => line.length >= 4)
    .slice(0, 60)
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join("");

  return `<section class="archive-section">
    <div class="section-head">
      <p class="eyebrow">Clean Text</p>
      <h2>${escapeHtml(title || "留存内容")}</h2>
      <span>${lines.length} 行</span>
    </div>
    <div class="clean-text">${paragraphs || "<p>当前快照没有可整理的正文。</p>"}</div>
  </section>`;
}

function buildWorkspaceFileViewerHtml({ title, fileName, parser, fileType, sourceUrl, downloadUrl, html, text }) {
  const safeTitle = escapeHtml(title || fileName || "留存文件阅读器");
  const safeFileName = escapeHtml(fileName || "本地留存文件");
  const safeParser = escapeHtml(parser || "local-parser");
  const safeFileType = escapeHtml(fileType || "file");
  const safeDownloadUrl = escapeHtml(downloadUrl || "#");
  const normalizedText = normalizeImportedText(text || stripHtmlToText(html || ""));
  const isHtmlSnapshot = fileType === "html" || parser === "html" || /选择模板快速新建|添加云文档的快捷方式|飞书云文档/.test(normalizedText);
  const bodyHtml = isHtmlSnapshot
    ? buildCleanArchiveCardsHtml(normalizedText, title || fileName)
    : sanitizeHtmlForWorkspaceViewer(html || plainTextToHtml(normalizedText));
  const downloadLabel = isHtmlSnapshot ? "下载留存快照" : "下载原文件";
  const brief = escapeHtml(normalizedText ? summarizeFeishuFolderChildText(normalizedText, safeTitle) : "当前文件已留存在本地，可下载留存文件或返回工作台继续使用 AI 文档情报处理。");
  const generatedAt = new Date().toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeTitle} - 留存阅读器</title>
  <style>
    :root {
      color-scheme: light;
      --ink: #142033;
      --muted: #66758f;
      --line: rgba(124, 139, 164, 0.18);
      --brand: #0f9f6e;
      --blue: #2563eb;
      --paper: rgba(255, 255, 255, 0.94);
      --wash: #f6fbf8;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      font-family: "Microsoft YaHei UI", "PingFang SC", "Noto Sans CJK SC", sans-serif;
      color: var(--ink);
      background:
        radial-gradient(circle at 10% 8%, rgba(15, 159, 110, 0.16), transparent 30%),
        radial-gradient(circle at 92% 18%, rgba(37, 99, 235, 0.12), transparent 28%),
        linear-gradient(180deg, #f8fcfa 0%, #eef8f4 100%);
    }
    .shell {
      width: min(1180px, calc(100vw - 32px));
      margin: 0 auto;
      padding: 34px 0 48px;
    }
    .hero {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 24px;
      align-items: end;
      padding: 26px;
      border: 1px solid rgba(15, 159, 110, 0.18);
      border-radius: 30px;
      background:
        linear-gradient(135deg, rgba(255, 255, 255, 0.98), rgba(235, 251, 245, 0.9));
      box-shadow: 0 24px 70px rgba(15, 23, 42, 0.08);
    }
    .eyebrow {
      margin: 0 0 10px;
      color: var(--brand);
      font-size: 12px;
      font-weight: 900;
      letter-spacing: 0.18em;
      text-transform: uppercase;
    }
    h1 {
      margin: 0;
      max-width: 18ch;
      font-size: clamp(32px, 5vw, 56px);
      line-height: 0.98;
      letter-spacing: -0.06em;
    }
    .brief {
      max-width: 760px;
      margin: 16px 0 0;
      color: #475467;
      font-size: 14px;
      line-height: 1.8;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 10px;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 42px;
      padding: 0 16px;
      border-radius: 999px;
      color: #fff;
      background: linear-gradient(135deg, var(--brand), var(--blue));
      font-size: 13px;
      font-weight: 800;
      text-decoration: none;
      box-shadow: 0 14px 32px rgba(37, 99, 235, 0.18);
    }
    .btn--ghost {
      color: #142033;
      background: rgba(255, 255, 255, 0.86);
      border: 1px solid rgba(124, 139, 164, 0.22);
      box-shadow: none;
    }
    .meta {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
      margin: 18px 0;
    }
    .meta-card {
      min-width: 0;
      padding: 14px 16px;
      border-radius: 18px;
      background: rgba(255, 255, 255, 0.78);
      border: 1px solid var(--line);
    }
    .meta-card span {
      display: block;
      color: var(--muted);
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    .meta-card strong {
      display: block;
      margin-top: 7px;
      overflow: hidden;
      color: var(--ink);
      font-size: 13px;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .reader {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 18px;
      align-items: start;
    }
    .rail, .paper {
      border-radius: 26px;
      background: var(--paper);
      border: 1px solid var(--line);
      box-shadow: 0 18px 50px rgba(15, 23, 42, 0.06);
    }
    .rail { display: none; }
    .rail h2 {
      margin: 0;
      font-size: 15px;
    }
    .rail p {
      margin: 10px 0 0;
      color: var(--muted);
      font-size: 12px;
      line-height: 1.7;
    }
    .paper {
      min-width: 0;
      padding: clamp(22px, 4vw, 42px);
    }
    .content {
      max-width: 860px;
      margin: 0 auto;
      font-size: 15px;
      line-height: 1.9;
    }
    .content h1, .content h2, .content h3 {
      max-width: none;
      margin: 1.2em 0 0.5em;
      color: #0f172a;
      letter-spacing: -0.04em;
      line-height: 1.2;
    }
    .content h1:first-child, .content h2:first-child, .content h3:first-child { margin-top: 0; }
    .content h1 { font-size: 30px; }
    .content h2 { font-size: 24px; }
    .content h3 { font-size: 19px; }
    .content p { margin: 0.75em 0; }
    .content a {
      color: #0f9f6e;
      font-weight: 800;
      text-decoration: none;
      border-bottom: 1px solid rgba(15, 159, 110, 0.3);
    }
    .content ul, .content ol {
      padding-left: 1.4em;
    }
    .content li {
      margin: 0.35em 0;
    }
    .content table {
      width: 100%;
      margin: 18px 0;
      border-collapse: collapse;
      overflow: hidden;
      border-radius: 18px;
      box-shadow: 0 0 0 1px rgba(203, 213, 225, 0.8);
    }
    .content th, .content td {
      padding: 11px 12px;
      border: 1px solid rgba(203, 213, 225, 0.8);
      vertical-align: top;
    }
    .content th {
      background: rgba(15, 159, 110, 0.08);
      color: #0f766e;
      font-weight: 900;
    }
    .content img {
      display: block;
      max-width: 100%;
      max-height: 560px;
      margin: 18px auto;
      border-radius: 20px;
      object-fit: contain;
      box-shadow: 0 18px 48px rgba(15, 23, 42, 0.12);
    }
    .content input[type="checkbox"] {
      width: 16px;
      height: 16px;
      accent-color: var(--brand);
    }
    .content pre {
      overflow: auto;
      padding: 18px;
      border-radius: 18px;
      background: #0f172a;
      color: #d1fae5;
    }
    .archive-section {
      display: flex;
      flex-direction: column;
      gap: 18px;
    }
    .section-head {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 16px;
      padding-bottom: 14px;
      border-bottom: 1px solid rgba(203, 213, 225, 0.72);
    }
    .section-head h2 {
      margin: 0;
      font-size: clamp(24px, 3vw, 34px);
      letter-spacing: -0.05em;
    }
    .section-head span {
      flex: none;
      padding: 7px 10px;
      border-radius: 999px;
      background: rgba(15, 159, 110, 0.1);
      color: #0f766e;
      font-size: 12px;
      font-weight: 800;
    }
    .doc-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
      gap: 12px;
    }
    .doc-card {
      position: relative;
      min-height: 132px;
      padding: 18px;
      border-radius: 20px;
      background:
        radial-gradient(circle at 100% 0%, rgba(15, 159, 110, 0.12), transparent 36%),
        rgba(255, 255, 255, 0.92);
      border: 1px solid rgba(203, 213, 225, 0.78);
      box-shadow: 0 14px 34px rgba(15, 23, 42, 0.05);
    }
    .doc-card span {
      display: inline-grid;
      place-items: center;
      width: 30px;
      height: 30px;
      margin-bottom: 12px;
      border-radius: 12px;
      background: #e0f2fe;
      color: #075985;
      font-weight: 900;
    }
    .doc-card strong {
      display: block;
      color: #0f172a;
      font-size: 15px;
      line-height: 1.45;
      word-break: break-word;
    }
    .doc-card p,
    .clean-text p {
      color: #475467;
      font-size: 13px;
      line-height: 1.75;
    }
    .clean-text {
      display: grid;
      gap: 10px;
    }
    .clean-text p {
      margin: 0;
      padding: 13px 15px;
      border-radius: 16px;
      background: rgba(248, 250, 252, 0.92);
      border: 1px solid rgba(226, 232, 240, 0.9);
    }
    @media (max-width: 900px) {
      .hero, .reader { grid-template-columns: 1fr; }
      .actions { justify-content: flex-start; }
      .meta { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .rail { position: static; }
    }
    @media (max-width: 560px) {
      .shell { width: min(100vw - 18px, 1180px); padding-top: 12px; }
      .hero, .paper, .rail { border-radius: 20px; }
      .meta { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <main class="shell">
    <section class="hero">
      <div>
        <p class="eyebrow">Local Archive Reader</p>
        <h1>${safeTitle}</h1>
        <p class="brief">${brief}</p>
      </div>
      <div class="actions">
        <a class="btn" href="${safeDownloadUrl}">${downloadLabel}</a>
        <a class="btn btn--ghost" href="/" target="_self">返回工作台</a>
      </div>
    </section>
    <section class="meta">
      <article class="meta-card"><span>文件名</span><strong>${safeFileName}</strong></article>
      <article class="meta-card"><span>类型</span><strong>${safeFileType}</strong></article>
      <article class="meta-card"><span>解析器</span><strong>${safeParser}</strong></article>
      <article class="meta-card"><span>生成时间</span><strong>${escapeHtml(generatedAt)}</strong></article>
    </section>
    <section class="reader">
      <aside class="rail">
        <h2>阅读提示</h2>
        <p>这是系统生成的留存文件阅读页，用于替代浏览器裸开 HTML/文档导致的乱码和无样式页面。</p>
        <p>如果需要提炼任务、SOP 或流程图，请回到在线文档右侧的 AI 文档情报面板。</p>
      </aside>
      <article class="paper">
        <div class="content">${bodyHtml || "<p>当前留存文件暂未提取到可展示正文，请下载原文件核对。</p>"}</div>
      </article>
    </section>
  </main>
</body>
</html>`;
}

async function handleViewWorkspaceFile(req, res) {
  const requestedUrl = req.query.url || req.query.path || "";
  const targetPath = resolveWorkspaceServedFilePath(requestedUrl);
  if (!targetPath) {
    return res.status(400).send("Invalid workspace file url");
  }

  try {
    const stat = await fs.stat(targetPath);
    if (!stat.isFile()) {
      return res.status(404).send("File not found");
    }

    const fileUrl = buildWorkspaceServedUrl(targetPath);
    const parsed = await parseImportedFile(targetPath, {
      title: ensureString(req.query.title) || path.parse(targetPath).name,
      fileUrl,
    });
    const html = buildWorkspaceFileViewerHtml({
      title: parsed.title || ensureString(req.query.title) || path.parse(targetPath).name,
      fileName: decodePossiblyMojibakeFilename(parsed.fileName || path.basename(targetPath)),
      parser: parsed.parser || "local",
      fileType: fileTypeFromName(targetPath),
      sourceUrl: fileUrl,
      downloadUrl: `/api/v1/files/open?download=1&url=${encodeURIComponent(fileUrl || requestedUrl)}`,
      html: parsed.html,
      text: parsed.text,
    });
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "private, max-age=120");
    return res.send(html);
  } catch (error) {
    if (error.code === "ENOENT") {
      return res.status(404).send("File not found");
    }
    return res.status(500).send(escapeHtml(error.message || String(error)));
  }
}

async function readArchiveIndex() {
  try {
    const parsed = JSON.parse(await fs.readFile(archiveIndexPath, "utf8"));
    const items = Array.isArray(parsed?.items) ? parsed.items : [];
    return {
      version: 1,
      updatedAt: ensureString(parsed?.updatedAt),
      items: items.map((item) => ({
        id: ensureString(item.id),
        fileId: ensureString(item.fileId),
        name: ensureString(item.name),
        module: ensureString(item.module, "archive") || "archive",
        relatedObjectType: ensureString(item.relatedObjectType),
        relatedObjectId: ensureString(item.relatedObjectId),
        tags: normalizeStringArray(item.tags, []),
        text: normalizeImportedText(item.text).slice(0, 120000),
        summary: ensureString(item.summary),
        keywords: normalizeStringArray(item.keywords, []),
        url: ensureString(item.url),
        type: ensureString(item.type, "other") || "other",
        dir: ensureString(item.dir),
        parser: ensureString(item.parser),
        indexed: item.indexed !== false,
        indexStatus: ensureString(item.indexStatus, "indexed") || "indexed",
        indexedAt: ensureString(item.indexedAt),
      })).filter((item) => item.fileId && item.name),
    };
  } catch {
    return { version: 1, updatedAt: "", items: [] };
  }
}

async function writeArchiveIndex(items) {
  await fs.mkdir(path.dirname(archiveIndexPath), { recursive: true });
  const payload = {
    version: 1,
    updatedAt: new Date().toISOString(),
    items,
  };
  await fs.writeFile(archiveIndexPath, JSON.stringify(payload, null, 2), "utf8");
  return payload;
}

function buildArchiveKeywords(text, name = "") {
  const source = normalizeImportedText(`${name}\n${text}`);
  const matches = source.match(/[\p{Script=Han}A-Za-z0-9][\p{Script=Han}A-Za-z0-9_-]{1,24}/gu) || [];
  const stopWords = new Set(["the", "and", "for", "with", "this", "that", "from", "html", "file"]);
  const counts = new Map();
  for (const raw of matches) {
    const keyword = raw.toLowerCase();
    if (stopWords.has(keyword)) continue;
    counts.set(raw, (counts.get(raw) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((left, right) => right[1] - left[1])
    .map(([keyword]) => keyword)
    .slice(0, 20);
}

function buildArchiveSnippet(text, query = "") {
  const compact = normalizeImportedText(text).replace(/\s+/g, " ");
  if (!compact) return "";
  const needle = ensureString(query).toLowerCase();
  const index = needle ? compact.toLowerCase().indexOf(needle) : -1;
  if (index < 0) {
    return compact.slice(0, 180);
  }
  const start = Math.max(0, index - 70);
  const end = Math.min(compact.length, index + needle.length + 110);
  return `${start > 0 ? "..." : ""}${compact.slice(start, end)}${end < compact.length ? "..." : ""}`;
}

function scoreArchiveIndexItem(item, query) {
  const needle = ensureString(query).toLowerCase();
  if (!needle) return 1;
  const haystacks = [
    item.name,
    item.summary,
    item.text,
    ...(Array.isArray(item.keywords) ? item.keywords : []),
    ...(Array.isArray(item.tags) ? item.tags : []),
  ].map((value) => ensureString(value).toLowerCase());
  let score = 0;
  haystacks.forEach((value, index) => {
    if (!value.includes(needle)) return;
    score += index === 0 ? 8 : index === 1 ? 5 : index === 2 ? 3 : 2;
  });
  return score;
}

function normalizeArchiveAiSummaryPayload(value, parsed, sourceText) {
  const fallbackSummary = summarizeFeishuFolderChildText(sourceText, parsed?.fileName || parsed?.title || "");
  const fallbackKeywords = buildArchiveKeywords(sourceText, parsed?.fileName || "");
  const source = ensureObject(value, {});
  return {
    summary: ensureString(source.summary, fallbackSummary).slice(0, 360) || fallbackSummary,
    keywords: normalizeStringArray(source.keywords, fallbackKeywords).slice(0, 12),
  };
}

async function summarizeArchiveFile(fileRef = {}) {
  const resolved = resolveWorkspaceFileReference(fileRef);
  if (!resolved || !(await fileExists(resolved.localPath))) {
    throw createHttpError(404, "file not found");
  }

  const parsed = await parseImportedFile(resolved.localPath, {
    title: ensureString(fileRef.title || fileRef.name).trim() || path.parse(resolved.name).name,
    fileUrl: resolved.url,
  });
  const sourceText = normalizeImportedText(parsed.text || stripHtmlToText(parsed.html || ""));
  if (!sourceText) {
    throw createHttpError(400, "Unable to extract readable text from this file");
  }

  let aiPayload = null;
  if (hasUsableOpenAiKey()) {
    try {
      const content = await callOpenAiChatJson({
        messages: [
          {
            role: "system",
            content: [
              "你是运营档案摘要助手，只输出 JSON，不输出 Markdown。",
              "JSON schema: { summary: string, keywords: string[] }",
              "要求：summary 用 80-160 字提取这份档案对产品、客户、运营或舆情工作的可用信息；keywords 给 5-10 个可检索关键词；不要复述无意义表头、乱码或文件路径。",
            ].join("\n"),
          },
          {
            role: "user",
            content: `[档案：${decodePossiblyMojibakeFilename(parsed.fileName || resolved.name)}]\n${sourceText.slice(0, 12000)}`,
          },
        ],
        temperature: 0.2,
        maxTokens: 900,
      });
      aiPayload = extractJsonObjectFromText(content);
    } catch (error) {
      console.warn("[ai] archive summarize falling back to local summary:", error.message);
    }
  }

  const result = normalizeArchiveAiSummaryPayload(aiPayload, parsed, sourceText);
  return {
    file: {
      id: resolved.id,
      name: decodePossiblyMojibakeFilename(parsed.fileName || resolved.name),
      url: resolved.url,
      type: fileTypeFromName(resolved.name),
      parser: parsed.parser || fileTypeFromName(resolved.name),
    },
    summary: result.summary,
    keywords: result.keywords,
    text: sourceText.slice(0, 120000),
    model: aiPayload ? OPENAI_MODEL : "local-fallback",
    summarizedAt: new Date().toISOString(),
  };
}

async function handleArchiveSummarize(req, res) {
  try {
    await ensureBaseDirs();
    const fileId = ensureString(req.body?.fileId || req.body?.id);
    const fileRef = ensureObject(req.body?.file, {});
    const targetRef = {
      ...fileRef,
      id: fileId || ensureString(fileRef.id),
    };
    const data = await summarizeArchiveFile(targetRef);
    const payload = await readArchiveIndex();
    const existing = payload.items.find((item) => item.fileId === data.file.id);
    const nowItem = {
      ...(existing || {}),
      id: existing?.id || `file_index_${crypto.createHash("sha1").update(data.file.id).digest("hex").slice(0, 16)}`,
      fileId: data.file.id,
      name: data.file.name,
      module: ensureString(existing?.module || fileRef.module, "archive") || "archive",
      relatedObjectType: ensureString(existing?.relatedObjectType || fileRef.relatedObjectType),
      relatedObjectId: ensureString(existing?.relatedObjectId || fileRef.relatedObjectId),
      tags: [...new Set([...(existing?.tags || []), data.file.type, ...normalizeStringArray(fileRef.tags, [])].filter(Boolean))],
      text: data.text,
      summary: data.summary,
      keywords: data.keywords,
      url: data.file.url,
      type: data.file.type,
      dir: data.file.id.split(":")[0] || existing?.dir || "",
      parser: data.file.parser,
      indexed: true,
      indexStatus: data.model === "local-fallback" ? "local-summary" : "ai-summary",
      indexedAt: data.summarizedAt,
    };
    const nextItems = [
      nowItem,
      ...payload.items.filter((item) => item.fileId !== data.file.id),
    ];
    const nextPayload = await writeArchiveIndex(nextItems);
    res.json({ ok: true, data: { ...data, indexItem: nowItem, lastUpdated: nextPayload.updatedAt } });
  } catch (error) {
    res.status(error?.statusCode || 500).json({ ok: false, error: error.message });
  }
}

async function rebuildArchiveIndex(limit = 300) {
  const files = await scanFiles(limit);
  const indexedAt = new Date().toISOString();
  const items = [];

  for (const file of files) {
    const localPath = resolveWorkspaceServedFilePath(file.url);
    if (!localPath || !(await fileExists(localPath))) {
      continue;
    }

    let text = "";
    let summary = "";
    let parser = "";
    let indexed = true;
    let indexStatus = "indexed";
    try {
      const parsed = await parseImportedFile(localPath, {
        title: file.name,
        fileUrl: file.url,
      });
      parser = parsed.parser || file.type || "local";
      text = normalizeImportedText(parsed.text || stripHtmlToText(parsed.html || ""));
      summary = summarizeFeishuFolderChildText(text, file.name);
    } catch {
      text = file.name;
      summary = file.name;
      parser = "unindexed";
      indexed = false;
      indexStatus = "unindexed";
    }

    if (!text || text === file.name) {
      indexed = ["image", "other"].includes(file.type) ? false : indexed;
      indexStatus = indexed ? "name-only" : "unindexed";
    }

    const keywords = buildArchiveKeywords(text, file.name);
    items.push({
      id: `file_index_${crypto.createHash("sha1").update(file.id).digest("hex").slice(0, 16)}`,
      fileId: file.id,
      name: file.name,
      module: ensureString(file.module, "archive") || "archive",
      relatedObjectType: ensureString(file.relatedObjectType),
      relatedObjectId: ensureString(file.relatedObjectId),
      tags: [...new Set([...(file.tags || []), file.type, file.dir].filter(Boolean))],
      text: text.slice(0, 120000),
      summary,
      keywords,
      url: file.url,
      type: file.type,
      dir: file.dir,
      parser,
      indexed,
      indexStatus,
      indexedAt,
    });
  }

  return writeArchiveIndex(items);
}

async function handleArchiveIndexGet(req, res) {
  try {
    const payload = await readArchiveIndex();
    res.json({ ok: true, data: payload, items: payload.items, lastUpdated: payload.updatedAt });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
}

async function handleArchiveIndexRebuild(req, res) {
  try {
    const limit = Math.min(Number(req.body?.limit || req.query.limit) || 300, 500);
    const payload = await rebuildArchiveIndex(limit);
    res.json({ ok: true, data: payload, items: payload.items, lastUpdated: payload.updatedAt });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
}

async function handleArchiveSearch(req, res) {
  try {
    const query = ensureString(req.query.q || req.query.keyword);
    const limit = Math.min(Number(req.query.limit) || 50, 100);
    const payload = await readArchiveIndex();
    const results = payload.items
      .map((item) => ({
        fileId: item.fileId,
        name: item.name,
        url: item.url,
        module: item.module,
        relatedObjectType: item.relatedObjectType,
        relatedObjectId: item.relatedObjectId,
        type: item.type,
        parser: item.parser,
        indexed: item.indexed,
        indexStatus: item.indexStatus,
        tags: item.tags,
        summary: item.summary,
        snippet: buildArchiveSnippet(`${item.name}\n${item.summary}\n${item.text}`, query),
        score: scoreArchiveIndexItem(item, query),
        indexedAt: item.indexedAt,
      }))
      .filter((item) => !query || item.score > 0)
      .sort((left, right) => right.score - left.score || String(right.indexedAt).localeCompare(String(left.indexedAt)))
      .slice(0, limit);
    res.json({ ok: true, data: { query, items: results, lastUpdated: payload.updatedAt }, items: results });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
}

app.get("/api/files", handleListFiles);
app.get("/api/v1/files", handleListFiles);
app.get("/api/files/open", handleOpenWorkspaceFile);
app.get("/api/v1/files/open", handleOpenWorkspaceFile);
app.get("/api/files/view", handleViewWorkspaceFile);
app.get("/api/v1/files/view", handleViewWorkspaceFile);
app.get("/archive-reader", handleViewWorkspaceFile);
app.get("/api/archive/index", handleArchiveIndexGet);
app.post("/api/archive/index/rebuild", handleArchiveIndexRebuild);
app.post("/api/archive/summarize", handleArchiveSummarize);
app.get("/api/archive/search", handleArchiveSearch);
app.post("/api/files/upload", upload.array("files", 20), handleUploadFiles);
app.post("/api/v1/files/upload", upload.array("files", 20), handleUploadFiles);
app.delete("/api/files/:id", handleDeleteFile);
app.delete("/api/v1/files/:id", handleDeleteFile);

// ── Codx Process 代理接口 ──────────────────────────────────────
const CODX_BASE_URL = process.env.CODX_BASE_URL || "http://127.0.0.1:3001";
const normalizedCodxBaseUrl = CODX_BASE_URL.replace(/\/+$/, "");

async function checkCodxHealth(timeoutMs = 2_000) {
  if (!normalizedCodxBaseUrl) {
    return {
      ok: false,
      configured: false,
      error: "CODX_BASE_URL is not configured",
    };
  }

  try {
    const codxRes = await fetch(`${normalizedCodxBaseUrl}/api/health`, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await codxRes.text().catch(() => "");
    let data = null;

    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
    }

    const healthEndpointMissing = codxRes.status === 404 || codxRes.status === 405;

    return {
      ok: codxRes.ok || healthEndpointMissing,
      configured: true,
      status: codxRes.status,
      healthEndpointMissing,
      data,
      error: codxRes.ok || healthEndpointMissing
        ? ""
        : (data?.error || data?.message || text.slice(0, 200) || `HTTP ${codxRes.status}`),
    };
  } catch (error) {
    return {
      ok: false,
      configured: true,
      error: error.name === "TimeoutError"
        ? `Codx health check timed out after ${timeoutMs}ms`
        : error.message,
    };
  }
}

app.get("/api/codx/health", async (_req, res) => {
  const health = await checkCodxHealth();
  res.status(health.ok ? 200 : 503).json({ ok: health.ok, data: health });
});

app.post("/api/codx/process", async (req, res) => {
  try {
    const { files, instruction, options } = req.body ?? {};

    if (!files || !Array.isArray(files) || files.length === 0) {
      return res.status(400).json({ ok: false, error: "files array is required" });
    }
    if (!instruction || typeof instruction !== "string") {
      return res.status(400).json({ ok: false, error: "instruction string is required" });
    }

    // 构建 Codx process 请求体
    const codxPayload = {
      files: files.map(f => ({
        name: f.name,
        url: f.url,
        type: f.type,
      })),
      instruction,
      options: {
        ...options,
        timestamp: Date.now(),
      },
    };

    const codxRes = await fetch(`${normalizedCodxBaseUrl}/api/process`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(codxPayload),
      signal: AbortSignal.timeout(120_000),
    });

    if (!codxRes.ok) {
      const errText = await codxRes.text().catch(() => "Unknown error");
      return res.status(502).json({
        ok: false,
        error: `Codx upstream error: ${codxRes.status} - ${errText}`,
      });
    }

    const codxData = await codxRes.json();
    res.json({ ok: true, data: codxData });
  } catch (error) {
    if (error.name === "TimeoutError") {
      return res.status(504).json({ ok: false, error: "Codx request timed out (120s)" });
    }
    res.status(500).json({ ok: false, error: error.message });
  }
});

// ── AI Chat 流式接口（SSE）────────────────────────────────────────
// OpenAI 兼容的 Chat Completion 流式代理
const OPENAI_BASE_URL = process.env.OPENAI_BASE_URL || "";
const OPENAI_API_KEY = process.env.OPENAI_API_KEY || "";
const OPENAI_MODEL   = process.env.OPENAI_MODEL || "gpt-5.5";
const OPENAI_REASONING_EFFORT = normalizeOpenAiReasoningEffort(process.env.OPENAI_REASONING_EFFORT || process.env.OPENAI_REASONING || "high");

function isHeaderByteStringSafe(value) {
  if (typeof value !== "string") return false;
  for (let index = 0; index < value.length; index += 1) {
    if (value.charCodeAt(index) > 0xff) return false;
  }
  return true;
}

function hasUsableOpenAiKey() {
  return Boolean(OPENAI_API_KEY) && isHeaderByteStringSafe(OPENAI_API_KEY);
}

function getOpenAiAuthorizationHeader() {
  if (!hasUsableOpenAiKey()) {
    throw new Error("OPENAI_API_KEY not configured or contains invalid header characters");
  }
  return `Bearer ${OPENAI_API_KEY}`;
}

function normalizeOpenAiReasoningEffort(value = "") {
  const normalized = ensureString(value).trim().toLowerCase();
  if (["minimal", "low", "medium", "high"].includes(normalized)) return normalized;
  if (normalized === "none") return "";
  return "";
}

function withOpenAiChatReasoning(payload = {}) {
  if (!OPENAI_REASONING_EFFORT) return payload;
  return { ...payload, reasoning_effort: OPENAI_REASONING_EFFORT };
}

function withOpenAiResponsesReasoning(payload = {}) {
  if (!OPENAI_REASONING_EFFORT) return payload;
  return { ...payload, reasoning: { ...(payload.reasoning || {}), effort: OPENAI_REASONING_EFFORT } };
}

function normalizeOpenAiBaseUrl(value = OPENAI_BASE_URL) {
  const raw = ensureString(value || "https://api.openai.com/v1").trim();
  const parsed = new URL(raw);
  parsed.hash = "";
  parsed.search = "";
  parsed.pathname = parsed.pathname.replace(/\/+$/, "");
  if (!parsed.pathname || parsed.pathname === "/") {
    parsed.pathname = "/v1";
  }
  return parsed.toString().replace(/\/$/, "");
}

function buildOpenAiUrl(pathname, baseUrl = OPENAI_BASE_URL) {
  const base = normalizeOpenAiBaseUrl(baseUrl);
  const suffix = ensureString(pathname).replace(/^\/+/, "");
  return `${base}/${suffix}`;
}

function writeAiSse(res, payload) {
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

function normalizeAiDelta(value) {
  return String(value ?? "")
    .normalize("NFC")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
}

function collectAiFileRefs(body = {}) {
  const refs = [];
  if (Array.isArray(body.files)) {
    refs.push(...body.files);
  }
  if (Array.isArray(body.file_ids)) {
    refs.push(...body.file_ids.map((id) => ({ id })));
  }
  return refs.slice(0, 8);
}

function buildAiSystemPrompt(context = {}, sourceContexts = []) {
  const scene = ensureString(context.scene);
  const activePage = ensureString(context.activePage || context.page);
  const pageLabel = ensureString(context.pageLabel);
  const strategy = context.strategy && typeof context.strategy === "object" ? context.strategy : {};
  const strategyLabel = ensureString(strategy.label);
  const strategyOutputBias = ensureString(strategy.outputBias);
  const strategyPageIntent = ensureString(strategy.pageIntent);
  const strategyOutputShape = ensureString(strategy.outputShape);
  const shouldCreateKanbanCards = Boolean(strategy.shouldCreateKanbanCards || strategy.pushKanban);
  const outputSections = Array.isArray(strategy.outputSections)
    ? strategy.outputSections.map((section) => ensureString(section)).filter(Boolean).slice(0, 6)
    : [];
  const selectedFileNames = Array.isArray(strategy.selectedFileNames)
    ? strategy.selectedFileNames.map((name) => ensureString(name)).filter(Boolean).slice(0, 8)
    : [];
  const sceneLabel = scene === "investment"
    ? "新媒体运营"
    : scene === "operation"
      ? "舆情公关与运营管理"
      : "内容运营";
  const sourceLine = sourceContexts.length
    ? `你已收到 ${sourceContexts.length} 份文件上下文，回答时必须优先依据文件内容。`
    : "如果没有足够上下文，请明确说明需要补充什么资料。";

  return [
    `你是${sceneLabel}场景的 AI 助手。`,
    activePage || pageLabel ? `当前业务板块：${pageLabel || activePage}。` : "",
    strategyLabel ? `当前策略预设：${strategyLabel}。${strategyOutputBias ? `策略目标：${strategyOutputBias}。` : ""}` : "",
    strategyPageIntent ? `当前页面意图：${strategyPageIntent}` : "",
    outputSections.length ? `建议输出小节：${outputSections.join(" / ")}。` : "",
    strategyOutputShape ? `策略输出结构：${strategyOutputShape}` : "",
    selectedFileNames.length ? `前端已选择文件：${selectedFileNames.join("、")}。` : "",
    sourceLine,
    "输出要求：",
    "1. 使用简体中文，禁止输出乱码、重复残片、无意义符号。",
    "2. 回答必须面向当前业务板块，不要给通用 AI 使用说明，不要解释你将如何工作。",
    "3. 用 Markdown 组织内容，先给一句话结论，再给小标题、编号列表或表格；每段尽量短，适合窄侧栏阅读。",
    "4. 不要把所有信息挤在一个长段落里；超过4条同类信息时优先用表格或编号列表。",
    "5. 涉及推断时标明「推断」或「需补资料」，不要把不确定内容写成事实。",
    shouldCreateKanbanCards
      ? "6. 涉及行动项时必须输出可解析任务行，格式：1. [高] 任务标题 | 负责人 | 截止建议 | 验收标准。优先级只能用[紧急]/[高]/[中]/[低]。"
      : "6. 如果用户没有要求生成任务，不要强行扩展成大篇任务清单；给出3-5条最关键建议即可。",
    "7. 如果用户要求 SOP，请按「适用场景 / 输入资料 / 流程步骤 / 责任人 / 输出物 / 检查点 / 风险处理」输出。",
  ].filter(Boolean).join("\n");
}

async function callOpenAiChatJson({ messages, temperature = 0.2, maxTokens = 2800, timeoutMs = 120_000 }) {
  const authorization = getOpenAiAuthorizationHeader();
  const useUrl = buildOpenAiUrl("chat/completions");
  const chatRes = await fetch(useUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: authorization,
    },
    body: JSON.stringify(withOpenAiChatReasoning({
      model: OPENAI_MODEL,
      messages,
      stream: false,
      temperature,
      max_tokens: maxTokens,
    })),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!chatRes.ok) {
    const errText = await chatRes.text().catch(() => "Unknown error");
    throw new Error(`Upstream error: ${chatRes.status} - ${errText}`);
  }
  const payload = await chatRes.json();
  return normalizeAiDelta(payload?.choices?.[0]?.message?.content || "");
}

async function loadAiSourceContexts(fileRefs = []) {
  const contexts = [];
  for (const fileRef of fileRefs) {
    const resolved = resolveWorkspaceFileReference(fileRef);
    if (!resolved || !(await fileExists(resolved.localPath))) {
      continue;
    }

    try {
      const parsed = await parseImportedFile(resolved.localPath, {
        title: ensureString(fileRef.title || fileRef.name).trim() || path.parse(resolved.name).name,
        fileUrl: resolved.url,
      });
      const text = normalizeImportedText(parsed.text || stripHtmlToText(parsed.html || ""));
      if (!text) continue;
      contexts.push({
        name: decodePossiblyMojibakeFilename(parsed.fileName || resolved.name),
        parser: parsed.parser,
        text: text.length > 8000 ? `${text.slice(0, 8000)}\n\n... [文件已截断]` : text,
      });
    } catch (error) {
      contexts.push({
        name: decodePossiblyMojibakeFilename(fileRef.name || resolved.name),
        parser: "error",
        text: `文件解析失败：${error.message}`,
      });
    }
  }
  return contexts;
}

async function handleAiExtractStream(req, res) {
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  try {
    const body = req.body ?? {};
    const instruction = ensureString(body.instruction ?? body.prompt ?? body.message);
    if (!instruction) {
      writeAiSse(res, { error: "prompt is required" });
      res.end();
      return;
    }

    if (!hasUsableOpenAiKey()) {
      writeAiSse(res, { error: "OPENAI_API_KEY not configured" });
      res.end();
      return;
    }
    const authorization = getOpenAiAuthorizationHeader();

    const memoryScope = normalizeMemoryScope(body.context?.memoryScope || body.scope || "copilot");
    const memory = await readAiMemory(getUsernameForRequest(req), memoryScope);
    const memoryMessages = buildAiMemoryMessagesForModel(memory);
    const sourceContexts = await loadAiSourceContexts(collectAiFileRefs(body));
    const messages = [
      { role: "system", content: buildAiSystemPrompt(body.context || {}, sourceContexts) },
      ...memoryMessages,
      ...sourceContexts.map((source) => ({
        role: "user",
        content: `[文件：${source.name} | parser=${source.parser}]\n${source.text}`,
      })),
      { role: "user", content: instruction },
    ];

    const useModel = body.model || OPENAI_MODEL;
    const chatRes = await fetch(buildOpenAiUrl("chat/completions"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: authorization,
      },
      body: JSON.stringify(withOpenAiChatReasoning({
        model: useModel,
        messages,
        stream: true,
        temperature: 0.35,
        max_tokens: 2600,
      })),
      signal: AbortSignal.timeout(120_000),
    });

    if (!chatRes.ok) {
      const errText = await chatRes.text().catch(() => "Unknown error");
      writeAiSse(res, { error: `Upstream error: ${chatRes.status} - ${errText}` });
      res.end();
      return;
    }

    const reader = chatRes.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed === "data: [DONE]") continue;
        if (!trimmed.startsWith("data: ")) continue;

        try {
          const json = JSON.parse(trimmed.slice(6));
          const delta = normalizeAiDelta(json.choices?.[0]?.delta?.content || "");
          if (delta) {
            writeAiSse(res, { text: delta, content: delta });
          }
        } catch {
          // Skip malformed upstream chunks.
        }
      }
    }

    const tail = decoder.decode();
    if (tail.trim()) {
      buffer += tail;
    }

    res.write("data: [DONE]\n\n");
    res.end();
  } catch (error) {
    writeAiSse(res, { error: error instanceof Error ? error.message : String(error) });
    res.end();
  }
}

app.post("/api/v1/ai/extract", handleAiExtractStream);

const AUDIO_EXTS = new Set([".mp3", ".m4a", ".wav", ".aac", ".flac", ".ogg", ".oga", ".webm", ".mp4"]);
const VIDEO_EXTS = new Set([".mp4", ".mov", ".mkv", ".avi", ".webm", ".wmv", ".flv", ".m4v"]);

function mediaKindFromUpload(file) {
  const mime = ensureString(file?.mimetype).toLowerCase();
  const ext = path.extname(decodePossiblyMojibakeFilename(file?.originalname || "")).toLowerCase();
  if (mime.startsWith("video/") || VIDEO_EXTS.has(ext)) return "video";
  if (mime.startsWith("audio/") || AUDIO_EXTS.has(ext)) return "audio";
  return "unknown";
}

function formatLrcTimestamp(seconds = 0) {
  const safeSeconds = Math.max(0, Number(seconds) || 0);
  const minutes = Math.floor(safeSeconds / 60);
  const rest = safeSeconds - minutes * 60;
  return `[${String(minutes).padStart(2, "0")}:${rest.toFixed(2).padStart(5, "0")}]`;
}

function buildLrcFromTranscription(result = {}, title = "") {
  const lines = [
    "[by:Content-Ops-AI]",
    `[ti:${decodePossiblyMojibakeFilename(title || "media-transcription")}]`,
    "",
  ];
  const segments = Array.isArray(result.segments) ? result.segments : [];
  if (segments.length) {
    for (const segment of segments) {
      const text = normalizeImportedText(segment?.text || "").trim();
      if (!text) continue;
      lines.push(`${formatLrcTimestamp(segment.start)}${text}`);
    }
  } else {
    const text = normalizeImportedText(result.text || "").trim();
    if (text) lines.push(`${formatLrcTimestamp(0)}${text}`);
  }
  return `${lines.join("\n")}\n`;
}

async function extractAudioFromVideo(inputPath, originalName) {
  const ffmpegBin = process.env.FFMPEG_PATH || "ffmpeg";
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "media-lrc-"));
  const outputPath = path.join(tempDir, `${sanitizeName(path.parse(originalName).name) || "audio"}.mp3`);
  try {
    await execFileAsync(ffmpegBin, [
      "-y",
      "-i", inputPath,
      "-vn",
      "-ac", "1",
      "-ar", "16000",
      "-b:a", "96k",
      outputPath,
    ], { windowsHide: true, timeout: 15 * 60 * 1000 });
    return { audioPath: outputPath, cleanupDir: tempDir };
  } catch (error) {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    throw new Error(`视频抽音频失败，请确认服务器已安装 ffmpeg 或配置 FFMPEG_PATH。${error.message}`);
  }
}

async function transcribeAudioToLrc(audioPath, originalName, mimeType = "audio/mpeg") {
  const authorization = getOpenAiAuthorizationHeader();
  const audioModel = process.env.OPENAI_AUDIO_MODEL || "whisper-1";
  const audioBuffer = await fs.readFile(audioPath);
  const form = new FormData();
  form.append("file", new Blob([audioBuffer], { type: mimeType || "audio/mpeg" }), originalName || "audio.mp3");
  form.append("model", audioModel);
  form.append("response_format", "verbose_json");
  form.append("timestamp_granularities[]", "segment");

  let transcriptionRes = await fetch(buildOpenAiUrl("audio/transcriptions"), {
    method: "POST",
    headers: { Authorization: authorization },
    body: form,
    signal: AbortSignal.timeout(Number(process.env.AUDIO_TRANSCRIBE_TIMEOUT_MS || 20 * 60 * 1000)),
  });

  if (!transcriptionRes.ok) {
    const firstError = await transcriptionRes.text().catch(() => "");
    const retryForm = new FormData();
    retryForm.append("file", new Blob([audioBuffer], { type: mimeType || "audio/mpeg" }), originalName || "audio.mp3");
    retryForm.append("model", audioModel);
    retryForm.append("response_format", "verbose_json");
    transcriptionRes = await fetch(buildOpenAiUrl("audio/transcriptions"), {
      method: "POST",
      headers: { Authorization: authorization },
      body: retryForm,
      signal: AbortSignal.timeout(Number(process.env.AUDIO_TRANSCRIBE_TIMEOUT_MS || 20 * 60 * 1000)),
    });
    if (!transcriptionRes.ok) {
      const retryError = await transcriptionRes.text().catch(() => "");
      throw new Error(`音频识别接口失败：${transcriptionRes.status} ${retryError || firstError}`);
    }
  }

  const data = await transcriptionRes.json();
  return {
    model: audioModel,
    lrc: buildLrcFromTranscription(data, originalName),
    text: normalizeImportedText(data.text || ""),
    segments: Array.isArray(data.segments) ? data.segments : [],
  };
}

app.post("/api/v1/media/lrc", mediaUpload.single("file"), async (req, res) => {
  const file = req.file;
  if (!file) {
    return res.status(400).json({ ok: false, status: "error", error: "No media file uploaded" });
  }

  const originalName = decodePossiblyMojibakeFilename(file.originalname || file.filename || "media");
  const kind = mediaKindFromUpload(file);
  let inputPath = file.path;
  let extracted = null;

  try {
    if (kind === "unknown") {
      throw new Error("仅支持常见音频/视频文件");
    }
    if (kind === "video") {
      extracted = await extractAudioFromVideo(file.path, originalName);
      inputPath = extracted.audioPath;
    }
    const result = await transcribeAudioToLrc(inputPath, originalName, kind === "video" ? "audio/mpeg" : file.mimetype);
    const baseName = sanitizeName(path.parse(originalName).name) || "media";
    return res.json({
      ok: true,
      status: "success",
      filename: originalName,
      lrcFilename: `${baseName}.lrc`,
      sourceType: kind,
      model: result.model,
      text: result.text,
      lrc: result.lrc,
      segments: result.segments,
    });
  } catch (error) {
    return res.status(500).json({
      ok: false,
      status: "error",
      filename: originalName,
      error: error instanceof Error ? error.message : String(error),
    });
  } finally {
    await fs.rm(file.path, { force: true }).catch(() => {});
    if (extracted?.cleanupDir) {
      await fs.rm(extracted.cleanupDir, { recursive: true, force: true }).catch(() => {});
    }
  }
});

app.post("/api/ai/chat", async (req, res) => {
  // ── SSE 响应头 ──
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no"); // 禁止 Nginx 缓冲
  res.flushHeaders();

  try {
    const { instruction, files, model } = req.body ?? {};
    const context = req.body?.context && typeof req.body.context === "object" ? req.body.context : {};
    const strategy = req.body?.strategy && typeof req.body.strategy === "object" ? req.body.strategy : context.strategy;

    if (!instruction || typeof instruction !== "string") {
      res.write(`data: ${JSON.stringify({ error: "instruction is required" })}\n\n`);
      res.end();
      return;
    }

    // 构建 system prompt（根据文件上下文）
    let systemPrompt = buildAiSystemPrompt({ ...context, strategy }, []);
    if (files && files.length > 0) {
      const fileNames = files.map(f => decodePossiblyMojibakeFilename(f.name)).join("、");
      systemPrompt += `\n\n用户提供了以下文件：${fileNames}。请基于这些文件的内容来回答。如果无法从文件中获取足够信息，请如实告知。`;
    }

    // 构建 messages
    const messages = [
      { role: "system", content: systemPrompt },
      { role: "user", content: instruction },
    ];

    // 读取文件内容并追加到 messages（文本类文件）
    if (files && files.length > 0) {
      for (const file of files) {
        try {
          const filePath = path.resolve(projectRoot, file.url?.replace(/^\//, ""));
          if (await fileExists(filePath) && ![".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".svg"].includes(path.extname(filePath).toLowerCase())) {
            const content = await readTextFileBestEffort(filePath);
            // 限制每个文件 8KB
            const truncated = content.length > 8192 ? content.slice(0, 8192) + "\n\n... [文件已截断]" : content;
            messages.splice(1, 0, {
              role: "user",
              content: `[文件: ${decodePossiblyMojibakeFilename(file.name)}]\n${truncated}`,
            });
          }
        } catch { /* skip unreadable files */ }
      }
    }

    // 调用 OpenAI 兼容接口
    const useModel = model || OPENAI_MODEL;

    if (!hasUsableOpenAiKey()) {
      res.write(`data: ${JSON.stringify({ error: "OPENAI_API_KEY not configured" })}\n\n`);
      res.end();
      return;
    }
    const authorization = getOpenAiAuthorizationHeader();

    const chatRes = await fetch(buildOpenAiUrl("chat/completions"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: authorization,
      },
      body: JSON.stringify(withOpenAiChatReasoning({
        model: useModel,
        messages,
        stream: true,
        temperature: 0.7,
        max_tokens: 4096,
      })),
      signal: AbortSignal.timeout(120_000),
    });

    if (!chatRes.ok) {
      const errText = await chatRes.text().catch(() => "Unknown error");
      res.write(`data: ${JSON.stringify({ error: `Upstream error: ${chatRes.status} - ${errText}` })}\n\n`);
      res.end();
      return;
    }

    // 透传 SSE 流
    const reader = chatRes.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed === "data: [DONE]") continue;
        if (!trimmed.startsWith("data: ")) continue;

        try {
          const json = JSON.parse(trimmed.slice(6));
          const delta = normalizeAiDelta(json.choices?.[0]?.delta?.content);
          if (delta) {
            res.write(`data: ${JSON.stringify({ text: delta, content: delta })}\n\n`);
          }
        } catch { /* skip malformed chunks */ }
      }
    }

    // 流结束标记
    res.write("data: [DONE]\n\n");
    res.end();
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    // 如果响应头已发送，通过 SSE 事件发送错误
    if (res.headersSent) {
      res.write(`data: ${JSON.stringify({ error: errMsg })}\n\n`);
      res.end();
    } else {
      res.status(500).json({ ok: false, error: errMsg });
    }
  }
});

// ── 在线文档编辑器 API ──────────────────────────────────────
// 文档数据存储在 storage/docs/ 目录，每个文档一个 JSON 文件
const docsStorageDir = path.join(projectRoot, "storage", "docs");
const docsMetaCache = {
  loaded: false,
  value: [],
  pending: null,
};
const defaultPrManagementDir = path.resolve(projectRoot, "..", "shared", "pr-management");
const prManagementDirCandidates = [
  process.env.PR_MANAGEMENT_DIR,
  process.env.SHARED_PR_MANAGEMENT_DIR,
  defaultPrManagementDir,
  "\\\\192.168.0.26\\www\\shared\\pr-management",
].filter(Boolean);
const prResourceConfigs = {
  products: {
    fileName: "products.json",
    collectionKey: "products",
    singularKey: "product",
    label: "product",
    idPrefix: "prod",
  },
  customers: {
    fileName: "customers.json",
    collectionKey: "customers",
    singularKey: "customer",
    label: "customer",
    idPrefix: "cust",
  },
  staff: {
    fileName: "staff.json",
    collectionKey: "staff",
    singularKey: "staff",
    label: "staff member",
    idPrefix: "staff",
  },
  schedule: {
    fileName: "pr-schedule.json",
    collectionKey: "schedules",
    singularKey: "schedule",
    label: "schedule",
    idPrefix: "schedule",
  },
};
const attendanceReportsFileName = "attendance-reports.json";
let prManagementDirPromise;

// 飞书开放平台配置
const FEISHU_APP_ID = process.env.FEISHU_APP_ID || "";
const FEISHU_APP_SECRET = process.env.FEISHU_APP_SECRET || "";
const FEISHU_API_BASE = "https://open.feishu.cn/open-apis";
const FEISHU_WEBHOOK_PATH = "/api/feishu/webhook";
const FEISHU_WEBHOOK_PUBLIC_BASE_URL = String(
  process.env.FEISHU_WEBHOOK_PUBLIC_BASE_URL
  || process.env.PUBLIC_BASE_URL
  || "https://www.xiaoyingying.top",
).trim().replace(/\/+$/, "");
const FEISHU_WEBHOOK_VERIFICATION_TOKEN = String(
  process.env.FEISHU_WEBHOOK_VERIFICATION_TOKEN
  || process.env.FEISHU_VERIFICATION_TOKEN
  || "",
).trim();
const FEISHU_WEBHOOK_ENCRYPT_KEY = String(
  process.env.FEISHU_WEBHOOK_ENCRYPT_KEY
  || process.env.FEISHU_ENCRYPT_KEY
  || "",
).trim();

// 飞书 tenant_access_token 管理
let feishuToken = { value: "", expiresAt: 0 };

function buildAbsoluteUrl(baseUrl, pathname) {
  if (!baseUrl) return pathname || "";
  const normalizedPath = pathname?.startsWith("/") ? pathname : `/${pathname || ""}`;
  return `${baseUrl}${normalizedPath}`;
}

function getFeishuWebhookValidationMode() {
  if (FEISHU_WEBHOOK_ENCRYPT_KEY) return "signature";
  if (FEISHU_WEBHOOK_VERIFICATION_TOKEN) return "verification_token";
  return "none";
}

/**
 * 获取飞书 tenant_access_token（自动缓存 + 过期刷新）
 */
async function getFeishuToken() {
  const now = Date.now();
  // 提前 5 分钟刷新
  if (feishuToken.value && feishuToken.expiresAt > now + 300000) {
    return feishuToken.value;
  }
  try {
    const resp = await fetch(`${FEISHU_API_BASE}/auth/v3/tenant_access_token/internal`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        app_id: FEISHU_APP_ID,
        app_secret: FEISHU_APP_SECRET,
      }),
    });
    const data = await resp.json();
    if (data.code !== 0) {
      console.error("[Feishu] Failed to get token:", data.msg);
      return null;
    }
    feishuToken.value = data.tenant_access_token;
    feishuToken.expiresAt = now + (data.expire || 7200) * 1000;
    console.log("[Feishu] Token refreshed, expires at", new Date(feishuToken.expiresAt).toISOString());
    return feishuToken.value;
  } catch (err) {
    console.error("[Feishu] Token request error:", err.message);
    return null;
  }
}

/**
 * 调用飞书 API（自动附带 token，处理 401 重试）
 */
async function feishuApi(apiPath, options = {}) {
  const token = await getFeishuToken();
  if (!token) throw new Error("无法获取飞书 access_token");

  const url = apiPath.startsWith("http") ? apiPath : `${FEISHU_API_BASE}${apiPath}`;
  const resp = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });

  const data = await resp.json();
  // Token 过期自动重试一次
  if (data.code === 99991668 || data.code === 99991663) {
    console.log("[Feishu] Token expired, refreshing...");
    feishuToken.value = "";
    const newToken = await getFeishuToken();
    if (!newToken) throw new Error("刷新 token 后仍然失败");
    const retryResp = await fetch(url, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${newToken}`,
        ...(options.headers || {}),
      },
    });
    return retryResp.json();
  }
  return data;
}

async function feishuDownload(apiPath, options = {}) {
  const url = apiPath.startsWith("http") ? apiPath : `${FEISHU_API_BASE}${apiPath}`;
  const doFetch = async (accessToken) => fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Authorization": `Bearer ${accessToken}`,
      ...(options.headers || {}),
    },
  });

  const token = await getFeishuToken();
  if (!token) throw new Error("鏃犳硶鑾峰彇椋炰功 access_token");

  let response = await doFetch(token);
  if (response.status !== 401) {
    return response;
  }

  feishuToken.value = "";
  const refreshedToken = await getFeishuToken();
  if (!refreshedToken) {
    return response;
  }

  response = await doFetch(refreshedToken);
  return response;
}

function buildFeishuProxyPath(kind, token) {
  return `/api/feishu/proxy/${kind}/${encodeURIComponent(token)}`;
}

function hasFeishuAssetBlocks(blocks) {
  return Array.isArray(blocks) && blocks.some((block) => (
    block?.block_type === "image" || block?.block_type === "file"
  ));
}

async function proxyFeishuMedia(req, res, token, mode = "file") {
  const query = new URLSearchParams();
  if (typeof req.query?.extra === "string" && req.query.extra.trim()) {
    query.set("extra", req.query.extra.trim());
  }
  const apiPath = `/drive/v1/medias/${encodeURIComponent(token)}/download${query.size ? `?${query}` : ""}`;
  const upstream = await feishuDownload(apiPath, {
    headers: req.headers.range ? { Range: req.headers.range } : {},
  });

  if (!upstream.ok) {
    const errText = await upstream.text().catch(() => "");
    const detail = errText || `HTTP ${upstream.status}`;
    return res.status(upstream.status).json({
      ok: false,
      error: `Feishu media proxy failed: ${detail}`,
    });
  }

  for (const header of [
    "content-type",
    "content-length",
    "cache-control",
    "etag",
    "last-modified",
    "accept-ranges",
    "content-range",
  ]) {
    const value = upstream.headers.get(header);
    if (value) {
      res.setHeader(header, value);
    }
  }

  if (mode === "file") {
    const disposition = upstream.headers.get("content-disposition") || `attachment; filename="${token}"`;
    res.setHeader("content-disposition", disposition);
  }

  res.status(upstream.status);

  if (!upstream.body) {
    const buffer = Buffer.from(await upstream.arrayBuffer());
    return res.end(buffer);
  }

  Readable.fromWeb(upstream.body).on("error", (error) => {
    console.error("[Feishu Proxy] stream error:", error.message);
    if (!res.headersSent) {
      res.status(502).end("Feishu media proxy stream error");
    } else {
      res.end();
    }
  }).pipe(res);
}

/**
 * 从飞书拉取文档原始 Block 数据
 * API: GET /docx/v1/documents/:document_id/blocks
 * @param {string} documentId - 飞书文档 ID（如 doxcnXXXX）
 * @returns {object} { blocks: [...], document: {...} }
 */
async function fetchFeishuDocRaw(documentId) {
  // 分页拉取所有 blocks
  let allBlocks = [];
  let pageToken = null;
  let documentInfo = null;

  do {
    let url = `/docx/v1/documents/${documentId}/blocks?page_size=500`;
    if (pageToken) url += `&page_token=${pageToken}`;

    const data = await feishuApi(url);
    if (data.code !== 0) {
      throw new Error(`飞书 API 错误: code=${data.code} msg=${data.msg}`);
    }

    if (!documentInfo && data.data?.document) {
      documentInfo = data.data.document;
    }

    const items = data.data?.items || [];
    allBlocks = allBlocks.concat(items);
    pageToken = data.data?.page_token || null;
  } while (pageToken);

  return { blocks: allBlocks, document: documentInfo };
}

/**
 * 从飞书拉取文档的纯文本/Markdown 内容
 * API: GET /docx/v1/documents/:document_id/raw_content
 * 返回的是飞书自定义的 Markdown 格式，可以直接用
 */
async function fetchFeishuDocMarkdown(documentId) {
  const data = await feishuApi(`/docx/v1/documents/${documentId}/raw_content`);
  if (data.code !== 0) {
    throw new Error(`飞书 API 错误: code=${data.code} msg=${data.msg}`);
  }
  return data.data?.content || "";
}

/**
 * 将飞书原始 Block 数据转换为 HTML
 * 支持常见块类型：text/heading/ordered_list/unordered_list/bullet/code/table/quote/divider/image
 */
function blocksToHtml(blocks) {
  if (!blocks || !blocks.length) return "";

  // 建立父子关系映射
  const blockMap = {};
  for (const b of blocks) {
    blockMap[b.block_id] = b;
  }

  // 只处理顶层块（没有 parent_id 或 parent_id 为文档本身的）
  const docId = blocks[0]?.document_id;
  const topLevel = blocks.filter(b => !b.parent_id || b.parent_id === docId);

  let html = "";
  for (const block of topLevel) {
    html += renderBlock(block, blockMap);
  }
  return html;
}

/**
 * 渲染单个 Block 为 HTML
 */
function renderBlock(block, blockMap) {
  const type = block.block_type;
  const info = block[type] || {};

  switch (type) {
    case "page":
    case "text": {
      return renderTextElements(info.elements || [], blockMap);
    }

    case "heading1": return `<h1>${renderTextElements(info.elements || [], blockMap)}</h1>`;
    case "heading2": return `<h2>${renderTextElements(info.elements || [], blockMap)}</h2>`;
    case "heading3": return `<h3>${renderTextElements(info.elements || [], blockMap)}</h3>`;
    case "heading4": return `<h4>${renderTextElements(info.elements || [], blockMap)}</h4>`;
    case "heading5": return `<h5>${renderTextElements(info.elements || [], blockMap)}</h5>`;
    case "heading6": return `<h6>${renderTextElements(info.elements || [], blockMap)}</h6>`;
    case "heading7": return `<h6>${renderTextElements(info.elements || [], blockMap)}</h6>`;
    case "heading8": return `<h6>${renderTextElements(info.elements || [], blockMap)}</h6>`;
    case "heading9": return `<h6>${renderTextElements(info.elements || [], blockMap)}</h6>`;

    case "bullet": {
      // 无序列表
      const children = block.children ? block.children.map(cid => renderBlock(blockMap[cid], blockMap)).join("") : "";
      return `<li>${renderTextElements(info.elements || [], blockMap)}${children}</li>`;
    }

    case "ordered": {
      const children = block.children ? block.children.map(cid => renderBlock(blockMap[cid], blockMap)).join("") : "";
      return `<li>${renderTextElements(info.elements || [], blockMap)}${children}</li>`;
    }

    case "todo": {
      const checked = info.done ? " checked" : "";
      return `<label><input type="checkbox"${checked} disabled /> ${renderTextElements(info.elements || [], blockMap)}</label>`;
    }

    case "quote": {
      const children = block.children ? block.children.map(cid => renderBlock(blockMap[cid], blockMap)).join("") : "";
      return `<blockquote>${renderTextElements(info.elements || [], blockMap)}${children}</blockquote>`;
    }

    case "code": {
      const lang = info.language || "";
      return `<pre><code class="language-${lang}">${escapeHtml(info.elements?.map(e => e.text_run?.content || "").join("") || "")}</code></pre>`;
    }

    case "divider": {
      return `<hr />`;
    }

    case "table": {
      const rows = [];
      // 找到表格的子块
      if (block.children) {
        for (const cid of block.children) {
          const cellBlock = blockMap[cid];
          if (!cellBlock) continue;
          const cellInfo = cellBlock.table_cell || {};
          // 简化处理：把所有 cell 串成一行
          const cellContent = renderBlock(cellBlock, blockMap);
          // 根据列宽尝试分行（简化处理）
          rows.push(cellContent);
        }
      }
      // 表格属性
      const colLen = info.property?.column_size || Math.ceil(rows.length / (info.property?.row_size || 1)) || 1;
      let tableHtml = "<table>";
      let htmlRows = [];
      for (let i = 0; i < rows.length; i += colLen) {
        const isHeader = i === 0;
        const tag = isHeader ? "th" : "td";
        const rowCells = rows.slice(i, i + colLen).map(c => `<${tag}>${c}</${tag}>`).join("");
        htmlRows.push(`<tr>${rowCells}</tr>`);
      }
      tableHtml += htmlRows.join("") + "</table>";
      return tableHtml;
    }

    case "table_cell": {
      const children = block.children ? block.children.map(cid => renderBlock(blockMap[cid], blockMap)).join("") : "";
      return children || renderTextElements(info.elements || [], blockMap);
    }

    case "image": {
      const token = info.token;
      const name = info.name || "图片";
      return `<img src="${buildFeishuProxyPath("image", token)}" alt="${escapeHtml(name)}" loading="lazy" data-feishu-token="${escapeHtml(token)}" />`;
    }

    case "file": {
      const name = info.name || "文件";
      const token = info.token;
      return `<p>📎 <a href="${buildFeishuProxyPath("file", token)}" target="_blank" rel="noopener noreferrer" data-feishu-file-token="${escapeHtml(token)}">${escapeHtml(name)}</a></p>`;
    }

    case "note": {
      return `<p style="color:#8b8b8b;font-size:12px">${renderTextElements(info.elements || [], blockMap)}</p>`;
    }

    case "callout": {
      const emoji = info.style?.bg === 1 ? "💡" : "📌";
      return `<blockquote>${emoji} ${renderTextElements(info.elements || [], blockMap)}</blockquote>`;
    }

    default:
      // 未知类型，尝试提取文本
      if (info.elements) {
        return renderTextElements(info.elements, blockMap);
      }
      return "";
  }
}

/**
 * 渲染飞书 TextElement 数组为 HTML
 * 支持类型：text_run / mention_user / mention_doc / a（超链接）
 */
function renderTextElements(elements, blockMap) {
  if (!elements) return "";
  return elements.map(el => {
    if (el.text_run) {
      let text = escapeHtml(el.text_run.content || "");
      // 处理内联样式
      const style = el.text_run.text_element_style || {};
      if (style.bold) text = `<strong>${text}</strong>`;
      if (style.italic) text = `<em>${text}</em>`;
      if (style.underline) text = `<u>${text}</u>`;
      if (style.strikethrough) text = `<s>${text}</s>`;
      if (style.inline_code) text = `<code>${text}</code>`;
      if (style.link) {
        text = `<a href="${escapeHtml(style.link.url)}" target="_blank">${text}</a>`;
      }
      return text;
    }
    if (el.mention_user) {
      return `<span style="color:var(--brand)">@${escapeHtml(el.mention_user.user_id || "")}</span>`;
    }
    if (el.mention_doc) {
      return `<a href="#" data-feishu-doc="${el.mention_doc.token}">📎${escapeHtml(el.mention_doc.title || "")}</a>`;
    }
    if (el.a) {
      return `<a href="${escapeHtml(el.a.url)}" target="_blank">${escapeHtml(el.a.text || "")}</a>`;
    }
    return "";
  }).join("");
}

/**
 * HTML 转义
 */
function escapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * 将飞书 Markdown 转换为 HTML（简易版，用于 raw_content API 返回的内容）
 * 飞书 Markdown 格式与标准 Markdown 基本兼容
 */
function feishuMarkdownToHtml(md) {
  if (!md) return "";
  let html = md;
  // 标题
  html = html.replace(/^### (.*$)/gm, "<h3>$1</h3>");
  html = html.replace(/^## (.*$)/gm, "<h2>$1</h2>");
  html = html.replace(/^# (.*$)/gm, "<h1>$1</h1>");
  // 加粗 / 斜体
  html = html.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/\*(.*?)\*/g, "<em>$1</em>");
  // 行内代码
  html = html.replace(/`(.*?)`/g, "<code>$1</code>");
  // 分割线
  html = html.replace(/^---$/gm, "<hr />");
  // 引用
  html = html.replace(/^> (.*$)/gm, "<blockquote>$1</blockquote>");
  // 无序列表
  html = html.replace(/^- (.*$)/gm, "<li>$1</li>");
  // 段落（把连续的非标签行包裹在 <p> 中）
  html = html.replace(/^(?!<[hblodu]|<li|<hr|<code|<strong|<em|<block)(.*\S.*)$/gm, "<p>$1</p>");
  // 清理多余空行
  html = html.replace(/\n{2,}/g, "\n");
  return html;
}

/**
 * 从飞书同步文档内容并更新本地存储
 * 优先使用 raw_content API（返回 Markdown），失败时回退到 blocks API
 * @param {object} doc - 文档元数据对象
 * @returns {boolean} 是否成功
 */
function normalizeImportedText(value) {
  return ensureString(value)
    .normalize("NFC")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/\t/g, " ")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function plainTextToHtml(text) {
  const normalized = normalizeImportedText(text);
  if (!normalized) {
    return "";
  }

  return normalized
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, "<br />")}</p>`)
    .join("");
}

function stripHtmlToText(html) {
  return normalizeImportedText(
    ensureString(html)
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  );
}

function summarizeFeishuFolderChildText(value, fallback = "") {
  const normalized = normalizeImportedText(value || fallback);
  if (!normalized) {
    return "";
  }

  const compact = normalized
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join(" ");

  return compact.length > 180 ? `${compact.slice(0, 180)}...` : compact;
}

function buildFeishuFolderItemRecord(entry, extra = {}) {
  const title = ensureString(extra.title || entry?.title || "Feishu item");
  const text = normalizeImportedText(extra.text || "");
  const html = ensureString(extra.html || "");
  const fallbackSummary = text || stripHtmlToText(html);

  return {
    title,
    href: ensureString(extra.href || entry?.href || ""),
    kind: ensureString(extra.kind || entry?.kind || "item"),
    note: ensureString(extra.note || ""),
    summary: ensureString(extra.summary || summarizeFeishuFolderChildText(fallbackSummary, title)),
    text,
    html,
    fileName: ensureString(extra.fileName || ""),
    fileUrl: ensureString(extra.fileUrl || ""),
    parser: ensureString(extra.parser || ""),
    method: ensureString(extra.method || ""),
    linkType: ensureString(extra.linkType || extra.kind || entry?.kind || ""),
    hasLocalContent: Boolean(extra.hasLocalContent ?? (html || text || extra.fileUrl)),
    error: ensureString(extra.error || ""),
    importedAt: ensureString(extra.importedAt || new Date().toISOString()),
  };
}

function sanitizeImportedFilename(fileName, fallbackExt = ".bin") {
  const parsed = path.parse(decodePossiblyMojibakeFilename(ensureString(fileName)));
  const baseName = sanitizeName(parsed.name) || "feishu-import";
  const ext = parsed.ext || fallbackExt;
  return `${baseName}${ext}`;
}

function excelCellToText(value) {
  if (value == null) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.map(excelCellToText).filter(Boolean).join(" ");
  }
  if (typeof value === "object") {
    if (Array.isArray(value.richText)) {
      return value.richText.map((part) => ensureString(part?.text)).join("");
    }
    if (value.text != null) return excelCellToText(value.text);
    if (value.result != null) return excelCellToText(value.result);
    if (value.hyperlink && value.text) return `${excelCellToText(value.text)} ${excelCellToText(value.hyperlink)}`;
    if (value.formula && value.result != null) return excelCellToText(value.result);
    if (value.error) return ensureString(value.error);
    return "";
  }
  return String(value);
}

function trimTrailingEmptyCells(cells = []) {
  const next = Array.isArray(cells) ? [...cells] : [];
  while (next.length && !ensureString(next[next.length - 1]).trim()) {
    next.pop();
  }
  return next;
}

function normalizeTableHeader(value = "") {
  return ensureString(value).replace(/\s+/g, "").replace(/[：:]+$/, "").trim();
}

async function buildWorkbookImport(filePath, metadata = {}) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);

  const htmlParts = [];
  const textParts = [];
  const tables = [];
  let sheetCount = 0;

  workbook.eachSheet((sheet) => {
    sheetCount += 1;
    const rows = [];
    sheet.eachRow({ includeEmpty: true }, (row) => {
      const values = trimTrailingEmptyCells(row.values.slice(1).map(excelCellToText));
      if (values.some((value) => value.trim())) {
        rows.push(values);
      }
    });

    const limitedRows = rows.slice(0, 200);
    htmlParts.push(`<section><h2>${escapeHtml(sheet.name)}</h2>`);
    if (!limitedRows.length) {
      htmlParts.push("<p>This sheet is empty.</p></section>");
      return;
    }

    htmlParts.push("<table>");
    limitedRows.forEach((cells, rowIndex) => {
      const tag = rowIndex === 0 ? "th" : "td";
      const rowHtml = cells.map((cell) => `<${tag}>${escapeHtml(cell)}</${tag}>`).join("");
      htmlParts.push(`<tr>${rowHtml}</tr>`);
    });
    htmlParts.push("</table>");
    if (rows.length > limitedRows.length) {
      htmlParts.push(`<p>Only the first ${limitedRows.length} rows were imported from this sheet.</p>`);
    }
    htmlParts.push("</section>");

    const headerIndex = limitedRows.findIndex((cells) => cells.filter((cell) => ensureString(cell).trim()).length >= 2);
    if (headerIndex >= 0) {
      const headers = limitedRows[headerIndex].map(normalizeTableHeader);
      const dataRows = limitedRows
        .slice(headerIndex + 1)
        .map((cells) => headers.map((_, index) => ensureString(cells[index] || "").trim()))
        .filter((cells) => cells.some(Boolean));
      tables.push({
        sheet: sheet.name,
        headers,
        rows: dataRows.slice(0, 120),
      });
    }

    textParts.push(`${sheet.name}\n${limitedRows.map((cells) => cells.join(" | ")).join("\n")}`);
  });

  return {
    title: metadata.title || path.parse(filePath).name || "Feishu Workbook",
    html: sheetCount ? htmlParts.join("") : "<p>Workbook is empty.</p>",
    text: normalizeImportedText(textParts.join("\n\n")),
    fileName: path.basename(filePath),
    fileUrl: metadata.fileUrl || buildWorkspaceUploadUrl(filePath),
    parser: "exceljs",
    tables,
  };
}

async function parseImportedFile(filePath, metadata = {}) {
  const ext = path.extname(filePath).toLowerCase();
  const fileUrl = metadata.fileUrl || buildWorkspaceUploadUrl(filePath);
  const fallbackTitle = metadata.title || path.parse(filePath).name || "Feishu Import";

  if (ext === ".docx") {
    const [htmlResult, textResult] = await Promise.all([
      mammoth.convertToHtml({ path: filePath }),
      mammoth.extractRawText({ path: filePath }),
    ]);
    const text = normalizeImportedText(textResult.value);
    return {
      title: fallbackTitle,
      html: htmlResult.value || plainTextToHtml(text),
      text,
      fileName: path.basename(filePath),
      fileUrl,
      parser: "mammoth",
    };
  }

  if (ext === ".pdf") {
    const parser = new PDFParse({ data: await fs.readFile(filePath) });
    try {
      const result = await parser.getText();
      const text = normalizeImportedText(result.text);
      return {
        title: fallbackTitle,
        html: plainTextToHtml(text),
        text,
        fileName: path.basename(filePath),
        fileUrl,
        parser: "pdf-parse",
      };
    } finally {
      await parser.destroy().catch(() => {});
    }
  }

  if (ext === ".xlsx" || ext === ".xlsm") {
    return buildWorkbookImport(filePath, { title: fallbackTitle, fileUrl });
  }

  if (ext === ".html" || ext === ".htm") {
    const raw = await readTextFileBestEffort(filePath);
    const bodyMatch = raw.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    const html = (bodyMatch?.[1] || raw).trim();
    return {
      title: fallbackTitle,
      html,
      text: stripHtmlToText(html),
      fileName: path.basename(filePath),
      fileUrl,
      parser: "html",
    };
  }

  if (ext === ".md" || ext === ".markdown") {
    const raw = await readTextFileBestEffort(filePath);
    const text = normalizeImportedText(raw);
    return {
      title: fallbackTitle,
      html: feishuMarkdownToHtml(raw),
      text,
      fileName: path.basename(filePath),
      fileUrl,
      parser: "markdown",
    };
  }

  if (ext === ".json") {
    const raw = await readTextFileBestEffort(filePath);
    let formatted = raw;
    try {
      formatted = JSON.stringify(JSON.parse(raw), null, 2);
    } catch {
      formatted = raw;
    }
    return {
      title: fallbackTitle,
      html: `<pre>${escapeHtml(formatted)}</pre>`,
      text: normalizeImportedText(formatted),
      fileName: path.basename(filePath),
      fileUrl,
      parser: "json",
    };
  }

  if ([".txt", ".csv", ".tsv"].includes(ext)) {
    const raw = await readTextFileBestEffort(filePath);
    const text = normalizeImportedText(raw);
    return {
      title: fallbackTitle,
      html: plainTextToHtml(text),
      text,
      fileName: path.basename(filePath),
      fileUrl,
      parser: "text",
    };
  }

  if ([".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".svg"].includes(ext)) {
    return {
      title: fallbackTitle,
      html: fileUrl
        ? `<figure><img src="${fileUrl}" alt="${escapeHtml(fallbackTitle)}" loading="lazy" /><figcaption>${escapeHtml(fallbackTitle)}</figcaption></figure>`
        : `<p>${escapeHtml(fallbackTitle)}</p>`,
      text: fallbackTitle,
      fileName: path.basename(filePath),
      fileUrl,
      parser: "image",
    };
  }

  const linkHtml = fileUrl
    ? `<p><a href="${fileUrl}" target="_blank" rel="noopener noreferrer">${escapeHtml(path.basename(filePath))}</a></p>`
    : "";
  return {
    title: fallbackTitle,
    html: `${linkHtml}<p>Imported file is available locally, but this format is not auto-parsed yet.</p>`,
    text: fallbackTitle,
    fileName: path.basename(filePath),
    fileUrl,
    parser: "binary",
  };
}

function resolveWorkspaceStaticFilePath(fileUrl, urlPrefix, rootDir) {
  const normalizedUrl = ensureString(fileUrl).trim();
  if (!normalizedUrl.startsWith(urlPrefix)) {
    return "";
  }
  const relativePath = normalizedUrl
    .slice(urlPrefix.length)
    .split("/")
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    })
    .join(path.sep);
  if (!relativePath) {
    return "";
  }
  const resolvedPath = path.resolve(rootDir, relativePath);
  return isPathWithin(rootDir, resolvedPath) ? resolvedPath : "";
}

function resolveWorkspaceFileReference(fileRef = {}) {
  const url = ensureString(fileRef?.url).trim();
  if (url) {
    const uploadPath = resolveWorkspaceStaticFilePath(url, "/uploads/", uploadsDir);
    if (uploadPath) {
      return {
        id: ensureString(fileRef.id).trim() || `uploads:${path.basename(uploadPath)}`,
        name: ensureString(fileRef.name).trim() || path.basename(uploadPath),
        url,
        localPath: uploadPath,
      };
    }

    const generatedPath = resolveWorkspaceStaticFilePath(url, "/generated/", generatedDir);
    if (generatedPath) {
      return {
        id: ensureString(fileRef.id).trim() || `generated:${path.basename(generatedPath)}`,
        name: ensureString(fileRef.name).trim() || path.basename(generatedPath),
        url,
        localPath: generatedPath,
      };
    }
  }

  const id = ensureString(fileRef?.id).trim();
  if (!id.includes(":")) {
    return null;
  }

  const [dirName, fileName] = id.split(":");
  if (!dirName || !fileName) {
    return null;
  }

  const rootDir = dirName === "uploads" ? uploadsDir : dirName === "generated" ? generatedDir : null;
  if (!rootDir) {
    return null;
  }

  const localPath = path.resolve(rootDir, fileName);
  if (!isPathWithin(rootDir, localPath)) {
    return null;
  }

  return {
    id,
    name: ensureString(fileRef.name).trim() || path.basename(localPath),
    url: dirName === "uploads" ? buildWorkspaceUploadUrl(localPath) : `/generated/${encodeURIComponent(path.basename(localPath))}`,
    localPath,
  };
}

function compactSopSentence(text) {
  return ensureString(text)
    .replace(/^\s*(?:[-*•]+|\d+[.)、]|\(?[一二三四五六七八九十]+\)?[、.]?)\s*/u, "")
    .replace(/\s+/g, " ")
    .replace(/[：:;；]+$/g, "")
    .trim();
}

function buildSopSentencesFromText(text) {
  const raw = normalizeImportedText(text);
  if (!raw) return [];

  const lines = raw
    .split(/\r?\n+/)
    .map((line) => compactSopSentence(line))
    .filter(Boolean);

  const candidates = [];
  const seen = new Set();

  for (const line of lines) {
    if (line.length < 6 || line.length > 80) continue;
    if (/\[object Object\]/i.test(line)) continue;
    if (isLikelyTableHeaderLine(line)) continue;
    const normalized = line.toLowerCase();
    if (seen.has(normalized)) continue;
    const explicitStep = /^\d/.test(line) || /^(?:先|再|随后|然后|最后|及时|立即)/.test(line);
    const keywordStep = /(检查|确认|整理|提交|同步|跟进|复盘|建立|输出|记录|安排|监测|评估|沟通|导出|汇总|更新|归档|处理)/.test(line);
    if (!explicitStep && !keywordStep) continue;
    seen.add(normalized);
    candidates.push(line);
  }

  if (candidates.length >= 3) {
    return candidates.slice(0, 8);
  }

  const fallbackSegments = raw
    .split(/[。！？!?；;\n]+/)
    .map((segment) => compactSopSentence(segment))
    .filter((segment) => segment.length >= 8 && segment.length <= 80);

  for (const segment of fallbackSegments) {
    const normalized = segment.toLowerCase();
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    candidates.push(segment);
    if (candidates.length >= 8) break;
  }

  return candidates.slice(0, 8);
}

function isLikelyTableHeaderLine(line = "") {
  const normalized = ensureString(line).replace(/\s+/g, "").toLowerCase();
  if (!normalized) return false;
  const headerTokens = ["序号", "标题内容", "原文链接", "来源网站", "日期", "原文作者", "媒体信息", "原发/转发", "名称", "所有者", "修改时间"];
  const hits = headerTokens.filter((token) => normalized.includes(token.toLowerCase())).length;
  return hits >= 2 || /^(序号|标题|标题内容|原文链接|来源网站|日期|原文作者|媒体信息|原发\/转发)(\||｜|,|，|、)/.test(normalized);
}

function tableHasAnyHeader(table, patterns = []) {
  const headers = Array.isArray(table?.headers) ? table.headers : [];
  return headers.some((header) => patterns.some((pattern) => pattern.test(header)));
}

function buildSopStepsFromTables(tables = [], area = "operations") {
  const firstUseful = tables.find((table) => Array.isArray(table?.headers) && table.headers.length >= 2);
  if (!firstUseful) return [];

  const headers = firstUseful.headers.join(" | ");
  const rows = Array.isArray(firstUseful.rows) ? firstUseful.rows : [];
  const sampleTitleIndex = firstUseful.headers.findIndex((header) => /标题|内容|事项|问题|任务|名称|客户|产品/i.test(header));
  const sampleTitles = rows
    .map((row) => ensureString(row?.[sampleTitleIndex] || ""))
    .filter((item) => item && !isLikelyTableHeaderLine(item))
    .slice(0, 3);

  if (tableHasAnyHeader(firstUseful, [/原文链接/, /媒体信息/, /来源网站/, /原发/, /转发/, /舆情/, /标题内容/])) {
    return [
      { text: "核验表格字段完整性，确认标题、来源、日期、链接等关键列可用", owner: "舆情值班", check: "关键列不为空，链接可打开", risk: "字段缺失时先回查原表或原文链接" },
      { text: `筛选重点舆情线索${sampleTitles.length ? `：${sampleTitles.join("；")}` : ""}`, owner: "舆情值班", check: "去重后形成重点清单", risk: "同源重复信息合并处理" },
      { text: "按影响范围、媒体级别和传播风险标注优先级", owner: "舆情负责人", check: "每条线索都有高/中/低优先级", risk: "高风险线索即时升级" },
      { text: "打开原文链接核对事实，补充截图、发布时间和作者信息", owner: "舆情值班", check: "证据链完整", risk: "链接失效时保留快照并记录缺口" },
      { text: "输出处理建议和对外口径，分配到任务看板跟进", owner: "公关负责人", check: "任务有负责人、截止时间和产出物", risk: "无法判断时提交负责人复核" },
      { text: "回写处置状态并归档复盘，沉淀后续监测关键词", owner: "运营负责人", check: "已归档并形成复盘记录", risk: "持续发酵时重新进入监测流程" },
    ];
  }

  if (tableHasAnyHeader(firstUseful, [/客户/, /试用/, /续费/, /下单/, /跟进/, /意向/])) {
    return [
      { text: "整理客户名称、下单时间、试用状态和当前跟进人", owner: "客户负责人", check: "客户档案字段完整", risk: "信息缺失时先补录再推进" },
      { text: "按续费意向和到期时间划分优先级", owner: "客户负责人", check: "高优客户有下一步动作", risk: "临期客户当天提醒" },
      { text: "补齐跟进记录和异议点，生成续费沟通方案", owner: "销售运营", check: "沟通方案可执行", risk: "价格/功能异议同步产品负责人" },
      { text: "安排回访并回写结果到客户管理页面", owner: "客户负责人", check: "回访记录已留存", risk: "无响应客户设置二次提醒" },
    ];
  }

  if (tableHasAnyHeader(firstUseful, [/排班/, /考勤/, /绩效/, /晋升/, /人员/, /同事/])) {
    return [
      { text: "核对人员名单、排班周期和岗位职责", owner: "运营组长", check: "人员与班次一一对应", risk: "缺班时先安排替补" },
      { text: "同步考勤、绩效和异常事项，标记需要跟进的人", owner: "运营负责人", check: "异常事项有处理动作", risk: "连续异常升级主管" },
      { text: "生成本周排班和任务分配清单", owner: "运营组长", check: "任务有负责人和截止时间", risk: "冲突班次及时调整" },
      { text: "归档结果并同步到任务看板", owner: "运营负责人", check: "看板状态与表格一致", risk: "变更后通知相关人员" },
    ];
  }

  if (tableHasAnyHeader(firstUseful, [/产品/, /价格/, /功能/, /套餐/, /版本/])) {
    return [
      { text: "整理产品名称、核心功能、价格和适用客户", owner: "产品负责人", check: "产品信息字段完整", risk: "价格缺失时标记待确认" },
      { text: "对比产品差异，补齐客户使用场景", owner: "产品经理", check: "差异点清晰", risk: "功能边界不清时拉产品复核" },
      { text: "输出产品跟进动作和销售话术", owner: "运营负责人", check: "可直接用于沟通", risk: "涉及承诺的内容先审批" },
      { text: "更新产品管理页面并安排后续提醒", owner: "运营负责人", check: "页面已同步，提醒已创建", risk: "重要客户单独标记" },
    ];
  }

  return [
    { text: `识别表格结构：${headers}`, owner: inferSopOwner(headers, area), check: "明确关键字段和数据来源", risk: "表头不清时先人工确认" },
    { text: "筛选有效数据行，剔除空行、表头行和重复行", owner: "运营负责人", check: "只保留可处理记录", risk: "疑似重复项合并" },
    { text: "按业务优先级拆解处理动作", owner: "运营负责人", check: "每项动作可执行", risk: "缺字段的记录进入待确认" },
    { text: "生成任务并回写处理状态", owner: "运营负责人", check: "任务闭环", risk: "未完成项进入提醒" },
  ];
}

function inferSopArea(text = "") {
  const normalized = ensureString(text).toLowerCase();
  const scoreByArea = {
    products: 0,
    customers: 0,
    monitoring: 0,
    operations: 0,
    crisis: 0,
  };

  const keywordGroups = {
    products: ["产品", "报价", "功能", "定价", "套餐", "交付", "方案"],
    customers: ["客户", "续费", "试用", "下单", "拜访", "商机", "意向", "跟进"],
    monitoring: ["舆情", "监测", "媒体", "品牌", "风险", "话题", "热点", "传播"],
    operations: ["运营", "排班", "绩效", "考勤", "晋升", "同事", "复盘", "值班"],
    crisis: ["危机", "投诉", "负面", "公关", "声明", "澄清", "应急", "雷达"],
  };

  Object.entries(keywordGroups).forEach(([area, keywords]) => {
    keywords.forEach((keyword) => {
      if (normalized.includes(keyword.toLowerCase())) {
        scoreByArea[area] += 1;
      }
    });
  });

  return Object.entries(scoreByArea).sort((left, right) => right[1] - left[1])[0]?.[0] || "operations";
}

function inferSopOwner(stepText, area) {
  const normalized = ensureString(stepText).toLowerCase();
  if (area === "monitoring" || area === "crisis") {
    if (/声明|口径|回应|公关/.test(normalized)) return "公关负责人";
    if (/监测|检查|确认|舆情|媒体/.test(normalized)) return "舆情值班";
  }
  if (area === "customers") {
    return /续费|试用|跟进|沟通/.test(normalized) ? "客户负责人" : "销售运营";
  }
  if (area === "products") {
    return /报价|定价/.test(normalized) ? "产品负责人" : "产品经理";
  }
  if (area === "operations") {
    return /考勤|排班/.test(normalized) ? "运营组长" : "运营负责人";
  }
  return "待分配";
}

function buildSopSummary(text, sourceNames = []) {
  const compact = normalizeImportedText(text).replace(/\s+/g, " ").trim();
  const lead = compact
    .split(/[。！？!?]/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 2)
    .join("；");
  if (lead) {
    return lead.slice(0, 120);
  }
  if (sourceNames.length) {
    return `根据 ${sourceNames.join("、")} 自动整理的 SOP 草案。`;
  }
  return "根据上传内容自动整理的 SOP 草案。";
}

function buildSopDraftFromParsedSources(parsedSources, options = {}) {
  const sources = Array.isArray(parsedSources) ? parsedSources : [];
  const sourceNames = sources.map((item) => item.fileName || item.name).filter(Boolean);
  const combinedText = normalizeImportedText(
    sources
      .map((item) => item.text || stripHtmlToText(item.html || ""))
      .filter(Boolean)
      .join("\n\n"),
  );
  const area = inferSopArea(`${options.title || ""}\n${sourceNames.join("\n")}\n${combinedText}`);
  const areaLabel = {
    products: "产品管理",
    customers: "客户管理",
    monitoring: "舆情监测",
    operations: "运营工作",
    crisis: "危机响应",
  }[area] || "运营工作";
  const tag = {
    products: "产品流程",
    customers: "客户跟进",
    monitoring: "舆情监测",
    operations: "运营协同",
    crisis: "危机处理",
  }[area] || "自动生成";

  const tables = sources.flatMap((item) => Array.isArray(item.tables) ? item.tables : []);
  const tableSteps = buildSopStepsFromTables(tables, area);
  const stepTexts = tableSteps.length ? [] : buildSopSentencesFromText(combinedText);
  const steps = tableSteps.length
    ? tableSteps.map((step, index) => ({
      n: index + 1,
      text: step.text,
      owner: step.owner || inferSopOwner(step.text, area),
      check: step.check || "",
      risk: step.risk || "",
    }))
    : stepTexts.map((text, index) => ({
      n: index + 1,
      text,
      owner: inferSopOwner(text, area),
      check: "",
      risk: "",
    }));

  return {
    title: ensureString(options.title).trim() || sourceNames[0]?.replace(/\.[^.]+$/, "") || `${areaLabel} SOP 草案`,
    area,
    areaLabel,
    tag,
    summary: tableSteps.length
      ? `已识别 ${tables.length} 张结构化表格，按业务字段自动生成处理 SOP，已避开表头行。`
      : buildSopSummary(combinedText, sourceNames),
    analysisMode: tableSteps.length ? "structured-table" : "heuristic",
    sourceFiles: sourceNames,
    steps,
  };
}

app.post("/api/sop/generate", async (req, res) => {
  try {
    const files = Array.isArray(req.body?.files) ? req.body.files.slice(0, 8) : [];
    if (!files.length) {
      return res.status(400).json({ ok: false, error: "files is required" });
    }

    const parsedSources = [];
    for (const file of files) {
      const resolved = resolveWorkspaceFileReference(file);
      if (!resolved || !(await fileExists(resolved.localPath))) {
        continue;
      }
      const parsed = await parseImportedFile(resolved.localPath, {
        title: ensureString(file.title).trim() || path.parse(resolved.name).name,
        fileUrl: resolved.url,
      });
      const text = normalizeImportedText(parsed.text || stripHtmlToText(parsed.html || ""));
      if (!text) {
        continue;
      }
      parsedSources.push({
        ...parsed,
        id: resolved.id,
        name: resolved.name,
        url: resolved.url,
        localPath: resolved.localPath,
        text,
      });
    }

    if (!parsedSources.length) {
      return res.status(400).json({ ok: false, error: "Unable to extract text from the selected files" });
    }

    const draft = buildSopDraftFromParsedSources(parsedSources, {
      title: req.body?.title,
    });

    if (!Array.isArray(draft.steps) || draft.steps.length === 0) {
      return res.status(400).json({ ok: false, error: "No SOP steps could be inferred from the selected files" });
    }

    res.json({
      ok: true,
      data: {
        draft,
        sources: parsedSources.map((item) => ({
          id: item.id,
          name: item.name,
          fileName: item.fileName,
          parser: item.parser,
          url: item.url,
        })),
      },
    });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

async function persistFeishuShareSnapshot(directory, title, snapshot) {
  const safeBaseName = sanitizeName(title) || "feishu-share";
  const fileName = `${Date.now()}-${safeBaseName}-${crypto.randomUUID().slice(0, 8)}.html`;
  const fullPath = path.join(directory, fileName);
  const documentHtml = `<!doctype html><html><head><meta charset="utf-8" /><title>${escapeHtml(title)}</title></head><body>${snapshot.html || plainTextToHtml(snapshot.text)}</body></html>`;
  await fs.writeFile(fullPath, documentHtml, "utf8");
  return fullPath;
}

async function tryLocatorDownload(page, locator, downloadDir) {
  const target = locator.first();
  const visible = await target.isVisible({ timeout: 1200 }).catch(() => false);
  if (!visible) {
    return null;
  }

  const downloadPromise = page.waitForEvent("download", { timeout: 5000 }).catch(() => null);
  await target.click({ timeout: 3000 }).catch(() => null);
  const download = await downloadPromise;
  if (!download) {
    return null;
  }

  const safeName = sanitizeImportedFilename(download.suggestedFilename(), ".bin");
  const fullPath = path.join(downloadDir, `${Date.now()}-${safeName}`);
  await download.saveAs(fullPath);
  return {
    path: fullPath,
    fileName: path.basename(fullPath),
  };
}

async function tryDownloadFromSharePage(page, downloadDir) {
  const downloadLocators = [
    page.locator("a[download]"),
    page.locator('a[href*="download"]'),
    page.getByRole("button", { name: /下载|导出|保存到本地|另存为|Download|Export/i }),
    page.getByRole("link", { name: /下载|导出|保存到本地|另存为|Download|Export/i }),
    page.locator('text=/下载|导出|保存到本地|另存为|Download|Export/i'),
  ];

  for (const locator of downloadLocators) {
    const downloaded = await tryLocatorDownload(page, locator, downloadDir);
    if (downloaded) {
      return downloaded;
    }
  }

  const moreLocators = [
    page.getByRole("button", { name: /更多|更多操作|More/i }),
    page.locator('text=/更多|更多操作|More/i'),
  ];

  for (const moreLocator of moreLocators) {
    const button = moreLocator.first();
    const visible = await button.isVisible({ timeout: 800 }).catch(() => false);
    if (!visible) {
      continue;
    }

    await button.click({ timeout: 2000 }).catch(() => null);
    for (const locator of downloadLocators.slice(2)) {
      const downloaded = await tryLocatorDownload(page, locator, downloadDir);
      if (downloaded) {
        return downloaded;
      }
    }
  }

  return null;
}

function normalizeFeishuEntryText(value) {
  return ensureString(value)
    .replace(/\s+/g, " ")
    .replace(/[\u200b-\u200f\uFEFF]/g, "")
    .trim();
}

function isMeaningfulFeishuEntryTitle(value) {
  const normalized = normalizeFeishuEntryText(value);
  if (!normalized || normalized.length < 2 || normalized.length > 180) {
    return false;
  }

  return !/^(返回|下载|导出|分享|更多|打开|关闭|刷新|搜索|排序|筛选|上传|新建|全部|文件夹|文件|继续访问|继续浏览|飞书云文档|Docs)$/i.test(normalized);
}

function normalizeFeishuCandidateUrl(rawUrl, currentUrl = "") {
  let candidate = ensureString(rawUrl).trim();
  if (!candidate) {
    return "";
  }

  candidate = candidate
    .replace(/\\u002F/gi, "/")
    .replace(/\\u003A/gi, ":")
    .replace(/\\u0026/gi, "&")
    .replace(/\\u003F/gi, "?")
    .replace(/\\u003D/gi, "=")
    .replace(/\\\//g, "/")
    .replace(/&amp;/gi, "&");

  try {
    const base = ensureString(currentUrl).trim() || FEISHU_SHARE_HOME_URL;
    const parsed = new URL(candidate, base);
    const linkInfo = parseFeishuLinkInfo(parsed.toString());
    return linkInfo?.isFeishuHost ? linkInfo.normalizedUrl : "";
  } catch {
    return "";
  }
}

function isAllowedFeishuEntryHost(candidateUrl, currentUrl = "") {
  try {
    const candidate = new URL(candidateUrl);
    const current = new URL(ensureString(currentUrl).trim() || FEISHU_SHARE_HOME_URL);
    const candidateHost = ensureString(candidate.hostname).toLowerCase();
    const currentHost = ensureString(current.hostname).toLowerCase();

    if (!candidateHost || !currentHost) {
      return false;
    }

    if (candidateHost === "login.feishu.cn" || candidateHost === "accounts.feishu.cn") {
      return false;
    }

    return candidateHost === currentHost;
  } catch {
    return false;
  }
}

function buildFeishuUrlFromToken(token, objType = "", currentUrl = "") {
  const normalizedToken = ensureString(token).trim();
  if (!normalizedToken) {
    return "";
  }

  let origin = "";
  try {
    origin = new URL(ensureString(currentUrl).trim() || FEISHU_SHARE_HOME_URL).origin;
  } catch {
    origin = "https://my.feishu.cn";
  }

  const normalizedType = ensureString(objType).trim().toLowerCase();
  if (normalizedType === "doc" || normalizedType === "docx") {
    return `${origin}/docx/${normalizedToken}`;
  }
  if (normalizedType === "wiki") {
    return `${origin}/wiki/${normalizedToken}`;
  }
  if (normalizedType === "sheet" || normalizedType === "sheets") {
    return `${origin}/sheets/${normalizedToken}`;
  }
  if (normalizedType === "bitable" || normalizedType === "base") {
    return `${origin}/base/${normalizedToken}`;
  }
  if (normalizedType === "file") {
    return `${origin}/file/${normalizedToken}`;
  }
  if (normalizedType === "folder") {
    return `${origin}/drive/folder/${normalizedToken}`;
  }

  return "";
}

function pushFeishuEntryCandidate(results, seen, candidate = {}, currentUrl = "") {
  const href = normalizeFeishuCandidateUrl(candidate.href || candidate.url || "", currentUrl);
  if (!href || isSameHttpUrl(href, currentUrl) || !isAllowedFeishuEntryHost(href, currentUrl)) {
    return;
  }

  const linkInfo = parseFeishuLinkInfo(href);
  if (!linkInfo?.isFeishuHost || linkInfo.kind === "unknown") {
    return;
  }

  const key = href.toLowerCase();
  if (seen.has(key)) {
    return;
  }
  seen.add(key);

  const title = isMeaningfulFeishuEntryTitle(candidate.title)
    ? normalizeFeishuEntryText(candidate.title)
    : `Feishu ${linkInfo.kind}`;

  results.push({
    title,
    href,
    kind: linkInfo.kind,
  });
}

function extractFeishuEntriesFromPayload(payload, currentUrl = "", results = [], seen = new Set(), depth = 0, state = { visited: 0 }) {
  if (payload == null || depth > 5 || results.length >= 80 || state.visited >= 1200) {
    return results;
  }
  state.visited += 1;

  if (typeof payload === "string") {
    pushFeishuEntryCandidate(results, seen, { href: payload, title: "" }, currentUrl);
    return results;
  }

  if (Array.isArray(payload)) {
    payload.slice(0, 120).forEach((item) => {
      extractFeishuEntriesFromPayload(item, currentUrl, results, seen, depth + 1, state);
    });
    return results;
  }

  if (typeof payload !== "object") {
    return results;
  }

  const title = [
    payload.title,
    payload.name,
    payload.display_name,
    payload.file_name,
    payload.obj_name,
    payload.node_name,
    payload.label,
    payload.text,
  ].find((value) => isMeaningfulFeishuEntryTitle(value));

  const candidateUrl = [
    payload.url,
    payload.href,
    payload.link,
    payload.open_url,
    payload.openUrl,
    payload.redirect_url,
    payload.share_url,
    payload.obj_url,
    payload.path,
  ].map((value) => normalizeFeishuCandidateUrl(value, currentUrl)).find(Boolean);

  if (candidateUrl) {
    pushFeishuEntryCandidate(results, seen, { href: candidateUrl, title }, currentUrl);
  } else {
    const token = [
      payload.obj_token,
      payload.file_token,
      payload.folder_token,
      payload.doc_token,
      payload.sheet_token,
      payload.bitable_token,
      payload.token,
    ].find((value) => ensureString(value).trim());
    const tokenUrl = buildFeishuUrlFromToken(token, payload.obj_type || payload.type || payload.kind || payload.file_type, currentUrl);
    if (tokenUrl) {
      pushFeishuEntryCandidate(results, seen, { href: tokenUrl, title }, currentUrl);
    }
  }

  Object.values(payload).slice(0, 80).forEach((value) => {
    extractFeishuEntriesFromPayload(value, currentUrl, results, seen, depth + 1, state);
  });

  return results;
}

function extractFeishuEntriesFromPageSource(rawHtml, currentUrl = "") {
  const html = ensureString(rawHtml);
  if (!html) {
    return [];
  }

  const results = [];
  const seen = new Set();
  const patterns = [
    /https?:\\\/\\\/[^"'\\\s<>]+?(?:docx|docs|wiki|sheets|bitable|base|file|drive\/file|folder|drive\/folder)\/[A-Za-z0-9_-]+[^"'\\\s<>]*/gi,
    /https?:\/\/[^"'\s<>]+?(?:docx|docs|wiki|sheets|bitable|base|file|drive\/file|folder|drive\/folder)\/[A-Za-z0-9_-]+[^"'\s<>]*/gi,
    /\/(?:docx|docs|wiki|sheets|bitable|base|file|drive\/file|folder|drive\/folder)\/[A-Za-z0-9_-]+/gi,
  ];

  patterns.forEach((pattern) => {
    for (const match of html.matchAll(pattern)) {
      pushFeishuEntryCandidate(results, seen, { href: match[0], title: "" }, currentUrl);
      if (results.length >= 80) {
        return;
      }
    }
  });

  return results;
}

function createFeishuResponseCollector(context) {
  const records = [];
  const pending = new Set();

  const onResponse = (response) => {
    const url = ensureString(response?.url?.() || "");
    if (!/(feishu\.cn|larksuite\.com|larkoffice\.com)/i.test(url)) {
      return;
    }

    const contentType = ensureString(response?.headers?.()["content-type"] || "");
    if (!/json/i.test(contentType) && !/(api|drive|folder|file|children|list|explorer|share)/i.test(url)) {
      return;
    }

    const task = (async () => {
      try {
        if (response.status() >= 400) {
          return;
        }
        const text = await response.text();
        if (!text || text.length > 900_000) {
          return;
        }
        const parsed = JSON.parse(text);
        records.push({
          url,
          data: parsed,
        });
      } catch {
        // Ignore non-JSON or unreadable responses.
      }
    })();

    pending.add(task);
    task.finally(() => pending.delete(task));
  };

  context.on("response", onResponse);

  return {
    async flush() {
      await Promise.allSettled([...pending]);
      return records.slice();
    },
    dispose() {
      context.off("response", onResponse);
    },
  };
}

function isTransientExecutionContextError(error) {
  const message = ensureString(error?.message || error);
  return /Execution context was destroyed|Cannot find context with specified id|Most likely because of a navigation|Target page, context or browser has been closed|FEISHU_SNAPSHOT_ROOT_UNAVAILABLE/i.test(message);
}

async function waitForFeishuPageStability(page, timeoutMs = 2500) {
  await page.waitForLoadState("domcontentloaded", { timeout: timeoutMs }).catch(() => null);
  await page.waitForLoadState("networkidle", { timeout: timeoutMs }).catch(() => null);
  await page.waitForTimeout(250).catch(() => null);
}

async function captureSharePageSnapshot(page, attempts = 3) {
  let lastError = null;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      await waitForFeishuPageStability(page, 2000);
      return await page.evaluate(() => {
        const root = document.querySelector("main")
          || document.querySelector('[role="main"]')
          || document.querySelector("article")
          || document.body
          || document.documentElement;
        if (!root || typeof root.cloneNode !== "function") {
          throw new Error("FEISHU_SNAPSHOT_ROOT_UNAVAILABLE");
        }
        const clone = root.cloneNode(true);
        clone.querySelectorAll("script,style,noscript,iframe,canvas,svg").forEach((node) => node.remove());
        clone.querySelectorAll("[hidden],[aria-hidden='true']").forEach((node) => node.remove());

        const titleNode = document.querySelector("h1") || root.querySelector?.("h1");
        return {
          title: (titleNode?.textContent || document.title || "").trim(),
          html: clone.innerHTML,
          text: (root.innerText || "").replace(/\u00a0/g, " ").trim(),
        };
      });
    } catch (error) {
      lastError = error;
      if (!isTransientExecutionContextError(error) || attempt >= attempts - 1) {
        throw error;
      }
      await waitForFeishuPageStability(page, 2500);
    }
  }
  throw lastError ?? new Error("Failed to capture Feishu share page snapshot.");
}

function isFeishuAuthOrPermissionGate(snapshot) {
  const title = ensureString(snapshot?.title);
  const text = ensureString(snapshot?.text);
  const html = ensureString(snapshot?.html);
  const signal = `${title}\n${text}`.toLowerCase();

  if (/飞书\s*-\s*登录|登录|扫码登录|切换至lark登录|立即注册/.test(title)) {
    return true;
  }
  if (/扫码登录|切换至lark登录|还没有账号|立即注册|申请权限|无权限|仅限|受限/.test(text)) {
    return true;
  }
  return /passport-layout|passport-lottie-root|scan-login|cross_login\/auth|login-content-container/.test(html);
}

function isFeishuQrExpired(snapshot) {
  const title = ensureString(snapshot?.title);
  const text = ensureString(snapshot?.text);
  const html = ensureString(snapshot?.html);
  const signal = `${title}\n${text}\n${html}`.toLowerCase();
  return /二维码.*(失效|过期)|已失效|已过期|qr.*expired|expired.*qr|点击刷新|刷新二维码|refresh qr/.test(signal);
}

function isFeishuLoginUrl(url) {
  return /accounts\.feishu\.cn\/accounts\//i.test(ensureString(url));
}

function isFeishuNavigationTimeout(error) {
  const message = ensureString(error?.message || error);
  return /page\.goto: Timeout|Timeout \d+ms exceeded|navigating to .* waiting until/i.test(message);
}

function isFeishuTransientNavigationError(error) {
  const message = ensureString(error?.message || error);
  return isFeishuNavigationTimeout(error)
    || /net::ERR_ABORTED|maybe frame was detached|frame was detached|NS_BINDING_ABORTED|Navigation failed because page was closed/i.test(message);
}

async function openFeishuSharePage(page, targetUrl) {
  const destination = ensureString(targetUrl || FEISHU_SHARE_HOME_URL).trim() || FEISHU_SHARE_HOME_URL;
  let lastError = null;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await page.goto(destination, { waitUntil: "commit", timeout: 15000 });
    } catch (error) {
      lastError = error;
      if (!isFeishuTransientNavigationError(error)) {
        throw error;
      }
    }

    await page.waitForURL(/feishu\.cn|larksuite\.com|feishu-pre\.cn/i, { timeout: 6000 }).catch(() => null);
    await page.waitForLoadState("domcontentloaded", { timeout: 12000 }).catch(() => null);
    await page.waitForLoadState("networkidle", { timeout: 4000 }).catch(() => null);
    await page.waitForTimeout(900).catch(() => null);

    const currentUrl = ensureString(page.url());
    if (currentUrl && currentUrl !== "about:blank" && currentUrl !== "chrome-error://chromewebdata/") {
      return;
    }

    if (attempt === 0) {
      await page.reload({ waitUntil: "commit", timeout: 12000 }).catch(() => null);
      await page.waitForTimeout(900).catch(() => null);
    }
  }

  if (lastError) {
    throw lastError;
  }
}

async function inspectFeishuSharePage(page) {
  const snapshot = await captureSharePageSnapshot(page);
  const currentUrl = page.url();
  const needsLogin = isFeishuLoginUrl(currentUrl) || isFeishuAuthOrPermissionGate(snapshot);
  return {
    currentUrl,
    snapshot,
    title: snapshot.title || "",
    expired: needsLogin && isFeishuQrExpired(snapshot),
    ready: !needsLogin,
  };
}

function isReasonableFeishuLoginBox(box) {
  return Boolean(
    box
    && box.width >= 180
    && box.height >= 180
    && box.width <= 760
    && box.height <= 980,
  );
}

async function captureLocatorPreview(locator, targetPath, ancestorDepth = 4) {
  let current = locator;
  for (let depth = 0; depth <= ancestorDepth; depth += 1) {
    const count = await current.count().catch(() => 0);
    if (!count) break;
    await current.first().waitFor({ state: "visible", timeout: 3500 }).catch(() => null);
    const box = await current.first().boundingBox().catch(() => null);
    if (isReasonableFeishuLoginBox(box)) {
      await current.first().screenshot({ path: targetPath, animations: "disabled" }).catch(() => null);
      return true;
    }
    current = current.first().locator("xpath=..");
  }
  return false;
}

async function captureFeishuLoginPreview(page, runDir, fileName) {
  const targetPath = path.join(runDir, fileName);
  const directSelectors = [
    '[class*="scan-login"]',
    '[class*="scan_login"]',
    '[class*="scanLogin"]',
    '[class*="qrcode"]',
    '[class*="qrCode"]',
    '[class*="qr-code"]',
    '[class*="login-content-container"]',
    '[class*="passport"]',
  ];
  for (const selector of directSelectors) {
    const locator = page.locator(selector).first();
    if (await captureLocatorPreview(locator, targetPath, 1)) {
      return targetPath;
    }
  }

  const textLocators = [
    page.locator('text=/扫码登录|扫描登录|扫码即可登录|飞书登录/i').first(),
    page.locator('text=/二维码|扫码/i').first(),
  ];
  for (const locator of textLocators) {
    if (await captureLocatorPreview(locator, targetPath, 5)) {
      return targetPath;
    }
  }

  await page.waitForTimeout(1200).catch(() => null);
  for (const selector of directSelectors) {
    const locator = page.locator(selector).first();
    if (await captureLocatorPreview(locator, targetPath, 1)) {
      return targetPath;
    }
  }

  await page.screenshot({ path: targetPath, fullPage: true }).catch(() => {});
  return targetPath;
}

async function getFeishuShareSessionStatus(options = {}) {
  const hasProfile = await fileExists(feishuShareCookiePath);
  if (!hasProfile) {
    return {
      hasProfile: false,
      ready: false,
      currentUrl: "",
      title: "",
      message: "Feishu share-drive session is not initialized yet.",
    };
  }

  if (options.verifyLive === false) {
    return {
      hasProfile: true,
      ready: true,
      currentUrl: "",
      title: "",
      message: "Feishu share-drive cookies exist.",
    };
  }

  const { context, page } = await launchFeishuShareContext({
    userDataDir: feishuShareSessionDir,
    headless: true,
    acceptDownloads: false,
  });

  try {
    await openFeishuSharePage(page, options.url || FEISHU_SHARE_HOME_URL);
    const state = await inspectFeishuSharePage(page);
    return {
      hasProfile: true,
      ready: state.ready,
      currentUrl: state.currentUrl,
      title: state.title,
      message: state.ready
        ? "Feishu share-drive session is ready."
        : "Feishu share-drive session exists, but login is still required.",
    };
  } catch (error) {
    const degradedReady = hasProfile && (isFeishuTransientNavigationError(error) || isTransientExecutionContextError(error));
    return {
      hasProfile: true,
      ready: degradedReady,
      currentUrl: "",
      title: "",
      message: degradedReady
        ? "Detected Feishu cached session, but live verification timed out. You can continue using the cached session and only rescan if sync still asks for login."
        : (error?.message || "Failed to inspect Feishu share-drive session."),
    };
  } finally {
    await context.close().catch(() => {});
  }
}

async function initFeishuShareLogin(
  page,
  runDir,
  timeoutMs = 10 * 60 * 1000,
  entryUrl = FEISHU_SHARE_HOME_URL,
  options = {},
) {
  const interactive = Boolean(options?.interactive);
  await openFeishuSharePage(page, entryUrl);

  const deadline = Date.now() + timeoutMs;
  let lastRefreshAt = Date.now();
  let lastState = await inspectFeishuSharePage(page);
  if (lastState.ready) {
    await waitForFeishuPageStability(page, 2500);
    await page.screenshot({ path: path.join(runDir, "feishu-share-login-ready.png"), fullPage: true }).catch(() => {});
    return {
      ready: true,
      currentUrl: lastState.currentUrl,
      title: lastState.title,
      message: "Feishu share-drive session is already available.",
    };
  }
  await captureFeishuLoginPreview(page, runDir, "feishu-share-login-start.png");

  while (Date.now() < deadline) {
    await page.waitForTimeout(1500);
    lastState = await inspectFeishuSharePage(page);
    if (lastState.ready) {
      await waitForFeishuPageStability(page, 2500);
      await page.screenshot({ path: path.join(runDir, "feishu-share-login-ready.png"), fullPage: true }).catch(() => {});
      return {
        ready: true,
        currentUrl: lastState.currentUrl,
        title: lastState.title,
        message: "Feishu share-drive login completed.",
      };
    }

    const shouldRefreshQr = !interactive && (lastState.expired || (Date.now() - lastRefreshAt >= 55 * 1000));
    if (shouldRefreshQr) {
      await openFeishuSharePage(page, entryUrl);
      lastRefreshAt = Date.now();
      lastState = await inspectFeishuSharePage(page);
      if (lastState.ready) {
        await waitForFeishuPageStability(page, 2500);
        await page.screenshot({ path: path.join(runDir, "feishu-share-login-ready.png"), fullPage: true }).catch(() => {});
        return {
          ready: true,
          currentUrl: lastState.currentUrl,
          title: lastState.title,
          message: "Feishu share-drive login completed.",
        };
      }
      await captureFeishuLoginPreview(page, runDir, "feishu-share-login-start.png");
    }
  }

  await captureFeishuLoginPreview(page, runDir, "feishu-share-login-timeout.png");
  throw new Error(
    interactive
      ? "Feishu share-drive login timed out. Please scan the QR code in the opened browser window."
      : "Feishu share-drive login timed out. The QR code in the current page now refreshes automatically, please rescan the latest QR code and confirm on your phone.",
  );
}

function isSameHttpUrl(left, right) {
  try {
    const a = new URL(left);
    const b = new URL(right);
    return a.origin === b.origin && a.pathname === b.pathname && a.search === b.search;
  } catch {
    return false;
  }
}

function classifyFeishuEntry(url, title = "") {
  const info = parseFeishuLinkInfo(url);
  if (info?.kind && info.kind !== "unknown") {
    return info.kind;
  }

  const loweredTitle = ensureString(title).toLowerCase();
  if (/\.(docx?|md|txt|pdf|xlsx?|csv|pptx?)$/.test(loweredTitle)) return "file";
  return "unknown";
}

async function enumerateFeishuFolderEntries(page) {
  let rawEntries = [];
  let lastError = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await waitForFeishuPageStability(page, 2000);
      rawEntries = await page.evaluate(() => {
    const results = [];
    const seen = new Set();
    const selectors = [
      "a[href]",
      "[role='row']",
      "[role='gridcell']",
      "[role='treeitem']",
      "[role='link']",
      "[role='button']",
      "[data-id]",
      "[data-node-key]",
      "[data-drive-item-key]",
      "[data-item-key]",
      "[data-row-key]",
      "[data-file-token]",
      "[data-folder-token]",
      "[data-testid]",
      "[tabindex]",
    ];

    const skipLabels = /^(下载|导出|分享|更多|新建|上传|排序|筛选|返回|刷新|搜索|关闭|打开)$/;

    const pushEntry = (title, href, attrs = {}) => {
      const cleanTitle = (title || "").replace(/\s+/g, " ").trim();
      const cleanHref = href ? new URL(href, location.href).toString() : "";
      if (!cleanTitle || skipLabels.test(cleanTitle)) return;
      const key = `${cleanTitle}@@${cleanHref}`;
      if (seen.has(key)) return;
      seen.add(key);
      results.push({
        title: cleanTitle,
        href: cleanHref,
        attrs,
      });
    };

    const nodes = Array.from(document.querySelectorAll(selectors.join(",")));
    nodes.forEach((node) => {
      const anchor = node.matches("a[href]") ? node : node.querySelector("a[href]");
      const href = anchor?.href
        || node.getAttribute("href")
        || node.getAttribute("data-href")
        || node.getAttribute("data-url")
        || node.getAttribute("data-path")
        || node.getAttribute("data-link")
        || "";
      const title = node.getAttribute("title")
        || node.getAttribute("aria-label")
        || node.getAttribute("data-name")
        || node.getAttribute("data-title")
        || anchor?.getAttribute("title")
        || anchor?.getAttribute("aria-label")
        || anchor?.textContent
        || node.textContent
        || "";
      pushEntry(title, href, {
        dataId: node.getAttribute("data-id") || "",
        dataNodeKey: node.getAttribute("data-node-key") || "",
        dataDriveItemKey: node.getAttribute("data-drive-item-key") || "",
        dataItemKey: node.getAttribute("data-item-key") || "",
        dataRowKey: node.getAttribute("data-row-key") || "",
        dataFileToken: node.getAttribute("data-file-token") || "",
        dataFolderToken: node.getAttribute("data-folder-token") || "",
      });
    });

        return results.slice(0, 400);
      });
      lastError = null;
      break;
    } catch (error) {
      lastError = error;
      if (!isTransientExecutionContextError(error) || attempt >= 2) {
        throw error;
      }
      await waitForFeishuPageStability(page, 2500);
    }
  }
  if (lastError) {
    throw lastError;
  }

  const currentUrl = page.url();
  const filtered = [];
  const seen = new Set();
  for (const entry of rawEntries) {
    if (!entry?.href) continue;
    if (isSameHttpUrl(entry.href, currentUrl)) continue;
    const linkInfo = parseFeishuLinkInfo(entry.href);
    if (!linkInfo?.isFeishuHost) continue;
    if (isFeishuLoginUrl(entry.href)) continue;

    const kind = classifyFeishuEntry(entry.href, entry.title);
    const key = `${entry.href}@@${entry.title}`;
    if (seen.has(key)) continue;
    seen.add(key);
    filtered.push({
      title: entry.title,
      href: entry.href,
      kind,
      attrs: entry.attrs || null,
    });
  }

  return filtered;
}

async function importFeishuFolderPage(context, page, options = {}) {
  const depth = Number(options.depth || 0);
  const maxDepth = Number(options.maxDepth || 1);
  const maxItems = Number(options.maxItems || 12);
  const state = await inspectFeishuSharePage(page);
  await appendFeishuImportDebug(options.runDir, {
    stage: "folder-state-inspected",
    depth,
    ready: state.ready,
    currentUrl: state.currentUrl || "",
    title: state.title || "",
  });
  if (!state.ready) {
    throw new Error("Feishu folder page is not accessible with the current session.");
  }

  const folderTitle = options.titleHint || state.title || "Feishu Shared Folder";
  let entries = await enumerateFeishuFolderEntries(page);
  let importableEntries = entries
    .filter((entry) => entry.kind !== "unknown")
    .slice(0, maxItems);

  if (!importableEntries.length && options.responseCollector?.flush) {
    const responseRecords = await options.responseCollector.flush();
    const responseEntries = extractFeishuEntriesFromPayload(
      responseRecords.map((record) => record.data),
      state.currentUrl || page.url(),
    );
    if (responseEntries.length) {
      entries = responseEntries;
      importableEntries = responseEntries.slice(0, maxItems);
      await appendFeishuImportDebug(options.runDir, {
        stage: "folder-response-entries-enumerated",
        depth,
        totalEntries: responseEntries.length,
        sample: responseEntries.slice(0, 5),
      });
    }
  }

  if (!importableEntries.length) {
    const sourceEntries = extractFeishuEntriesFromPageSource(await page.content().catch(() => ""), state.currentUrl || page.url());
    if (sourceEntries.length) {
      entries = sourceEntries;
      importableEntries = sourceEntries.slice(0, maxItems);
      await appendFeishuImportDebug(options.runDir, {
        stage: "folder-source-entries-enumerated",
        depth,
        totalEntries: sourceEntries.length,
        sample: sourceEntries.slice(0, 5),
      });
    }
  }
  await appendFeishuImportDebug(options.runDir, {
    stage: "folder-entries-enumerated",
    depth,
    folderTitle,
    totalEntries: entries.length,
    importableEntries: importableEntries.length,
    sample: importableEntries.slice(0, 5).map((entry) => ({
      title: entry.title,
      href: entry.href,
      kind: entry.kind,
      })),
  });

  const folderSummary = {
    totalEntries: entries.length,
    importableEntries: importableEntries.length,
    processedEntries: importableEntries.length,
    truncated: entries.length > importableEntries.length,
    depth,
    maxDepth,
    maxItems,
  };
  const folderItems = importableEntries.map((entry) => buildFeishuFolderItemRecord(entry));

  const htmlParts = [
    `<section><h1>${escapeHtml(folderTitle)}</h1>`,
    `<p>Imported from Feishu shared folder.</p>`,
  ];
  const textParts = [`${folderTitle}`, "Imported from Feishu shared folder."];

  if (!importableEntries.length) {
    const downloaded = await tryDownloadFromSharePage(page, options.runDir);
    if (downloaded) {
      const parsed = await parseImportedFile(downloaded.path, {
        title: folderTitle,
        fileUrl: buildWorkspaceUploadUrl(downloaded.path),
      });
      await appendFeishuImportDebug(options.runDir, {
        stage: "folder-download-fallback",
        depth,
        fileName: parsed.fileName,
        parser: parsed.parser,
      });
      return {
        title: parsed.title || folderTitle,
        html: `${htmlParts.join("")}<p>Folder content was imported from the shared-page download/export fallback.</p>${parsed.html || ""}</section>`,
        text: normalizeImportedText(`${textParts.join("\n")}\nFolder content was imported from the shared-page download/export fallback.\n${parsed.text || ""}`),
        fileName: parsed.fileName || path.basename(downloaded.path),
        fileUrl: parsed.fileUrl || buildWorkspaceUploadUrl(downloaded.path),
        localPath: downloaded.path,
        cleanupRoot: options.runDir || null,
        parser: parsed.parser || "binary",
        method: "browser-folder-download",
        linkType: "folder",
        summary: folderSummary,
        items: folderItems,
      };
    }

    const snapshotPath = await persistFeishuShareSnapshot(options.runDir, folderTitle, state.snapshot);
    const parsed = await parseImportedFile(snapshotPath, { title: folderTitle });
    return {
      title: folderTitle,
      html: `${htmlParts.join("")}<p>No importable files were detected in this folder view.</p>${parsed.html || ""}</section>`,
      text: normalizeImportedText(`${textParts.join("\n")}\nNo importable files were detected in this folder view.\n${parsed.text || ""}`),
      fileName: parsed.fileName || path.basename(snapshotPath),
      fileUrl: parsed.fileUrl || buildWorkspaceUploadUrl(snapshotPath),
      localPath: snapshotPath,
      cleanupRoot: options.runDir || null,
      parser: "feishu-folder",
      method: "browser-folder",
      linkType: "folder",
      summary: folderSummary,
      items: folderItems,
    };
  }

  htmlParts.push("<ul>");
  importableEntries.forEach((entry) => {
    htmlParts.push(`<li><a href="${escapeHtml(entry.href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(entry.title)}</a> <span>(${escapeHtml(entry.kind)})</span></li>`);
  });
  htmlParts.push("</ul>");

  if (entries.length > importableEntries.length) {
    htmlParts.push(`<p>Only the first ${importableEntries.length} importable items were processed.</p>`);
    textParts.push(`Only the first ${importableEntries.length} importable items were processed.`);
  }

  for (const [index, entry] of importableEntries.entries()) {
    try {
      await appendFeishuImportDebug(options.runDir, {
        stage: "folder-child-import-start",
        depth: depth + 1,
        title: entry.title,
        href: entry.href,
        kind: entry.kind,
      });
      const child = await importFeishuShareContentWithContext(context, entry.href, {
        titleHint: entry.title,
        runDir: options.runDir,
        depth: depth + 1,
        maxDepth,
        maxItems,
        reuseExistingPage: false,
        responseCollector: options.responseCollector,
      });
      folderItems[index] = buildFeishuFolderItemRecord(entry, {
        title: child.title || entry.title,
        text: child.text || "",
        html: child.html || "",
        fileName: child.fileName || "",
        fileUrl: child.fileUrl || "",
        parser: child.parser || "",
        method: child.method || "",
        linkType: child.linkType || entry.kind,
        hasLocalContent: Boolean(child.html || child.text || child.fileUrl),
      });
      htmlParts.push(`<section><h2>${escapeHtml(child.title || entry.title)}</h2>${child.html || ""}</section>`);
      textParts.push(`${child.title || entry.title}\n${child.text || ""}`);
    } catch (error) {
      folderItems[index] = buildFeishuFolderItemRecord(entry, {
        error: error?.message || "Unknown error",
        summary: `本地导入失败：${error?.message || "Unknown error"}`,
        hasLocalContent: false,
      });
      await appendFeishuImportDebug(options.runDir, {
        stage: "folder-child-import-error",
        depth: depth + 1,
        title: entry.title,
        href: entry.href,
        message: error?.message || String(error),
      });
      htmlParts.push(`<section><h2>${escapeHtml(entry.title)}</h2><p>Import failed: ${escapeHtml(error?.message || "Unknown error")}</p></section>`);
      textParts.push(`${entry.title}\nImport failed: ${error?.message || "Unknown error"}`);
    }
  }

  htmlParts.push("</section>");
  return {
    title: folderTitle,
    html: htmlParts.join(""),
    text: normalizeImportedText(textParts.join("\n\n")),
    fileName: null,
    fileUrl: null,
    localPath: null,
    cleanupRoot: options.runDir || null,
    parser: "feishu-folder",
    method: depth < maxDepth ? "browser-folder" : "browser-folder-snapshot",
    linkType: "folder",
    summary: folderSummary,
    items: folderItems,
  };
}

function isFeishuContextClosedError(error) {
  const message = ensureString(error?.message || error);
  return /Target page, context or browser has been closed|browserContext\.newPage/i.test(message);
}

async function openFeishuSharePageWithRetry(context, initialPage, targetUrl, options = {}) {
  let page = initialPage;
  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await openFeishuSharePage(page, targetUrl);
      return page;
    } catch (error) {
      lastError = error;
      if (!(isFeishuTransientNavigationError(error) || isFeishuContextClosedError(error)) || attempt >= 1) {
        throw error;
      }
      page = await getOrCreateFeishuSharePage(context, null, options);
      await page.waitForTimeout(350).catch(() => null);
    }
  }
  throw lastError ?? new Error("Failed to open Feishu shared page.");
}

async function getOrCreateFeishuSharePage(context, preferredPage = null, options = {}) {
  const reuseExisting = options?.reuseExisting !== false;
  if (preferredPage) {
    try {
      if (!preferredPage.isClosed()) {
        return preferredPage;
      }
    } catch {
      // Ignore closed-page inspection errors and fall through to new page selection.
    }
  }

  if (reuseExisting) {
    const existingPage = context.pages().find((page) => {
      try {
        return !page.isClosed();
      } catch {
        return false;
      }
    });
    if (existingPage) {
      return existingPage;
    }
  }

  try {
    return await context.newPage();
  } catch (error) {
    if (isFeishuContextClosedError(error)) {
      throw new Error("Feishu share browser session was interrupted. Please retry sync after the Feishu login task is ready.");
    }
    throw error;
  }
}

async function importFeishuShareContentWithContext(context, targetUrl, options = {}) {
  const pageOptions = {
    reuseExisting: options.reuseExistingPage !== false,
  };
  const responseCollector = options.responseCollector || createFeishuResponseCollector(context);
  const ownsResponseCollector = !options.responseCollector;
  await appendFeishuImportDebug(options.runDir, {
    stage: "context-import-start",
    targetUrl,
    depth: Number(options.depth || 0),
    ownsPage: !options.page,
    reuseExisting: pageOptions.reuseExisting,
  });
  let page = await getOrCreateFeishuSharePage(context, options.page, pageOptions);
  const ownsPage = !options.page;

  try {
    page = await openFeishuSharePageWithRetry(context, page, targetUrl, pageOptions);
    await appendFeishuImportDebug(options.runDir, {
      stage: "page-opened",
      targetUrl,
      depth: Number(options.depth || 0),
      currentUrl: ensureString(page.url()),
    });
    const state = await inspectFeishuSharePage(page);
    await appendFeishuImportDebug(options.runDir, {
      stage: "state-inspected",
      targetUrl,
      depth: Number(options.depth || 0),
      ready: state.ready,
      currentUrl: state.currentUrl || "",
      title: state.title || "",
    });
    if (!state.ready) {
      throw new Error("The shared page still requires login or permission approval.");
    }

    const resolvedUrl = state.currentUrl || targetUrl;
    const linkInfo = parseFeishuLinkInfo(resolvedUrl) || parseFeishuLinkInfo(targetUrl);
    const title = options.titleHint || state.title || "Feishu Shared Link";
    const depth = Number(options.depth || 0);
    const maxDepth = Number(options.maxDepth || 1);
    const maxItems = Number(options.maxItems || 12);

    if (linkInfo?.kind === "folder" && depth < maxDepth) {
      await appendFeishuImportDebug(options.runDir, {
        stage: "folder-detected",
        targetUrl: resolvedUrl,
        depth,
        title,
      });
      return await importFeishuFolderPage(context, page, {
        ...options,
        titleHint: title,
        depth,
        maxDepth,
        maxItems,
        responseCollector,
      });
    }

    await appendFeishuImportDebug(options.runDir, {
      stage: "non-folder-processing",
      targetUrl: resolvedUrl,
      depth,
      title,
      linkType: linkInfo?.kind || null,
    });
    const downloaded = await tryDownloadFromSharePage(page, options.runDir);
    const importedPath = downloaded?.path || await persistFeishuShareSnapshot(options.runDir, title, state.snapshot);
    const parsed = await parseImportedFile(importedPath, { title });
    const text = normalizeImportedText(parsed.text || state.snapshot.text);
    const html = parsed.html || state.snapshot.html || plainTextToHtml(text);

    if (!html && !text) {
      throw new Error("Browser fallback could not extract readable content from the shared link.");
    }

    return {
      title: parsed.title || title,
      html,
      text,
      fileName: parsed.fileName || path.basename(importedPath),
      fileUrl: parsed.fileUrl || buildWorkspaceUploadUrl(importedPath),
      localPath: importedPath,
      cleanupRoot: options.runDir || null,
      parser: parsed.parser || (downloaded ? "browser-download" : "browser-dom"),
      method: downloaded ? "browser-download" : "browser-dom",
      linkType: linkInfo?.kind || null,
    };
  } catch (error) {
    await appendFeishuImportDebug(options.runDir, {
      stage: "context-import-error",
      targetUrl,
      depth: Number(options.depth || 0),
      message: error?.message || String(error),
      stack: error?.stack || null,
    });
    throw error;
  } finally {
    if (ownsResponseCollector) {
      responseCollector.dispose();
    }
    await appendFeishuImportDebug(options.runDir, {
      stage: "context-import-finally",
      targetUrl,
      depth: Number(options.depth || 0),
      ownsPage,
      pageClosed: (() => {
        try {
          return page?.isClosed?.() ?? null;
        } catch {
          return null;
        }
      })(),
    });
    if (ownsPage) {
      await page.close().catch(() => {});
    }
  }
}

async function importFeishuShareContent(doc) {
  const targetUrl = ensureString(doc.feishuUrl);
  if (!targetUrl) {
    throw new Error("Missing Feishu share URL for browser fallback.");
  }

  const runDir = path.join(feishuImportDir, `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`);
  await fs.mkdir(runDir, { recursive: true });
  await appendFeishuImportDebug(runDir, {
    stage: "run-created",
    docId: doc.id,
    title: doc.title || "",
    targetUrl,
  });

  const { context, page } = await launchFeishuShareContext({
    userDataDir: feishuShareSessionDir,
    headless: ensureBool(process.env.FEISHU_SHARE_HEADLESS, true),
    acceptDownloads: true,
    downloadsPath: runDir,
  });
  await appendFeishuImportDebug(runDir, {
    stage: "context-launched",
    docId: doc.id,
    targetUrl,
    pageCount: (() => {
      try {
        return context.pages().length;
      } catch {
        return null;
      }
    })(),
  });

  try {
    return await importFeishuShareContentWithContext(context, targetUrl, {
      page,
      titleHint: doc.title,
      runDir,
      depth: 0,
      maxDepth: Number(process.env.FEISHU_SHARE_FOLDER_MAX_DEPTH ?? 1),
      maxItems: Number(process.env.FEISHU_SHARE_FOLDER_MAX_ITEMS ?? 12),
    });
  } finally {
    await appendFeishuImportDebug(runDir, {
      stage: "context-closing",
      docId: doc.id,
      targetUrl,
    });
    await context.close().catch(() => {});
  }
}

async function syncFeishuDocCompat(doc) {
  if (!doc.feishuDocId && !doc.feishuUrl) return false;

  const syncTimestamp = new Date().toISOString();
  const linkInfo = parseFeishuLinkInfo(doc.feishuUrl || "");

  try {
    let html = "";
    let text = "";
    let markdown = "";
    let blocks = [];
    let docInfo = null;
    let syncMethod = "";
    let importSource = null;
    let apiError = null;

    if (doc.feishuDocId && doc.syncMode !== "browser-fallback") {
      try {
        markdown = await fetchFeishuDocMarkdown(doc.feishuDocId);
        if (markdown) {
          html = feishuMarkdownToHtml(markdown);
          text = markdown.replace(/<[^>]*>/g, "").replace(/[#*>`\-]/g, "").trim();
          syncMethod = "openapi";
        }
      } catch (error) {
        apiError = error;
        console.warn(`[Feishu] OpenAPI sync failed, switching to browser fallback: ${error.message}`);
      }

      if (!html) {
        try {
          const rawDoc = await fetchFeishuDocRaw(doc.feishuDocId);
          blocks = rawDoc.blocks || [];
          docInfo = rawDoc.document || null;
          html = blocksToHtml(blocks);
          text = stripHtmlToText(html);
          syncMethod = "openapi";
          if (docInfo?.title && (!doc.title || /Feishu Doc|椋炰功鏂囨。/.test(doc.title))) {
            doc.title = docInfo.title;
          }
        } catch (error) {
          apiError = error;
          console.warn(`[Feishu] Block sync failed, switching to browser fallback: ${error.message}`);
        }
      }

      if (html && !blocks.length) {
        try {
          const rawDoc = await fetchFeishuDocRaw(doc.feishuDocId);
          blocks = rawDoc.blocks || [];
          docInfo = rawDoc.document || docInfo;
        } catch (error) {
          console.warn(`[Feishu] Unable to fetch block metadata after markdown sync: ${error.message}`);
        }
      }

      const blocksHtml = blocks.length ? blocksToHtml(blocks) : "";
      if (hasFeishuAssetBlocks(blocks) && blocksHtml) {
        html = blocksHtml;
        text = stripHtmlToText(html);
      }

      if (docInfo?.title && (!doc.title || /Feishu Doc|椋炰功鏂囨。/.test(doc.title))) {
        doc.title = docInfo.title;
      }
    }

    if (!html && doc.feishuUrl) {
      const imported = await importFeishuShareContent(doc);
      html = imported.html || "";
      text = imported.text || "";
      syncMethod = imported.method || "browser-dom";
      importSource = {
        method: syncMethod,
        parser: imported.parser || null,
        fileName: imported.fileName || null,
        fileUrl: imported.fileUrl || null,
        localPath: imported.localPath || null,
        cleanupRoot: imported.cleanupRoot || null,
        sourceUrl: doc.feishuUrl || null,
        linkType: imported.linkType || linkInfo?.kind || doc.feishuLinkType || null,
        summary: imported.summary || null,
        items: imported.items || null,
      };

      if (imported.title && (!doc.title || /Feishu Doc|Feishu Shared Link|椋炰功鏂囨。/.test(doc.title))) {
        doc.title = imported.title;
      }
    }

    if (!html) {
      throw apiError || new Error("No content could be synchronized from the Feishu link.");
    }

    const filePath = docContentPath(doc.id);
    let content;
    try {
      const raw = await fs.readFile(filePath, "utf-8");
      content = JSON.parse(raw);
    } catch {
      content = { version: 0, feishuRaw: null };
    }

    content.html = html;
    content.text = normalizeImportedText(text || stripHtmlToText(html));
    content.version = (content.version || 0) + 1;
    content.savedAt = syncTimestamp;
    content.lastSyncAt = syncTimestamp;
    content.feishuRaw = blocks.length ? blocks : (content.feishuRaw ?? null);
    content.importSource = importSource || {
      method: syncMethod || "openapi",
      parser: markdown ? "raw_content" : "blocks",
      fileName: null,
      fileUrl: null,
      localPath: null,
      cleanupRoot: null,
      sourceUrl: doc.feishuUrl || null,
      linkType: linkInfo?.kind || doc.feishuLinkType || null,
      summary: null,
      items: null,
    };

    await fs.writeFile(filePath, JSON.stringify(content, null, 2), "utf-8");

    const updatedDoc = await patchDocMeta(doc.id, {
      lastSync: syncTimestamp,
      updatedAt: syncTimestamp,
      title: doc.title || "Feishu Doc",
      lastSyncMethod: syncMethod || "openapi",
      lastSyncError: null,
      feishuLinkType: linkInfo?.kind || doc.feishuLinkType || null,
      syncMode: doc.syncMode || (doc.feishuDocId ? "api-first" : "browser-fallback"),
      lastImportedFileUrl: content.importSource.fileUrl || null,
    });
    if (updatedDoc) {
      Object.assign(doc, updatedDoc);
    }

    console.log(`[Feishu] Document synced via ${syncMethod || "openapi"}: ${doc.feishuDocId || doc.feishuUrl} -> ${doc.id}`);
    return true;
  } catch (err) {
    const message = isFeishuContextClosedError(err)
      ? "Feishu share browser session was interrupted. Please retry sync after the Feishu login task is ready."
      : (err?.message || "Feishu sync failed.");
    await patchDocMeta(doc.id, {
      updatedAt: syncTimestamp,
      lastSyncError: message,
      feishuLinkType: linkInfo?.kind || doc.feishuLinkType || null,
    }).catch(() => null);
    console.error(`[Feishu] Document sync failed: ${doc.feishuDocId || doc.feishuUrl}`, message);
    return false;
  }
}

async function syncFeishuDoc(doc) {
  if (!doc.feishuDocId) return false;

  try {
    let html = "";
    let text = "";
    let markdown = "";
    let blocks = [];
    let docInfo = null;

    // 方式 1：尝试 raw_content API（返回飞书 Markdown）
    try {
      markdown = await fetchFeishuDocMarkdown(doc.feishuDocId);
      if (markdown) {
        html = feishuMarkdownToHtml(markdown);
        text = markdown.replace(/<[^>]*>/g, "").replace(/[#*>`\-]/g, "").trim();
      }
    } catch (e) {
      console.log(`[Feishu] raw_content 失败，回退到 blocks API: ${e.message}`);
    }

    // 方式 2：回退到 blocks API
    if (!html) {
      const rawDoc = await fetchFeishuDocRaw(doc.feishuDocId);
      blocks = rawDoc.blocks || [];
      docInfo = rawDoc.document || null;
      html = blocksToHtml(blocks);
      text = html.replace(/<[^>]*>/g, "").trim();

      // 从文档信息更新标题
      if (docInfo?.title && doc.title === "飞书文档") {
        doc.title = docInfo.title;
      }
    }

    if (html && !blocks.length) {
      try {
        const rawDoc = await fetchFeishuDocRaw(doc.feishuDocId);
        blocks = rawDoc.blocks || [];
        docInfo = rawDoc.document || docInfo;
      } catch (e) {
        console.warn(`[Feishu] blocks API 澶辫触锛屼繚鐣?raw_content 缁撴灉: ${e.message}`);
      }
    }

    const blocksHtml = blocks.length ? blocksToHtml(blocks) : "";
    if (hasFeishuAssetBlocks(blocks) && blocksHtml) {
      html = blocksHtml;
    }

    if (docInfo?.title && doc.title === "飞书文档") {
      doc.title = docInfo.title;
    }

    if (!html) {
      console.warn(`[Feishu] 文档 ${doc.feishuDocId} 内容为空`);
      return false;
    }

    // 更新本地存储
    const filePath = docContentPath(doc.id);
    let content;
    try {
      const raw = await fs.readFile(filePath, "utf-8");
      content = JSON.parse(raw);
    } catch {
      content = { version: 0, feishuRaw: null };
    }

    content.html = html;
    content.text = text;
    content.version = (content.version || 0) + 1;
    content.savedAt = new Date().toISOString();
    content.lastSyncAt = new Date().toISOString();

    await fs.writeFile(filePath, JSON.stringify(content, null, 2), "utf-8");

    // 更新元数据
    const meta = await readDocsMeta();
    const idx = meta.findIndex(d => d.id === doc.id);
    if (idx !== -1) {
      meta[idx].lastSync = new Date().toISOString();
      meta[idx].updatedAt = new Date().toISOString();
      meta[idx].title = doc.title || meta[idx].title;
      await writeDocsMeta(meta);
    }

    console.log(`[Feishu] 文档同步成功: ${doc.feishuDocId} → ${doc.id}`);
    return true;
  } catch (err) {
    console.error(`[Feishu] 文档同步失败: ${doc.feishuDocId}`, err.message);
    return false;
  }
}

// SSE 广播客户端列表
const sseClients = new Set();

/**
 * 广播文档变更到所有 SSE 客户端
 * @param {string} event - 事件类型 (doc-update / doc-created)
 * @param {object} data - 事件数据
 */
function broadcastSSE(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
}

function shouldRunFeishuSyncInBackground(doc) {
  if (!doc || doc.source !== "feishu" || !doc.feishuUrl) {
    return false;
  }

  const linkInfo = parseFeishuLinkInfo(doc.feishuUrl);
  return doc.syncMode === "browser-fallback" && (linkInfo?.kind === "folder" || doc.feishuLinkType === "folder");
}

async function readDocContentIfExists(docId) {
  try {
    const raw = await fs.readFile(docContentPath(docId), "utf-8");
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function broadcastFeishuDocUpdateById(docId, fallbackDoc = null) {
  const content = await readDocContentIfExists(docId);
  if (!content) {
    return null;
  }

  const meta = fallbackDoc || (await readDocsMeta()).find((item) => item.id === docId) || null;
  if (!meta) {
    return content;
  }

  broadcastSSE("doc-update", {
    docId: meta.id,
    html: content.html,
    text: content.text,
    version: content.version,
    syncedAt: content.lastSyncAt || content.savedAt || null,
  });
  return content;
}

function queueFeishuDocSync(doc, options = {}) {
  const existing = feishuDocSyncJobs.get(doc.id);
  if (existing?.status === "running") {
    return existing;
  }

  const record = {
    docId: doc.id,
    trigger: options.trigger || "manual",
    status: "running",
    startedAt: new Date().toISOString(),
    finishedAt: null,
    error: null,
    promise: null,
  };

  const task = (async () => {
    try {
      const latestMeta = await readDocsMeta();
      const latestDoc = latestMeta.find((item) => item.id === doc.id) || doc;
      const synced = await syncFeishuDocCompat(latestDoc);
      const updatedMeta = await readDocsMeta();
      const updatedDoc = updatedMeta.find((item) => item.id === doc.id) || latestDoc;

      if (!synced) {
        record.status = "failed";
        record.error = updatedDoc?.lastSyncError || "Feishu sync did not produce updated content.";
        broadcastSSE("doc-sync-error", {
          docId: doc.id,
          error: record.error,
        });
        return;
      }

      await broadcastFeishuDocUpdateById(doc.id, updatedDoc);
      record.status = "completed";
    } catch (error) {
      record.status = "failed";
      record.error = error?.message || String(error);
      broadcastSSE("doc-sync-error", {
        docId: doc.id,
        error: record.error,
      });
    } finally {
      record.finishedAt = new Date().toISOString();
      const timer = setTimeout(() => {
        if (feishuDocSyncJobs.get(doc.id) === record) {
          feishuDocSyncJobs.delete(doc.id);
        }
      }, 10 * 60 * 1000);
      timer.unref?.();
    }
  })();

  record.promise = task;
  feishuDocSyncJobs.set(doc.id, record);
  task.catch(() => {});
  return record;
}

/**
 * 从飞书 URL 中提取 document_id
 * 格式：https://xxx.feishu.cn/docx/doxcnXXXXXXXXXXXX 或 https://xxx.feishu.cn/wiki/...
 */
function extractFeishuDocId(url) {
  try {
    const u = new URL(url);
    const parts = u.pathname.split("/").filter(Boolean);
    // /docx/doxcnXXXX -> parts = ["docx", "doxcnXXXX"]
    // /wiki/XXXX -> parts = ["wiki", "XXXX"]
    if (parts.length >= 2 && (parts[0] === "docx" || parts[0] === "wiki" || parts[0] === "sheets" || parts[0] === "bitable")) {
      return parts[1];
    }
    return parts[parts.length - 1] || null;
  } catch {
    return null;
  }
}

function parseWikiUrl(url) {
  try {
    const u = new URL(url);
    const parts = u.pathname.split("/").filter(Boolean);
    let nodeToken = null;
    let spaceId = u.searchParams.get("space");

    if (parts[0] === "wiki") {
      if (parts[1] === "space" && parts[2]) {
        spaceId = parts[2];
      } else if (parts[1]) {
        nodeToken = parts[1];
      }
    }

    return { nodeToken, spaceId };
  } catch {
    return null;
  }
}

function parseFeishuLinkInfo(url) {
  try {
    const parsed = new URL(url);
    const segments = parsed.pathname.split("/").filter(Boolean);
    const primary = ensureString(segments[0]).toLowerCase();
    const secondary = ensureString(segments[1]).toLowerCase();
    const hostname = ensureString(parsed.hostname).toLowerCase();

    let kind = "unknown";
    if (primary === "docx" || primary === "docs") {
      kind = "docx";
    } else if (primary === "wiki") {
      kind = "wiki";
    } else if (primary === "sheets") {
      kind = "sheets";
    } else if (primary === "bitable" || primary === "base") {
      kind = "bitable";
    } else if (primary === "file" || (primary === "drive" && secondary === "file")) {
      kind = "file";
    } else if (primary === "folder" || (primary === "drive" && secondary === "folder")) {
      kind = "folder";
    } else if (primary === "share" || segments.includes("share")) {
      kind = "share";
    }

    return {
      normalizedUrl: parsed.toString(),
      hostname,
      segments,
      primary,
      secondary,
      kind,
      isFeishuHost: /(feishu\.cn|larkoffice\.com|larksuite\.com)$/i.test(hostname),
      requiresBrowserFallback: kind === "share" || kind === "file" || kind === "folder" || kind === "sheets" || kind === "bitable",
    };
  } catch {
    return null;
  }
}

function isFeishuDocObjectType(objType) {
  return objType === "doc" || objType === "docx";
}

async function resolveWikiNode(nodeToken) {
  const normalizedToken = ensureString(nodeToken);
  if (!normalizedToken) {
    return null;
  }

  const data = await feishuApi(`/wiki/v2/spaces/get_node?token=${encodeURIComponent(normalizedToken)}`);
  if (data.code !== 0) {
    throw new Error(`飞书 Wiki 节点解析失败: code=${data.code} msg=${data.msg}`);
  }

  const node = data.data?.node;
  if (!node) {
    return null;
  }

  return {
    nodeToken: ensureString(node.node_token, normalizedToken) || normalizedToken,
    objToken: ensureString(node.obj_token),
    objType: ensureString(node.obj_type),
    title: ensureString(node.title, "飞书文档") || "飞书文档",
    spaceId: ensureString(node.space_id),
  };
}

async function resolveFeishuDocBinding(feishuUrl) {
  const normalizedUrl = ensureString(feishuUrl);
  if (!normalizedUrl) {
    return null;
  }

  if (!normalizedUrl.includes("/wiki/")) {
    const docId = extractFeishuDocId(normalizedUrl);
    if (!docId) {
      return null;
    }
    return {
      docId,
      title: "飞书文档",
      resolvedUrl: normalizedUrl,
    };
  }

  const parsed = parseWikiUrl(normalizedUrl);
  if (!parsed?.nodeToken) {
    return null;
  }

  const resolvedNode = await resolveWikiNode(parsed.nodeToken);
  if (!resolvedNode?.objToken) {
    throw new Error("无法从该 Wiki 链接解析出真实文档");
  }
  if (!isFeishuDocObjectType(resolvedNode.objType)) {
    throw new Error("当前 Wiki 链接不是单篇文档，请改用知识库批量绑定或打开具体文档页后再绑定");
  }

  return {
    docId: resolvedNode.objToken,
    title: resolvedNode.title || "飞书文档",
    resolvedUrl: normalizedUrl,
    nodeToken: resolvedNode.nodeToken,
    spaceId: resolvedNode.spaceId,
  };
}

async function resolveFeishuDocBindingCompat(feishuUrl) {
  const normalizedUrl = ensureString(feishuUrl);
  if (!normalizedUrl) {
    return null;
  }

  const linkInfo = parseFeishuLinkInfo(normalizedUrl);
  if (!linkInfo?.isFeishuHost) {
    return null;
  }

  const fallbackBinding = (overrides = {}) => ({
    docId: null,
    title: "Feishu Shared Link",
    resolvedUrl: normalizedUrl,
    linkType: linkInfo.kind,
    syncMode: "browser-fallback",
    allowBrowserFallback: true,
    ...overrides,
  });

  if (linkInfo.kind !== "wiki") {
    if (linkInfo.requiresBrowserFallback || linkInfo.kind === "share" || linkInfo.kind === "file" || linkInfo.kind === "folder") {
      return fallbackBinding();
    }
    const docId = extractFeishuDocId(normalizedUrl);
    if (docId) {
      return {
        docId,
        title: "Feishu Doc",
        resolvedUrl: normalizedUrl,
        linkType: linkInfo.kind,
        syncMode: linkInfo.requiresBrowserFallback ? "browser-fallback" : "api-first",
        allowBrowserFallback: true,
      };
    }
    if (linkInfo.requiresBrowserFallback || linkInfo.kind === "unknown") {
      return fallbackBinding();
    }
    return null;
  }

  const parsed = parseWikiUrl(normalizedUrl);
  if (!parsed?.nodeToken) {
    return fallbackBinding();
  }

  try {
    const resolvedNode = await resolveWikiNode(parsed.nodeToken);
    if (!resolvedNode?.objToken) {
      return fallbackBinding({ bindingError: "Unable to resolve wiki node from share link." });
    }
    if (!isFeishuDocObjectType(resolvedNode.objType)) {
      return fallbackBinding({
        title: resolvedNode.title || "Feishu Shared Link",
        bindingError: "Wiki link points to a non-document resource.",
      });
    }

    return {
      docId: resolvedNode.objToken,
      title: resolvedNode.title || "Feishu Doc",
      resolvedUrl: normalizedUrl,
      nodeToken: resolvedNode.nodeToken,
      spaceId: resolvedNode.spaceId,
      linkType: linkInfo.kind,
      syncMode: "api-first",
      allowBrowserFallback: true,
    };
  } catch (error) {
    return fallbackBinding({ bindingError: error?.message || "Failed to resolve Feishu wiki link." });
  }
}

async function fetchWikiChildren(spaceId, parentToken = null) {
  const docs = [];
  let pageToken = null;

  do {
    let url = `/wiki/v2/spaces/${spaceId}/nodes?page_size=500`;
    if (parentToken) url += `&parent_node_token=${parentToken}`;
    if (pageToken) url += `&page_token=${pageToken}`;

    const data = await feishuApi(url);
    if (data.code !== 0) {
      throw new Error(`飞书 Wiki API 错误: code=${data.code} msg=${data.msg}`);
    }

    const items = data.data?.items || [];
    for (const item of items) {
      docs.push({
        nodeToken: item.node_token,
        objToken: item.obj_token,
        title: item.title || "无标题",
        objType: item.obj_type,
        hasChild: item.has_child || false,
        spaceId: item.space_id || spaceId,
      });

      if (item.has_child && item.obj_type === "doc") {
        const children = await fetchWikiChildren(spaceId, item.node_token);
        docs.push(...children);
      }
    }

    pageToken = data.data?.page_token || null;
  } while (pageToken);

  return docs;
}

/**
 * 确保文档存储目录存在
 */
async function ensureDocsDir() {
  await fs.mkdir(docsStorageDir, { recursive: true });
}

/**
 * 获取文档元数据文件路径
 */
function docMetaPath() {
  return path.join(docsStorageDir, "_meta.json");
}

/**
 * 获取文档内容文件路径
 */
function docContentPath(docId) {
  return path.join(docsStorageDir, `${docId}.json`);
}

/**
 * 读取文档元数据列表
 */
function cloneDocsMeta(meta) {
  return structuredClone(Array.isArray(meta) ? meta : []);
}

function updateDocsMetaCache(meta) {
  docsMetaCache.loaded = true;
  docsMetaCache.value = cloneDocsMeta(meta);
  return cloneDocsMeta(docsMetaCache.value);
}

async function readDocsMeta(options = {}) {
  await ensureDocsDir();

  if (!options.force && docsMetaCache.loaded) {
    return cloneDocsMeta(docsMetaCache.value);
  }

  if (!options.force && docsMetaCache.pending) {
    return cloneDocsMeta(await docsMetaCache.pending);
  }

  try {
    docsMetaCache.pending = (async () => {
      const raw = await fs.readFile(docMetaPath(), "utf-8");
      const parsed = JSON.parse(raw);
      return updateDocsMetaCache(parsed);
    })();
    return cloneDocsMeta(await docsMetaCache.pending);
  } catch {
    return updateDocsMetaCache([]);
  } finally {
    docsMetaCache.pending = null;
  }
}

/**
 * 写入文档元数据列表
 */
async function writeDocsMeta(meta) {
  await ensureDocsDir();
  const nextMeta = cloneDocsMeta(meta);
  await fs.writeFile(docMetaPath(), JSON.stringify(nextMeta, null, 2), "utf-8");
  updateDocsMetaCache(nextMeta);
}

// GET /api/feishu/docs — 获取文档列表
async function patchDocMeta(docId, patch = {}) {
  const meta = await readDocsMeta();
  const index = meta.findIndex((item) => item.id === docId);
  if (index === -1) {
    return null;
  }

  meta[index] = {
    ...meta[index],
    ...patch,
  };
  await writeDocsMeta(meta);
  return meta[index];
}

function normalizeConfiguredDir(candidate) {
  if (!candidate) return "";
  return path.isAbsolute(candidate) ? candidate : path.resolve(projectRoot, candidate);
}

function createHttpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function getPrResourceConfig(kind) {
  const config = prResourceConfigs[kind];
  if (!config) {
    throw createHttpError(500, `Unsupported PR resource: ${kind}`);
  }
  return config;
}

async function resolvePrManagementDir() {
  if (!prManagementDirPromise) {
    prManagementDirPromise = (async () => {
      const seen = new Set();
      for (const candidate of prManagementDirCandidates) {
        const normalized = normalizeConfiguredDir(candidate);
        if (!normalized || seen.has(normalized)) {
          continue;
        }
        seen.add(normalized);
        if (await fileExists(normalized)) {
          return normalized;
        }
      }

      const fallbackDir = normalizeConfiguredDir(defaultPrManagementDir);
      await fs.mkdir(fallbackDir, { recursive: true });
      return fallbackDir;
    })();
  }

  return prManagementDirPromise;
}

async function ensurePrManagementDir() {
  const targetDir = await resolvePrManagementDir();
  await fs.mkdir(targetDir, { recursive: true });
  return targetDir;
}

function buildEmptyPrCollection(config) {
  return {
    [config.collectionKey]: [],
    lastUpdated: null,
  };
}

function ensureObject(value, fallback = {}) {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value;
  }
  return fallback;
}

function ensureString(value, fallback = "") {
  if (value == null) return fallback;
  return String(value).trim();
}

function ensureArray(value) {
  return Array.isArray(value) ? value : [];
}

function normalizeStringArray(value, fallback = []) {
  const items = ensureArray(value)
    .map((item) => ensureString(item))
    .filter(Boolean);
  return items.length ? items : fallback;
}

function normalizePrice(value, legacyPriceCode = "") {
  const source = ensureObject(value, {});
  const amountRaw = source.amount ?? source.value ?? source.price ?? "";
  const amountText = String(amountRaw ?? "").trim();
  const parsedAmount = amountText ? Number(amountText) : Number.NaN;
  return {
    amount: Number.isFinite(parsedAmount) ? parsedAmount : null,
    currency: ensureString(source.currency, "CNY") || "CNY",
    billingCycle: ensureString(source.billingCycle, "project") || "project",
    notes: ensureString(source.notes ?? source.note ?? legacyPriceCode),
    version: ensureString(source.version),
    validFrom: ensureString(source.validFrom ?? source.startDate),
    validUntil: ensureString(source.validUntil ?? source.endDate),
  };
}

function normalizeQuoteHistoryEntry(entry, index = 0) {
  const source = ensureObject(entry, {});
  const price = normalizePrice(source);
  return {
    id: ensureString(source.id) || `quote-${Date.now()}-${index}`,
    version: price.version,
    validFrom: price.validFrom,
    validUntil: price.validUntil,
    amount: price.amount,
    currency: price.currency,
    billingCycle: price.billingCycle,
    notes: price.notes,
    archivedAt: ensureString(source.archivedAt),
  };
}

function normalizeFileIdArray(value) {
  return normalizeStringArray(value, []);
}

function normalizeProductLibrary(value = {}) {
  const source = ensureObject(value, {});
  return {
    introFileIds: normalizeFileIdArray(source.introFileIds ?? source.introFiles),
    quoteFileIds: normalizeFileIdArray(source.quoteFileIds ?? source.quoteFiles),
    followUpFileIds: normalizeFileIdArray(source.followUpFileIds ?? source.followUpFiles),
    issueFileIds: normalizeFileIdArray(source.issueFileIds ?? source.issueFiles),
  };
}

function normalizeSalesIssue(issue, index = 0) {
  const source = ensureObject(issue, {});
  return {
    id: ensureString(source.id) || `issue-${index + 1}-${crypto.randomUUID()}`,
    title: ensureString(source.title ?? source.problem),
    scenario: ensureString(source.scenario),
    customerId: ensureString(source.customerId),
    solution: ensureString(source.solution),
    owner: ensureString(source.owner),
    status: ensureString(source.status, "open") || "open",
    createdAt: ensureString(source.createdAt) || new Date().toISOString(),
  };
}

function normalizeFollowUpRecord(record, index = 0) {
  const source = ensureObject(record, {});
  return {
    id: ensureString(source.id) || `follow-${index + 1}-${crypto.randomUUID()}`,
    date: ensureString(source.date ?? source.contactDate),
    contactDate: ensureString(source.contactDate ?? source.date),
    result: ensureString(source.result ?? source.feedback),
    feedback: ensureString(source.feedback ?? source.result ?? source.notes),
    nextStep: ensureString(source.nextStep ?? source.nextAction),
    nextAction: ensureString(source.nextAction ?? source.nextStep),
    notes: ensureString(source.notes),
    owner: ensureString(source.owner),
    status: ensureString(source.status),
    intent: ensureString(source.intent),
    productId: ensureString(source.productId),
  };
}

function normalizeProductRelation(relation, index = 0) {
  const source = ensureObject(relation, {});
  const lifecycleStatus = ensureString(
    source.lifecycleStatus ?? source.status,
    source.isTrial ? "trial" : "potential",
  ) || "potential";
  const usageStatus = normalizeUsageStatus(source.usageStatus, source.isTrial);

  return {
    id: ensureString(source.id) || `relation-${index + 1}-${crypto.randomUUID()}`,
    productId: ensureString(source.productId ?? source.id),
    lifecycleStatus,
    usageStatus,
    trialStart: ensureString(source.trialStart),
    trialEnd: ensureString(source.trialEnd ?? source.trialEndDate),
    purchaseNeeds: normalizeStringArray(source.purchaseNeeds, []),
    renewalIntent: ensureString(source.renewalIntent),
    feedback: ensureString(source.feedback),
  };
}

function normalizeUsageStatus(value, isTrial = false) {
  const status = ensureString(value);
  if (["notProvisioned", "provisionedUnused", "lowUsage", "normalUsage", "highUsage"].includes(status)) {
    return status;
  }
  if (["active", "using"].includes(status)) return "normalUsage";
  if (status === "trial" || isTrial) return "lowUsage";
  if (status === "idle") return "provisionedUnused";
  return "notProvisioned";
}

function normalizeContract(contract, index = 0) {
  const source = ensureObject(contract, {});
  const amountRaw = source.amount ?? source.price ?? "";
  const amountText = String(amountRaw ?? "").trim();
  const amount = amountText ? Number(amountText) : Number.NaN;

  return {
    id: ensureString(source.id) || `contract-${index + 1}-${crypto.randomUUID()}`,
    productIds: normalizeStringArray(source.productIds ?? source.products, []),
    periodType: ensureString(source.periodType, "year") || "year",
    startDate: ensureString(source.startDate),
    endDate: ensureString(source.endDate),
    amount: Number.isFinite(amount) ? amount : null,
    serviceItems: normalizeStringArray(source.serviceItems, []),
    paymentStatus: ensureString(source.paymentStatus),
  };
}

function inferRenewalIntent(payload, followUpRecords) {
  const direct = ensureString(payload.renewalIntent);
  if (direct) return direct;
  const latest = followUpRecords[0] || {};
  const signalText = [
    latest.result,
    latest.nextStep,
    latest.notes,
    ensureString(payload?.followUp?.result),
    ensureString(payload?.followUp?.nextStep),
    ensureString(payload?.followUp?.notes),
  ].join(" ");

  if (/续订|续费|继续订购|继续合作|签约|报价/.test(signalText)) return "interested";
  if (/拒绝|放弃|不续|终止/.test(signalText)) return "not-interested";
  if (payload.isTrial || /试用|等待|跟进|反馈/.test(signalText)) return "pending";
  return "unknown";
}

function normalizeWorkStatus(value) {
  const source = ensureObject(value, {});
  return {
    currentFocus: ensureString(source.currentFocus ?? source.summary),
    currentProjects: normalizeStringArray(source.currentProjects ?? source.projects, []),
    progressSummary: ensureString(source.progressSummary ?? source.progress),
    blockers: ensureString(source.blockers),
    priority: ensureString(source.priority),
  };
}

function normalizeStaffDirection(value) {
  const source = ensureObject(value, {});
  return {
    personalWish: ensureString(source.personalWish),
    managerExpectation: ensureString(source.managerExpectation),
    nextReviewDate: ensureString(source.nextReviewDate),
  };
}

function normalizeStaffOnboarding(value) {
  const source = ensureObject(value, {});
  return {
    trainingStatus: ensureString(source.trainingStatus),
    adaptationStatus: ensureString(source.adaptationStatus),
    abilityMatch: ensureString(source.abilityMatch),
    proposedRole: ensureString(source.proposedRole),
  };
}

function normalizeStaffTrainingChecklist(value) {
  return ensureArray(value)
    .map((item, index) => {
      const source = ensureObject(item, {});
      return {
        id: ensureString(source.id) || `training-${index + 1}`,
        stageKey: ensureString(source.stageKey),
        stageLabel: ensureString(source.stageLabel),
        item: ensureString(source.item ?? source.text),
        done: Boolean(source.done),
        notes: ensureString(source.notes),
      };
    })
    .filter((item) => item.item || item.stageLabel || item.stageKey);
}

function normalizeStaffIssue(issue, index = 0) {
  const source = ensureObject(issue, {});
  return {
    id: ensureString(source.id) || `staff-issue-${index + 1}-${crypto.randomUUID()}`,
    date: ensureString(source.date),
    type: ensureString(source.type),
    description: ensureString(source.description),
    impact: ensureString(source.impact),
    resolution: ensureString(source.resolution),
    performanceImpact: ensureString(source.performanceImpact),
  };
}

function inferScheduleType(payload) {
  const direct = ensureString(payload.scheduleType);
  if (direct) return direct;
  const signalText = JSON.stringify(payload ?? {});
  if (/运营|排班管理|值班专员|运营/.test(signalText)) return "operations";
  return "monitoring";
}

function dateFromWeekStart(weekStart, offset) {
  const base = ensureString(weekStart);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(base)) {
    return "";
  }
  const date = new Date(`${base}T00:00:00`);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  date.setDate(date.getDate() + offset);
  return date.toISOString().slice(0, 10);
}

function inferWeekdayLabel(dateText, index = 0) {
  const labels = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  const date = new Date(`${ensureString(dateText)}T00:00:00`);
  if (!Number.isNaN(date.getTime())) {
    return labels[date.getDay()];
  }
  return ["周一", "周二", "周三", "周四", "周五", "周六", "周日"][index % 7];
}

function defaultShiftTemplates() {
  return [
    { id: "early_late_1", name: "早晚班 1", shiftType: "earlyLate", time: "07:00-09:00 / 18:00-22:00" },
    { id: "early_late_2", name: "早晚班 2", shiftType: "earlyLate", time: "07:00-09:00 / 18:00-22:00" },
    { id: "early_late_3", name: "早晚班 3", shiftType: "earlyLate", time: "07:00-09:00 / 18:00-22:00" },
    { id: "day_1", name: "白班 1", shiftType: "day", time: "09:00-18:00" },
    { id: "day_2", name: "白班 2", shiftType: "day", time: "09:00-18:00" },
    { id: "day_3", name: "白班 3", shiftType: "day", time: "09:00-18:00" },
    { id: "day_4", name: "白班 4", shiftType: "day", time: "09:00-18:00" },
    { id: "day_5", name: "白班 5", shiftType: "day", time: "09:00-18:00" },
  ];
}

function normalizeScheduleShift(shift, index = 0) {
  const source = ensureObject(shift, {});
  return {
    id: ensureString(source.id) || `shift-${index + 1}-${crypto.randomUUID()}`,
    name: ensureString(source.name),
    shiftType: ensureString(source.shiftType),
    time: ensureString(source.time),
    staff: ensureString(source.staff ?? source.staffName),
    staffId: ensureString(source.staffId),
    staffName: ensureString(source.staffName ?? source.staff),
    role: ensureString(source.role),
    notes: ensureString(source.notes),
    description: ensureString(source.description),
  };
}

function normalizeScheduleDay(day, index = 0) {
  const source = ensureObject(day, {});
  const shifts = ensureArray(source.shifts).map((item, itemIndex) => normalizeScheduleShift(item, itemIndex));
  return {
    id: ensureString(source.id) || `day-${index + 1}-${crypto.randomUUID()}`,
    date: ensureString(source.date),
    dayName: ensureString(source.dayName) || inferWeekdayLabel(source.date, index),
    handoverNotes: ensureString(source.handoverNotes),
    shifts: shifts.length ? shifts : [normalizeScheduleShift({}, 0)],
  };
}

function createDefaultScheduleDays(weekStart = "") {
  const templates = defaultShiftTemplates();
  return Array.from({ length: 7 }, (_, dayIndex) => {
    const date = dateFromWeekStart(weekStart, dayIndex);
    return {
      id: `day-${dayIndex + 1}-${crypto.randomUUID()}`,
      date,
      dayName: inferWeekdayLabel(date, dayIndex),
      handoverNotes: "",
      shifts: templates.map((template, shiftIndex) => ({
        id: `${template.id}-${crypto.randomUUID()}`,
        name: template.name,
        shiftType: template.shiftType,
        time: template.time,
        staff: "",
        staffId: "",
        staffName: "",
        role: "",
        notes: "",
        description: "",
      })),
    };
  });
}

function normalizeScheduleDays(payload) {
  const directDays = ensureArray(payload.days);
  if (directDays.length) {
    return directDays.map((item, index) => normalizeScheduleDay(item, index));
  }

  const legacyDays = ensureArray(payload.shifts);
  if (legacyDays.length) {
    return legacyDays.map((item, index) => normalizeScheduleDay(item, index));
  }

  return createDefaultScheduleDays(payload.weekStart);
}

function shapePrRecord(kind, payload, options = {}) {
  const config = getPrResourceConfig(kind);
  const source = ensureObject(payload, {});
  const existing = ensureObject(options.existing, null);
  const now = new Date().toISOString();
  const merged = {
    ...(existing || {}),
    ...source,
  };

  if (kind !== "schedule") {
    const name = ensureString(merged.name);
    if (!name) {
      throw createHttpError(400, `${config.label} name is required`);
    }
    merged.name = name;
  }

  if (kind === "products") {
    merged.type = ensureString(merged.type, "service") || "service";
    merged.status = ensureString(merged.status, "active") || "active";
    merged.priceCode = ensureString(merged.priceCode);
    merged.quoteFileIds = normalizeFileIdArray(merged.quoteFileIds);
    merged.library = normalizeProductLibrary({
      ...merged.library,
      quoteFileIds: merged.library?.quoteFileIds ?? merged.quoteFileIds,
    });
    merged.mainFunctions = normalizeStringArray(
      merged.mainFunctions,
      ensureString(merged.description) ? [ensureString(merged.description)] : [],
    );
    merged.price = normalizePrice(merged.price, merged.priceCode);
    merged.quoteHistory = ensureArray(merged.quoteHistory).map((item, index) =>
      normalizeQuoteHistoryEntry(item, index),
    );
    merged.description = ensureString(
      merged.description,
      merged.mainFunctions.length ? merged.mainFunctions.join("、") : "",
    );
    merged.salesIssues = ensureArray(merged.salesIssues)
      .map((item, index) => normalizeSalesIssue(item, index))
      .filter((item) => item.title || item.scenario || item.solution || item.customerId || item.owner);
  }

  if (kind === "customers") {
    const legacyFollowUp = ensureObject(merged.followUp, {});
    const explicitFollowUps = ensureArray(merged.followUpRecords);
    const normalizedFollowUps = (explicitFollowUps.length ? explicitFollowUps : [legacyFollowUp])
      .map((item, index) => normalizeFollowUpRecord(item, index))
      .filter((item) => item.date || item.result || item.nextStep || item.notes || item.owner || item.status);

    merged.contact = ensureString(merged.contact);
    merged.phone = ensureString(merged.phone);
    merged.email = ensureString(merged.email);
    merged.orderDate = ensureString(merged.orderDate);
    merged.trialEndDate = ensureString(merged.trialEndDate);
    merged.products = normalizeStringArray(merged.products, []);
    merged.status = ensureString(merged.status, merged.isTrial ? "trial" : "active") || "active";
    merged.isTrial = Boolean(merged.isTrial);
    merged.owner = ensureString(merged.owner);
    merged.contactName = ensureString(merged.contactName ?? merged.contact);
    merged.contactPhone = ensureString(merged.contactPhone ?? merged.phone);
    merged.followUpRecords = normalizedFollowUps;
    merged.followUp = normalizedFollowUps[0] || normalizeFollowUpRecord({}, 0);
    merged.renewalIntent = inferRenewalIntent(merged, normalizedFollowUps);
    const explicitRelations = ensureArray(merged.productRelations);
    const legacyRelations = merged.products.map((productId, index) => ({
      productId,
      lifecycleStatus: merged.status,
      usageStatus: normalizeUsageStatus("", merged.isTrial),
      trialEnd: merged.trialEndDate,
      renewalIntent: merged.renewalIntent,
      id: `legacy-relation-${index + 1}-${productId}`,
    }));
    merged.productRelations = (explicitRelations.length ? explicitRelations : legacyRelations)
      .map((item, index) => normalizeProductRelation(item, index))
      .filter((item) => item.productId);
    merged.contracts = ensureArray(merged.contracts)
      .map((item, index) => normalizeContract(item, index))
      .filter((item) => item.productIds.length || item.startDate || item.endDate || item.amount != null || item.serviceItems.length);
  }

  if (kind === "staff") {
    const performance = ensureObject(merged.performance, {});
    merged.position = ensureString(merged.position);
    merged.department = ensureString(merged.department);
    merged.directManager = ensureString(merged.directManager);
    merged.entryDate = ensureString(merged.entryDate);
    merged.probationDate = ensureString(merged.probationDate);
    merged.status = ensureString(merged.status, "active") || "active";
    merged.roleTemplateId = ensureString(merged.roleTemplateId);
    merged.strengths = normalizeStringArray(merged.strengths, []);
    merged.focusAreas = normalizeStringArray(merged.focusAreas, []);
    merged.capableModules = normalizeStringArray(merged.capableModules, []);
    merged.tags = normalizeStringArray(merged.tags, []);
    merged.coreResponsibilities = normalizeStringArray(merged.coreResponsibilities, []);
    merged.compensationFactors = normalizeStringArray(merged.compensationFactors, []);
    merged.careerPath = normalizeStringArray(merged.careerPath, []);
    merged.trainingChecklist = normalizeStaffTrainingChecklist(merged.trainingChecklist);
    merged.workStatus = normalizeWorkStatus(merged.workStatus);
    merged.direction = normalizeStaffDirection(merged.direction);
    merged.onboarding = normalizeStaffOnboarding(merged.onboarding);
    merged.issues = ensureArray(merged.issues)
      .map((item, index) => normalizeStaffIssue(item, index))
      .filter((item) => item.date || item.type || item.description || item.impact || item.resolution);
    merged.performance = {
      month: ensureString(performance.month),
      score: Number.isFinite(Number(performance.score)) ? Number(performance.score) : 0,
      metrics: {
        reportCount: Number.isFinite(Number(performance?.metrics?.reportCount)) ? Number(performance.metrics.reportCount) : 0,
        alertAccuracy: Number.isFinite(Number(performance?.metrics?.alertAccuracy)) ? Number(performance.metrics.alertAccuracy) : 0,
        responseTime: ensureString(performance?.metrics?.responseTime),
      },
      notes: ensureString(performance.notes),
    };
    const attendance = ensureObject(merged.attendance, {});
    merged.attendance = {
      month: ensureString(attendance.month),
      workDays: Number.isFinite(Number(attendance.workDays)) ? Number(attendance.workDays) : 0,
      actualDays: Number.isFinite(Number(attendance.actualDays)) ? Number(attendance.actualDays) : 0,
      lateCount: Number.isFinite(Number(attendance.lateCount)) ? Number(attendance.lateCount) : 0,
      absenceCount: Number.isFinite(Number(attendance.absenceCount)) ? Number(attendance.absenceCount) : 0,
      leaveDays: Number.isFinite(Number(attendance.leaveDays)) ? Number(attendance.leaveDays) : 0,
    };
    const promotion = ensureObject(merged.promotion, {});
    merged.promotion = {
      currentLevel: ensureString(promotion.currentLevel),
      targetLevel: ensureString(promotion.targetLevel),
      progress: Number.isFinite(Number(promotion.progress)) ? Number(promotion.progress) : 0,
      nextReview: ensureString(promotion.nextReview),
      requirements: normalizeStringArray(promotion.requirements, [""]),
    };
  }

  if (kind === "schedule") {
    merged.scheduleType = inferScheduleType(merged);
    merged.weekStart = ensureString(merged.weekStart);
    if (!merged.weekStart) {
      throw createHttpError(400, "schedule weekStart is required");
    }
    merged.weekEnd = ensureString(merged.weekEnd);
    merged.summary = ensureString(merged.summary);
    merged.days = normalizeScheduleDays(merged);
    merged.shifts = merged.days;
    merged.warnings = ensureArray(merged.warnings)
      .map((item, index) => ({
        id: ensureString(item?.id) || `warning-${index + 1}-${crypto.randomUUID()}`,
        type: ensureString(item?.type ?? item?.rule),
        rule: ensureString(item?.rule ?? item?.type),
        message: ensureString(item?.message ?? item?.text),
        staffId: ensureString(item?.staffId),
        staffName: ensureString(item?.staffName),
        date: ensureString(item?.date),
        count: Number.isFinite(Number(item?.count)) ? Number(item.count) : 0,
        severity: ensureString(item?.severity, "info") || "info",
      }))
      .filter((item) => item.type || item.rule || item.message || item.staffId || item.date);
  }

  merged.id = ensureString(existing?.id ?? merged.id) || `${config.idPrefix}-${crypto.randomUUID()}`;
  merged.createdAt = ensureString(existing?.createdAt ?? merged.createdAt) || now;
  merged.updatedAt = options.touch ? now : (ensureString(merged.updatedAt) || merged.createdAt);
  return merged;
}

function getPrCollectionPayload(body, collectionKey) {
  if (Array.isArray(body)) {
    return body;
  }
  if (Array.isArray(body?.[collectionKey])) {
    return body[collectionKey];
  }
  if (Array.isArray(body?.items)) {
    return body.items;
  }
  return null;
}

async function prCollectionPath(kind) {
  const config = getPrResourceConfig(kind);
  const targetDir = await ensurePrManagementDir();
  return path.join(targetDir, config.fileName);
}

async function readPrCollection(kind) {
  const config = getPrResourceConfig(kind);
  const filePath = await prCollectionPath(kind);
  try {
    const raw = await fs.readFile(filePath, "utf-8");
    const parsed = JSON.parse(raw);
    const items = Array.isArray(parsed?.[config.collectionKey]) ? parsed[config.collectionKey] : [];
    return {
      [config.collectionKey]: items.map((item) => shapePrRecord(kind, item, { touch: false })),
      lastUpdated: typeof parsed?.lastUpdated === "string" ? parsed.lastUpdated : null,
    };
  } catch (error) {
    if (error?.code === "ENOENT") {
      return buildEmptyPrCollection(config);
    }
    throw error;
  }
}

async function writePrCollection(kind, items) {
  const config = getPrResourceConfig(kind);
  const filePath = await prCollectionPath(kind);
  const normalizedItems = ensureArray(items).map((item) => shapePrRecord(kind, item, { touch: kind === "schedule" }));
  const payload = {
    [config.collectionKey]: normalizedItems,
    lastUpdated: new Date().toISOString(),
  };
  await fs.writeFile(filePath, JSON.stringify(payload, null, 2), "utf-8");
  return payload;
}

function createPrResponse(kind, payload) {
  const config = getPrResourceConfig(kind);
  const items = Array.isArray(payload?.[config.collectionKey]) ? payload[config.collectionKey] : [];
  return {
    ok: true,
    data: {
      items,
      lastUpdated: payload?.lastUpdated || null,
    },
    [config.collectionKey]: items,
    lastUpdated: payload?.lastUpdated || null,
  };
}

function createPrItemResponse(kind, item, lastUpdated, extra = {}) {
  const config = getPrResourceConfig(kind);
  return {
    ok: true,
    data: {
      item,
      lastUpdated: lastUpdated || null,
      ...extra,
    },
    [config.singularKey]: item,
    lastUpdated: lastUpdated || null,
    ...extra,
  };
}

function normalizePrRecord(kind, payload, existing = null) {
  return shapePrRecord(kind, payload, { existing, touch: true });
}

async function handlePrCollectionGet(kind, res) {
  const payload = await readPrCollection(kind);
  res.json(createPrResponse(kind, payload));
}

async function handlePrCollectionCreate(kind, req, res) {
  const config = getPrResourceConfig(kind);
  const payload = await readPrCollection(kind);
  const items = Array.isArray(payload[config.collectionKey]) ? payload[config.collectionKey] : [];
  const item = normalizePrRecord(kind, req.body);
  const nextPayload = await writePrCollection(kind, [item, ...items]);
  res.status(201).json(createPrItemResponse(kind, item, nextPayload.lastUpdated));
}

async function handlePrCollectionUpdate(kind, req, res) {
  const config = getPrResourceConfig(kind);
  const payload = await readPrCollection(kind);
  const items = Array.isArray(payload[config.collectionKey]) ? payload[config.collectionKey] : [];
  const index = items.findIndex((item) => String(item?.id) === String(req.params.id));
  if (index === -1) {
    throw createHttpError(404, `${config.label} not found`);
  }

  const item = normalizePrRecord(kind, req.body, items[index]);
  const nextItems = [...items];
  nextItems[index] = item;
  const nextPayload = await writePrCollection(kind, nextItems);
  res.json(createPrItemResponse(kind, item, nextPayload.lastUpdated));
}

async function handlePrCollectionDelete(kind, req, res) {
  const config = getPrResourceConfig(kind);
  const payload = await readPrCollection(kind);
  const items = Array.isArray(payload[config.collectionKey]) ? payload[config.collectionKey] : [];
  const index = items.findIndex((item) => String(item?.id) === String(req.params.id));
  if (index === -1) {
    throw createHttpError(404, `${config.label} not found`);
  }

  const [deletedItem] = items.splice(index, 1);
  const nextPayload = await writePrCollection(kind, items);
  res.json(createPrItemResponse(kind, deletedItem, nextPayload.lastUpdated, { deleted: true }));
}

function extractScheduleItems(body) {
  const items = getPrCollectionPayload(body, "schedules");
  if (items) {
    return items;
  }

  if (body?.schedule && typeof body.schedule === "object" && !Array.isArray(body.schedule)) {
    return [body.schedule];
  }

  if (body && typeof body === "object" && !Array.isArray(body) && (body.weekStart || body.weekEnd || body.days || body.shifts)) {
    return [body];
  }

  return null;
}

function csvEscape(value) {
  const text = ensureString(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function scheduleExportRows(schedule) {
  const days = ensureArray(schedule?.days).length ? ensureArray(schedule.days) : ensureArray(schedule?.shifts);
  const rows = [["日期", "班次名称", "班次类型", "值班人", "职责", "备注"]];
  for (const day of days) {
    const shifts = ensureArray(day?.shifts);
    for (const shift of shifts) {
      rows.push([
        ensureString(day?.date),
        ensureString(shift?.name || shift?.time),
        ensureString(shift?.shiftType),
        ensureString(shift?.staffName || shift?.staff),
        ensureString(shift?.role),
        ensureString(shift?.notes || day?.handoverNotes),
      ]);
    }
  }
  return rows;
}

function scheduleRowsToCsv(rows) {
  return `\uFEFF${rows.map((row) => row.map(csvEscape).join(",")).join("\r\n")}\r\n`;
}

function normalizeMonth(value) {
  const text = ensureString(value);
  return /^\d{4}-\d{2}$/.test(text) ? text : new Date().toISOString().slice(0, 7);
}

function toFiniteNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function countLegalWorkDays(month) {
  const normalized = normalizeMonth(month);
  const [year, monthNumber] = normalized.split("-").map((item) => Number(item));
  const date = new Date(Date.UTC(year, monthNumber - 1, 1));
  let count = 0;
  while (date.getUTCMonth() === monthNumber - 1) {
    const day = date.getUTCDay();
    if (day !== 0 && day !== 6) count += 1;
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return count;
}

async function attendanceReportsPath() {
  const targetDir = await ensurePrManagementDir();
  return path.join(targetDir, attendanceReportsFileName);
}

function normalizeAttendanceRow(row, context = {}) {
  const source = ensureObject(row, {});
  const legalWorkDays = toFiniteNumber(source.legalWorkDays, context.legalWorkDays || 0);
  const scheduledDays = toFiniteNumber(source.scheduledDays, 0);
  const actualDays = toFiniteNumber(source.actualDays, scheduledDays);
  return {
    id: ensureString(source.id) || `attendance-row-${ensureString(source.staffId) || context.index || 0}`,
    staffId: ensureString(source.staffId),
    name: ensureString(source.name),
    position: ensureString(source.position),
    scheduledDays,
    scheduledShifts: toFiniteNumber(source.scheduledShifts, 0),
    actualDays,
    restDays: Math.max(0, toFiniteNumber(source.restDays, legalWorkDays - actualDays)),
    legalWorkDays,
    lateCount: toFiniteNumber(source.lateCount, 0),
    absenceCount: toFiniteNumber(source.absenceCount, 0),
    leaveDays: toFiniteNumber(source.leaveDays, 0),
    notes: ensureString(source.notes),
  };
}

function normalizeAttendanceReport(report) {
  const source = ensureObject(report, {});
  const month = normalizeMonth(source.month);
  const legalWorkDays = toFiniteNumber(source.legalWorkDays, countLegalWorkDays(month));
  const rows = ensureArray(source.rows).map((row, index) => normalizeAttendanceRow(row, { legalWorkDays, index }));
  const now = new Date().toISOString();
  return {
    id: ensureString(source.id) || `attendance-${month}`,
    month,
    legalWorkDays,
    generatedAt: ensureString(source.generatedAt) || now,
    updatedAt: ensureString(source.updatedAt) || now,
    rows,
  };
}

async function readAttendanceReports() {
  const filePath = await attendanceReportsPath();
  try {
    const raw = await fs.readFile(filePath, "utf-8");
    const parsed = JSON.parse(raw);
    const reports = ensureArray(parsed?.reports).map((item) => normalizeAttendanceReport(item));
    return {
      reports,
      lastUpdated: ensureString(parsed?.lastUpdated),
    };
  } catch (error) {
    if (error?.code === "ENOENT") {
      return { reports: [], lastUpdated: null };
    }
    throw error;
  }
}

async function writeAttendanceReports(reports) {
  const filePath = await attendanceReportsPath();
  const payload = {
    reports: ensureArray(reports).map((item) => ({
      ...normalizeAttendanceReport(item),
      updatedAt: new Date().toISOString(),
    })),
    lastUpdated: new Date().toISOString(),
  };
  await fs.writeFile(filePath, JSON.stringify(payload, null, 2), "utf-8");
  return payload;
}

function monthMatchesDate(dateText, month) {
  return ensureString(dateText).startsWith(`${normalizeMonth(month)}-`);
}

function collectScheduledStatsForStaff(staff, schedules, month) {
  const dates = new Set();
  let scheduledShifts = 0;
  const staffId = ensureString(staff?.id);
  const staffName = ensureString(staff?.name);
  for (const schedule of ensureArray(schedules)) {
    const days = ensureArray(schedule?.days).length ? ensureArray(schedule.days) : ensureArray(schedule?.shifts);
    for (const day of days) {
      if (!monthMatchesDate(day?.date, month)) continue;
      for (const shift of ensureArray(day?.shifts)) {
        const shiftStaffId = ensureString(shift?.staffId);
        const shiftStaffName = ensureString(shift?.staffName || shift?.staff);
        if ((staffId && shiftStaffId === staffId) || (staffName && shiftStaffName === staffName)) {
          dates.add(ensureString(day.date));
          scheduledShifts += 1;
        }
      }
    }
  }
  return { scheduledDays: dates.size, scheduledShifts };
}

function generateAttendanceReportFromData({ month, staff, schedules, existingReport }) {
  const normalizedMonth = normalizeMonth(month);
  const legalWorkDays = countLegalWorkDays(normalizedMonth);
  const existingRows = new Map(ensureArray(existingReport?.rows).map((row) => [ensureString(row.staffId) || ensureString(row.name), row]));
  const rows = ensureArray(staff).map((member, index) => {
    const key = ensureString(member?.id) || ensureString(member?.name);
    const existing = existingRows.get(key) || {};
    const scheduled = collectScheduledStatsForStaff(member, schedules, normalizedMonth);
    const memberAttendance = ensureObject(member?.attendance, {});
    const sameMonth = ensureString(memberAttendance.month) === normalizedMonth;
    const fallbackActual = sameMonth ? toFiniteNumber(memberAttendance.actualDays, scheduled.scheduledDays) : scheduled.scheduledDays;
    return normalizeAttendanceRow({
      ...existing,
      id: ensureString(existing.id) || `attendance-${normalizedMonth}-${key || index}`,
      staffId: ensureString(member?.id),
      name: ensureString(member?.name),
      position: ensureString(member?.position),
      scheduledDays: scheduled.scheduledDays,
      scheduledShifts: scheduled.scheduledShifts,
      actualDays: existing.actualDays ?? fallbackActual,
      restDays: existing.restDays ?? Math.max(0, legalWorkDays - fallbackActual),
      legalWorkDays,
      lateCount: existing.lateCount ?? (sameMonth ? memberAttendance.lateCount : 0),
      absenceCount: existing.absenceCount ?? (sameMonth ? memberAttendance.absenceCount : 0),
      leaveDays: existing.leaveDays ?? (sameMonth ? memberAttendance.leaveDays : 0),
      notes: existing.notes,
    }, { legalWorkDays, index });
  });
  return normalizeAttendanceReport({
    ...(existingReport || {}),
    id: `attendance-${normalizedMonth}`,
    month: normalizedMonth,
    legalWorkDays,
    generatedAt: existingReport?.generatedAt || new Date().toISOString(),
    rows,
  });
}

async function handleAttendanceGet(req, res) {
  const month = normalizeMonth(req.query?.month);
  const payload = await readAttendanceReports();
  const report = payload.reports.find((item) => item.month === month) || null;
  res.json({ ok: true, data: { report, lastUpdated: payload.lastUpdated }, report, lastUpdated: payload.lastUpdated });
}

async function handleAttendanceGenerate(req, res) {
  const month = normalizeMonth(req.body?.month || req.query?.month);
  const [attendancePayload, staffPayload, schedulePayload] = await Promise.all([
    readAttendanceReports(),
    readPrCollection("staff"),
    readPrCollection("schedule"),
  ]);
  const existingReport = attendancePayload.reports.find((item) => item.month === month) || null;
  const report = generateAttendanceReportFromData({
    month,
    staff: staffPayload.staff || staffPayload.items || [],
    schedules: schedulePayload.schedules || [],
    existingReport,
  });
  const reports = [report, ...attendancePayload.reports.filter((item) => item.month !== month)];
  const nextPayload = await writeAttendanceReports(reports);
  res.status(201).json({ ok: true, data: { report, lastUpdated: nextPayload.lastUpdated }, report, lastUpdated: nextPayload.lastUpdated });
}

async function handleAttendanceSave(req, res) {
  const report = normalizeAttendanceReport(req.body?.report || req.body);
  const payload = await readAttendanceReports();
  const reports = [report, ...payload.reports.filter((item) => item.month !== report.month)];
  const nextPayload = await writeAttendanceReports(reports);
  res.json({ ok: true, data: { report, lastUpdated: nextPayload.lastUpdated }, report, lastUpdated: nextPayload.lastUpdated });
}

async function handleScheduleExport(req, res) {
  const weekStart = ensureString(req.query?.weekStart);
  const scheduleType = ensureString(req.query?.type, "monitoring") || "monitoring";
  if (!weekStart) {
    throw createHttpError(400, "weekStart is required");
  }

  const payload = await readPrCollection("schedule");
  const schedules = ensureArray(payload.schedules);
  const target = schedules.find((item) => (
    ensureString(item?.weekStart) === weekStart
    && ensureString(item?.scheduleType, "monitoring") === scheduleType
  ));
  if (!target) {
    throw createHttpError(404, "schedule not found");
  }

  const csv = scheduleRowsToCsv(scheduleExportRows(target));
  const safeType = scheduleType === "operations" ? "operations" : "monitoring";
  const fileName = `${safeType}-schedule-${weekStart}.csv`;
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`);
  res.send(csv);
}

function normalizeDateKey(value) {
  const text = ensureString(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return "";
  }
  const date = new Date(`${text}T00:00:00`);
  return Number.isNaN(date.getTime()) ? "" : text;
}

function isWeekendDate(value) {
  const dateKey = normalizeDateKey(value);
  if (!dateKey) return false;
  const date = new Date(`${dateKey}T00:00:00`);
  const day = date.getDay();
  return day === 0 || day === 6;
}

function collectShiftStaffKeys(shift) {
  const keys = [];
  const staffId = ensureString(shift?.staffId);
  const staffName = ensureString(shift?.staffName || shift?.staff);
  if (staffId) keys.push(`id:${staffId}`);
  if (staffName) keys.push(`name:${staffName}`);
  return keys;
}

function buildHolidayRotationRecommendation({ staff = [], schedules = [], scheduleType = "monitoring", holidayDates = [] }) {
  const normalizedType = scheduleType === "operations" ? "operations" : "monitoring";
  const targetDates = [...new Set(ensureArray(holidayDates).map(normalizeDateKey).filter(Boolean))];
  const activeStaff = ensureArray(staff).filter((member) => ensureString(member?.status, "active") !== "inactive");
  const stats = new Map();

  activeStaff.forEach((member) => {
    const staffId = ensureString(member?.id);
    const staffName = ensureString(member?.name) || "未命名成员";
    const entry = {
      staffId,
      staffName,
      dutyCount: 0,
      restCount: 0,
      lastDutyDate: "",
      score: 0,
      reason: "",
    };
    if (staffId) stats.set(`id:${staffId}`, entry);
    if (staffName) stats.set(`name:${staffName}`, entry);
  });

  const uniqueEntries = [...new Set(stats.values())];
  const targetDateSet = new Set(targetDates);
  let holidaySlots = 0;

  for (const schedule of ensureArray(schedules)) {
    if (ensureString(schedule?.scheduleType, "monitoring") !== normalizedType) continue;
    const days = ensureArray(schedule?.days).length ? ensureArray(schedule.days) : ensureArray(schedule?.shifts);
    for (const day of days) {
      const dateKey = normalizeDateKey(day?.date);
      const isHoliday = targetDateSet.has(dateKey) || isWeekendDate(dateKey);
      if (!isHoliday) continue;

      holidaySlots += 1;
      const assigned = new Set();
      for (const shift of ensureArray(day?.shifts)) {
        for (const key of collectShiftStaffKeys(shift)) {
          const entry = stats.get(key);
          if (!entry || assigned.has(entry)) continue;
          assigned.add(entry);
          entry.dutyCount += 1;
          if (!entry.lastDutyDate || dateKey > entry.lastDutyDate) {
            entry.lastDutyDate = dateKey;
          }
        }
      }

      uniqueEntries.forEach((entry) => {
        if (!assigned.has(entry)) {
          entry.restCount += 1;
        }
      });
    }
  }

  const candidates = uniqueEntries
    .map((entry) => {
      const score = entry.dutyCount * 10 - entry.restCount;
      return {
        ...entry,
        score,
        reason: entry.dutyCount === 0
          ? `历史节假日未安排值班，优先补充一次值班机会。`
          : `历史节假日值班 ${entry.dutyCount} 次、休息 ${entry.restCount} 次，按少值班优先排序。`,
      };
    })
    .sort((left, right) => left.score - right.score || left.dutyCount - right.dutyCount || right.restCount - left.restCount || left.staffName.localeCompare(right.staffName, "zh-CN"))
    .slice(0, 8);

  const dailyRecommendations = targetDates.map((dateKey, index) => {
    const candidate = candidates[index % Math.max(candidates.length, 1)] || null;
    return {
      date: dateKey,
      staffId: candidate?.staffId || "",
      staffName: candidate?.staffName || "",
      reason: candidate
        ? `${candidate.staffName} 当前轮换分最低，适合安排 ${dateKey} 节假日值班。`
        : "暂无可推荐成员，请先维护运营成员名单。",
    };
  });

  return {
    scheduleType: normalizedType,
    holidayDates: targetDates,
    holidaySlots,
    generatedAt: new Date().toISOString(),
    summary: candidates.length
      ? `已参考 ${holidaySlots} 个历史节假日/周末排班日，按“少值班、多休息优先”生成建议。`
      : "暂无可用成员，无法生成轮换建议。",
    candidates,
    dailyRecommendations,
  };
}

async function handleHolidayRotation(req, res) {
  const scheduleType = ensureString(req.body?.scheduleType || req.query?.type, "monitoring") || "monitoring";
  const holidayDates = ensureArray(req.body?.holidayDates || req.query?.holidayDates)
    .flatMap((item) => splitLooseStringList(item))
    .map(normalizeDateKey)
    .filter(Boolean);
  const [staffPayload, schedulePayload] = await Promise.all([
    readPrCollection("staff"),
    readPrCollection("schedule"),
  ]);
  const recommendation = buildHolidayRotationRecommendation({
    staff: staffPayload.staff || staffPayload.items || [],
    schedules: schedulePayload.schedules || [],
    scheduleType,
    holidayDates,
  });
  res.json({ ok: true, data: recommendation, recommendation });
}

const PR_CRISIS_LEVEL_META = {
  RED: { label: "一级·红色预警", color: "#dc2626", priority: 1, sentiment: 16 },
  ORANGE: { label: "二级·橙色预警", color: "#d97706", priority: 2, sentiment: 32 },
  YELLOW: { label: "三级·黄色关注", color: "#ca8a04", priority: 3, sentiment: 52 },
  GREEN: { label: "四级·绿色监测", color: "#0d9488", priority: 4, sentiment: 78 },
};

const PR_SENTIMENT_TREND_META = {
  FALLING: { label: "恶化中" },
  RISING: { label: "改善中" },
  VOLATILE: { label: "波动中" },
  STABLE: { label: "稳定" },
};

const PR_ALERT_LEVEL_META = {
  CRITICAL: { label: "紧急", color: "#dc2626" },
  WARNING: { label: "预警", color: "#d97706" },
  INFO: { label: "提示", color: "#0d9488" },
};

const PR_SPREAD_SCOPE_META = {
  CUSTOMER: { label: "客户侧风险", weight: 4 },
  INTERNAL: { label: "内部协同", weight: 2 },
  ARCHIVE: { label: "资料侧线索", weight: 3 },
  PRODUCT: { label: "产品侧风险", weight: 3 },
  SCHEDULE: { label: "排班侧风险", weight: 2 },
  TEAM: { label: "团队侧风险", weight: 2 },
};

function buildStablePrSignalId(prefix, ...parts) {
  const hash = crypto.createHash("sha1").update(parts.map((part) => ensureString(part)).join("|")).digest("hex").slice(0, 10);
  return `${prefix}-${hash}`;
}

function hoursAgoIso(hours) {
  return new Date(Date.now() - (Number(hours) || 0) * 60 * 60 * 1000).toISOString();
}

function dateDeltaDays(dateText) {
  const normalized = ensureString(dateText);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) return null;
  const target = new Date(`${normalized}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.ceil((target.getTime() - today.getTime()) / 86400000);
}

function normalizePrCrisisLevel(level, fallback = "YELLOW") {
  const normalized = ensureString(level).toUpperCase();
  return PR_CRISIS_LEVEL_META[normalized] ? normalized : fallback;
}

function levelPriority(level) {
  return PR_CRISIS_LEVEL_META[normalizePrCrisisLevel(level)]?.priority || 9;
}

function buildPrCrisisItem(input = {}) {
  const level = normalizePrCrisisLevel(input.crisisLevel);
  const firstSeenAt = ensureString(input.firstSeenAt) || hoursAgoIso(input.ageHours || 4);
  const lastUpdateAt = ensureString(input.lastUpdateAt) || new Date().toISOString();
  const sourceCount = Math.max(1, Math.round(toFiniteNumber(input.sourceCount, 1)));
  const hotnessBase = { RED: 8800, ORANGE: 5200, YELLOW: 2400, GREEN: 700 }[level] || 1200;
  const hotness = Math.max(1, Math.round(toFiniteNumber(input.hotness, hotnessBase + sourceCount * 320)));
  const sentimentIndex = Math.max(1, Math.min(99, Math.round(toFiniteNumber(input.sentimentIndex, PR_CRISIS_LEVEL_META[level].sentiment))));
  const suggestedAction = ensureString(input.suggestedAction)
    || (level === "RED"
      ? "立即升级负责人，同步事实、口径和处置节点。"
      : level === "ORANGE"
        ? "安排值班同事核实来源并回写处理进度。"
        : "保持观察，补齐资料和责任人。");

  return {
    id: ensureString(input.id) || buildStablePrSignalId("CR", input.sourceType, input.sourceId, input.title),
    sourceType: ensureString(input.sourceType, "system"),
    sourceId: ensureString(input.sourceId),
    title: ensureString(input.title, "待确认舆情信号"),
    crisisLevel: level,
    crisisLevelLabel: PR_CRISIS_LEVEL_META[level].label,
    category: ensureString(input.category, "系统信号"),
    spreadScope: ensureString(input.spreadScope, "INTERNAL"),
    spreadScopeLabel: ensureString(input.spreadScopeLabel)
      || PR_SPREAD_SCOPE_META[ensureString(input.spreadScope, "INTERNAL")]?.label
      || "内部协同",
    mediaFeedback: level === "GREEN" ? "POSITIVE" : level === "YELLOW" ? "MIXED" : "NEGATIVE",
    mediaFeedbackLabel: level === "GREEN" ? "正向稳定" : level === "YELLOW" ? "需要观察" : "偏负面",
    sentimentIndex,
    sentimentTrend: ensureString(input.sentimentTrend, level === "GREEN" ? "STABLE" : level === "YELLOW" ? "VOLATILE" : "FALLING"),
    sentimentDelta1h: toFiniteNumber(input.sentimentDelta1h, level === "GREEN" ? 0 : level === "YELLOW" ? -1.6 : -4.2),
    hotness,
    hotnessTrend: ensureString(input.hotnessTrend, level === "GREEN" ? "STABLE" : "RISING"),
    hotnessDelta1h: Math.max(0, Math.round(toFiniteNumber(input.hotnessDelta1h, level === "RED" ? 1400 : level === "ORANGE" ? 760 : level === "YELLOW" ? 220 : 0))),
    sourceCount,
    keyPlatforms: normalizeStringArray(input.keyPlatforms, ["系统数据"]),
    firstSeenAt,
    lastUpdateAt,
    timeToPeak: ensureString(input.timeToPeak),
    summary: ensureString(input.summary, "系统从客户、排班、成员或档案数据中识别到需要跟进的运营信号。"),
    riskTags: normalizeStringArray(input.riskTags, ["待核实"]),
    suggestedAction,
    assignedTo: ensureString(input.assignedTo, "舆情值班"),
  };
}

function textHasPrRiskSignal(text) {
  return /舆情|负面|投诉|危机|预警|风险|曝光|维权|监管|失误|阻塞|异常|逾期|泄露|口径|澄清|复盘/i.test(ensureString(text));
}

function buildLatestFollowUpText(customer) {
  const latest = ensureArray(customer?.followUpRecords)[0] || ensureObject(customer?.followUp, {});
  return [
    latest.result,
    latest.feedback,
    latest.nextStep,
    latest.nextAction,
    latest.notes,
    customer?.status,
    customer?.renewalIntent,
  ].map((item) => ensureString(item)).filter(Boolean).join("；");
}

function pushPrSignal(items, signal, maxCount = 30) {
  if (!signal?.title || items.length >= maxCount) return;
  const item = buildPrCrisisItem(signal);
  if (items.some((entry) => entry.id === item.id)) return;
  items.push(item);
}

function buildPrCrisisSignalsFromData({ customers, products, staff, schedules, archiveItems }) {
  const items = [];

  ensureArray(schedules).forEach((schedule) => {
    const scheduleType = ensureString(schedule?.scheduleType, "monitoring");
    ensureArray(schedule?.warnings).forEach((warning) => {
      const severity = ensureString(warning?.severity, "warning");
      const level = severity === "danger" || severity === "critical" ? "ORANGE" : "YELLOW";
      pushPrSignal(items, {
        id: buildStablePrSignalId("CR-SCH", schedule?.id, warning?.id, warning?.message),
        sourceType: "schedule",
        sourceId: ensureString(schedule?.id),
        title: `监测排班预警：${ensureString(warning?.message, "排班规则需要复核")}`,
        crisisLevel: level,
        category: "监测排班",
        spreadScope: "SCHEDULE",
        sourceCount: toFiniteNumber(warning?.count, 1),
        keyPlatforms: ["排班规则", scheduleType === "operations" ? "运营排班" : "监测排班"],
        summary: `${ensureString(schedule?.weekStart)} ${ensureString(schedule?.summary)} ${ensureString(warning?.message)}`.trim(),
        riskTags: [ensureString(warning?.rule || warning?.type, "规则预警"), ensureString(warning?.staffName)].filter(Boolean),
        suggestedAction: "先调整冲突班次，再保存排班并同步任务看板。",
        assignedTo: ensureString(warning?.staffName, "排班负责人"),
        firstSeenAt: ensureString(schedule?.createdAt) || hoursAgoIso(5),
        lastUpdateAt: ensureString(schedule?.updatedAt) || new Date().toISOString(),
      });
    });
  });

  ensureArray(customers).forEach((customer) => {
    const followText = buildLatestFollowUpText(customer);
    const days = dateDeltaDays(customer?.trialEndDate);
    const hasRenewalRisk = ensureString(customer?.renewalIntent) === "risk";
    const hasNegativeSignal = textHasPrRiskSignal(followText);
    const trialEnding = days != null && days >= 0 && days <= 14;
    if (!hasRenewalRisk && !hasNegativeSignal && !trialEnding) return;

    pushPrSignal(items, {
      id: buildStablePrSignalId("CR-CUST", customer?.id, customer?.updatedAt, followText),
      sourceType: "customer",
      sourceId: ensureString(customer?.id),
      title: `${hasRenewalRisk ? "客户续费风险" : trialEnding ? "试用临期风险" : "客户反馈风险"}：${ensureString(customer?.name, "未命名客户")}`,
      crisisLevel: hasRenewalRisk || hasNegativeSignal ? "ORANGE" : "YELLOW",
      category: "客户跟进",
      spreadScope: "CUSTOMER",
      sourceCount: Math.max(1, ensureArray(customer?.followUpRecords).length),
      keyPlatforms: ["客户管理", ensureString(customer?.owner, "客户负责人")],
      summary: followText || `客户状态为 ${ensureString(customer?.status, "未标记")}，需要补充跟进记录。`,
      riskTags: [
        hasRenewalRisk ? "续费风险" : "",
        trialEnding ? `试用 ${days} 天后到期` : "",
        hasNegativeSignal ? "负面反馈" : "",
      ].filter(Boolean),
      suggestedAction: "补齐最新跟进结果、异议点和下一步承诺，必要时升级负责人。",
      assignedTo: ensureString(customer?.owner, "客户负责人"),
      firstSeenAt: ensureString(customer?.createdAt) || hoursAgoIso(24),
      lastUpdateAt: ensureString(customer?.updatedAt) || new Date().toISOString(),
    });
  });

  ensureArray(products).forEach((product) => {
    ensureArray(product?.salesIssues).forEach((issue) => {
      const status = ensureString(issue?.status, "open");
      if (status === "closed" && !textHasPrRiskSignal(`${issue?.title} ${issue?.scenario} ${issue?.solution}`)) return;
      pushPrSignal(items, {
        id: buildStablePrSignalId("CR-PROD", product?.id, issue?.id, issue?.title),
        sourceType: "product",
        sourceId: ensureString(product?.id),
        title: `产品问题线索：${ensureString(issue?.title, product?.name || "待确认问题")}`,
        crisisLevel: status === "open" ? "YELLOW" : "GREEN",
        category: "产品反馈",
        spreadScope: "PRODUCT",
        sourceCount: 1,
        keyPlatforms: ["产品管理", ensureString(issue?.owner, product?.owner || "产品负责人")],
        summary: [issue?.scenario, issue?.solution].map((item) => ensureString(item)).filter(Boolean).join("；") || ensureString(product?.description),
        riskTags: ["产品问题", status === "open" ? "未闭环" : "已记录"],
        suggestedAction: "确认是否影响客户口径，补充解决方案和负责人。",
        assignedTo: ensureString(issue?.owner, product?.owner || "产品负责人"),
        firstSeenAt: ensureString(issue?.createdAt || product?.createdAt) || hoursAgoIso(24),
        lastUpdateAt: ensureString(product?.updatedAt) || new Date().toISOString(),
      });
    });
  });

  ensureArray(staff).forEach((member) => {
    const blockerText = ensureString(member?.workStatus?.blockers);
    const issueCount = ensureArray(member?.issues).length;
    const hasBlocker = Boolean(blockerText);
    if (!hasBlocker && !issueCount) return;
    pushPrSignal(items, {
      id: buildStablePrSignalId("CR-STAFF", member?.id, member?.updatedAt, blockerText, issueCount),
      sourceType: "staff",
      sourceId: ensureString(member?.id),
      title: `运营协同风险：${ensureString(member?.name, "成员")} ${hasBlocker ? "存在阻塞" : "有异常记录"}`,
      crisisLevel: hasBlocker ? "YELLOW" : "GREEN",
      category: "运营协同",
      spreadScope: "TEAM",
      sourceCount: Math.max(1, issueCount),
      keyPlatforms: ["运营工作", ensureString(member?.department, "团队")],
      summary: blockerText || `${issueCount} 条成员异常记录需要复盘。`,
      riskTags: [hasBlocker ? "工作阻塞" : "异常记录", ensureString(member?.position)].filter(Boolean),
      suggestedAction: "在运营工作页补充解决动作，确认是否影响值班或客户响应。",
      assignedTo: ensureString(member?.directManager || member?.name, "运营负责人"),
      firstSeenAt: ensureString(member?.createdAt) || hoursAgoIso(36),
      lastUpdateAt: ensureString(member?.updatedAt) || new Date().toISOString(),
    });
  });

  ensureArray(archiveItems).forEach((item) => {
    const text = `${item?.name}\n${item?.summary}\n${ensureArray(item?.keywords).join(" ")}\n${ensureArray(item?.tags).join(" ")}`;
    if (!textHasPrRiskSignal(text)) return;
    pushPrSignal(items, {
      id: buildStablePrSignalId("CR-ARCH", item?.fileId, item?.indexedAt, item?.name),
      sourceType: "archive",
      sourceId: ensureString(item?.fileId),
      title: `档案风险线索：${ensureString(item?.name, "未命名资料").replace(/^\d{10,14}-/, "")}`,
      crisisLevel: /负面|危机|投诉|曝光|泄露|监管/.test(text) ? "YELLOW" : "GREEN",
      category: "资料档案",
      spreadScope: "ARCHIVE",
      sourceCount: Math.max(1, ensureArray(item?.keywords).length),
      keyPlatforms: ["档案库", ensureString(item?.module, "archive")],
      summary: ensureString(item?.summary, "档案中出现风险或舆情相关关键词，建议补充标签和处置结论。"),
      riskTags: normalizeStringArray(item?.keywords, ensureArray(item?.tags)).slice(0, 4),
      suggestedAction: "打开档案核对原文，必要时生成 SOP 或同步任务看板。",
      assignedTo: "档案负责人",
      firstSeenAt: ensureString(item?.indexedAt) || hoursAgoIso(72),
      lastUpdateAt: ensureString(item?.indexedAt) || new Date().toISOString(),
    });
  });

  if (!items.length) {
    items.push(buildPrCrisisItem({
      id: "CR-SYSTEM-STABLE",
      sourceType: "system",
      title: "暂无高优先级舆情风险",
      crisisLevel: "GREEN",
      category: "系统巡检",
      spreadScope: "INTERNAL",
      sourceCount: 1,
      keyPlatforms: ["客户", "排班", "档案"],
      summary: "系统未发现客户续费、排班规则、成员阻塞或档案关键词中的高优风险。",
      riskTags: ["平稳"],
      suggestedAction: "继续维护客户跟进、排班预警和档案索引。",
      assignedTo: "舆情值班",
      firstSeenAt: hoursAgoIso(2),
      lastUpdateAt: new Date().toISOString(),
      sentimentTrend: "STABLE",
      hotnessTrend: "STABLE",
    }));
  }

  return items
    .sort((left, right) => levelPriority(left.crisisLevel) - levelPriority(right.crisisLevel)
      || right.hotness - left.hotness
      || String(right.lastUpdateAt).localeCompare(String(left.lastUpdateAt)));
}

function buildPrSignalSources({ items, customers, products, staff, schedules, archiveItems }) {
  const bucketSeeds = [
    { key: "customer", name: "客户跟进", count: items.filter((item) => item.sourceType === "customer").length, total: ensureArray(customers).length, keyword: "续费/反馈" },
    { key: "schedule", name: "监测排班", count: items.filter((item) => item.sourceType === "schedule").length, total: ensureArray(schedules).length, keyword: "规则预警" },
    { key: "archive", name: "档案资料", count: items.filter((item) => item.sourceType === "archive").length, total: ensureArray(archiveItems).length, keyword: "风险关键词" },
    { key: "product", name: "产品反馈", count: items.filter((item) => item.sourceType === "product").length, total: ensureArray(products).length, keyword: "问题线索" },
    { key: "staff", name: "运营协同", count: items.filter((item) => item.sourceType === "staff").length, total: ensureArray(staff).length, keyword: "阻塞/异常" },
  ];

  return bucketSeeds
    .map((bucket) => {
      const mentionCount = bucket.count * 100 + bucket.total * 8;
      const negative = bucket.count ? Math.min(82, 28 + bucket.count * 12) : 8;
      return {
        name: bucket.name,
        type: bucket.key.toUpperCase(),
        mentionCount,
        sentimentPositive: Math.max(6, 70 - negative),
        sentimentNeutral: bucket.count ? 100 - negative - Math.max(6, 70 - negative) : 34,
        sentimentNegative: negative,
        topKeyword: bucket.keyword,
        trend: bucket.count ? "RISING" : "STABLE",
      };
    })
    .filter((bucket) => bucket.mentionCount > 0)
    .sort((left, right) => right.mentionCount - left.mentionCount);
}

function buildPrAlertStream(items) {
  return ensureArray(items).slice(0, 10).map((item, index) => {
    const level = item.crisisLevel === "RED" ? "CRITICAL" : ["ORANGE", "YELLOW"].includes(item.crisisLevel) ? "WARNING" : "INFO";
    return {
      id: buildStablePrSignalId("ALT", item.id, index),
      timestamp: item.lastUpdateAt || new Date().toISOString(),
      level,
      source: item.category || "系统信号",
      message: item.crisisLevel === "GREEN" ? item.summary : item.suggestedAction || item.title,
      relatedCrisisId: item.id,
      actionRequired: level !== "INFO",
    };
  });
}

function buildPrCrisisTimeline(item) {
  if (!item) return { eventId: "", eventTitle: "", nodes: [] };
  const impact = item.crisisLevel === "RED" ? "CRITICAL" : item.crisisLevel === "ORANGE" ? "HIGH" : item.crisisLevel === "YELLOW" ? "MEDIUM" : "LOW";
  return {
    eventId: item.id,
    eventTitle: item.title,
    nodes: [
      {
        time: item.firstSeenAt || hoursAgoIso(4),
        type: "TRIGGER",
        label: "信号发现",
        description: `${item.category} 触发：${item.title}`,
        impact: "LOW",
      },
      {
        time: item.lastUpdateAt || new Date().toISOString(),
        type: "ASSESS",
        label: "风险研判",
        description: item.summary,
        impact,
      },
      {
        time: new Date().toISOString(),
        type: "ACTION",
        label: "处置建议",
        description: item.suggestedAction,
        impact,
      },
    ],
  };
}

function buildPrSentimentPulse(items) {
  const score = ensureArray(items).reduce((sum, item) => {
    if (item.crisisLevel === "RED") return sum + 26;
    if (item.crisisLevel === "ORANGE") return sum + 17;
    if (item.crisisLevel === "YELLOW") return sum + 8;
    return sum;
  }, 0);
  const index = Math.max(8, Math.min(88, Math.round(78 - score)));
  const hasMajorRisk = items.some((item) => ["RED", "ORANGE"].includes(item.crisisLevel));
  const hasWatchRisk = items.some((item) => item.crisisLevel === "YELLOW");
  return {
    currentTime: new Date().toISOString(),
    overallSentiment: {
      index,
      trend: hasMajorRisk ? "FALLING" : hasWatchRisk ? "VOLATILE" : "STABLE",
      delta24h: hasMajorRisk ? -Math.min(18, Math.round(score / 3)) : hasWatchRisk ? -3 : 0,
      signal: index < 30 ? "RISK" : index < 55 ? "CAUTION" : "STABLE",
    },
  };
}

async function buildPrCrisisRadarSnapshot(limit = 30) {
  const [customerPayload, productPayload, staffPayload, schedulePayload, archivePayload] = await Promise.all([
    readPrCollection("customers"),
    readPrCollection("products"),
    readPrCollection("staff"),
    readPrCollection("schedule"),
    readArchiveIndex(),
  ]);
  const customers = customerPayload.customers || [];
  const products = productPayload.products || [];
  const staff = staffPayload.staff || [];
  const schedules = schedulePayload.schedules || [];
  const archiveItems = archivePayload.items || [];
  const items = buildPrCrisisSignalsFromData({ customers, products, staff, schedules, archiveItems }).slice(0, limit);
  const sources = buildPrSignalSources({ items, customers, products, staff, schedules, archiveItems });
  const topItem = items[0] || null;
  const updatedAt = new Date().toISOString();

  return {
    meta: {
      version: "system-derived-1.0.0",
      generatedBy: "XY Workspace",
      generatedAt: updatedAt,
      dataSource: "system",
      sourceSummary: {
        customers: customers.length,
        products: products.length,
        staff: staff.length,
        schedules: schedules.length,
        archiveItems: archiveItems.length,
      },
    },
    crisisRadar: {
      refreshInterval: "manual",
      items,
    },
    sentimentPulse: buildPrSentimentPulse(items),
    mediaWatch: {
      sources,
    },
    crisisTimeline: buildPrCrisisTimeline(topItem),
    alertStream: {
      items: buildPrAlertStream(items),
    },
    enums: {
      crisisLevel: PR_CRISIS_LEVEL_META,
      sentimentTrend: PR_SENTIMENT_TREND_META,
      alertLevel: PR_ALERT_LEVEL_META,
      spreadScope: PR_SPREAD_SCOPE_META,
    },
    lastUpdated: updatedAt,
  };
}

async function handlePrCrisisRadar(req, res) {
  const limit = Math.min(Math.max(Number(req.query?.limit) || 30, 1), 80);
  const snapshot = await buildPrCrisisRadarSnapshot(limit);
  res.setHeader("Cache-Control", "no-store");
  res.json({ ok: true, data: snapshot, snapshot, lastUpdated: snapshot.lastUpdated });
}

app.get("/api/pr/products", async (req, res) => {
  try {
    await handlePrCollectionGet("products", res);
  } catch (err) {
    res.status(err?.statusCode || 500).json({ ok: false, error: err?.message || String(err) });
  }
});

app.post("/api/pr/products", async (req, res) => {
  try {
    await handlePrCollectionCreate("products", req, res);
  } catch (err) {
    res.status(err?.statusCode || 500).json({ ok: false, error: err?.message || String(err) });
  }
});

app.put("/api/pr/products/:id", async (req, res) => {
  try {
    await handlePrCollectionUpdate("products", req, res);
  } catch (err) {
    res.status(err?.statusCode || 500).json({ ok: false, error: err?.message || String(err) });
  }
});

app.delete("/api/pr/products/:id", async (req, res) => {
  try {
    await handlePrCollectionDelete("products", req, res);
  } catch (err) {
    res.status(err?.statusCode || 500).json({ ok: false, error: err?.message || String(err) });
  }
});

app.get("/api/pr/customers", async (req, res) => {
  try {
    await handlePrCollectionGet("customers", res);
  } catch (err) {
    res.status(err?.statusCode || 500).json({ ok: false, error: err?.message || String(err) });
  }
});

app.post("/api/pr/customers", async (req, res) => {
  try {
    await handlePrCollectionCreate("customers", req, res);
  } catch (err) {
    res.status(err?.statusCode || 500).json({ ok: false, error: err?.message || String(err) });
  }
});

app.put("/api/pr/customers/:id", async (req, res) => {
  try {
    await handlePrCollectionUpdate("customers", req, res);
  } catch (err) {
    res.status(err?.statusCode || 500).json({ ok: false, error: err?.message || String(err) });
  }
});

app.delete("/api/pr/customers/:id", async (req, res) => {
  try {
    await handlePrCollectionDelete("customers", req, res);
  } catch (err) {
    res.status(err?.statusCode || 500).json({ ok: false, error: err?.message || String(err) });
  }
});

app.get("/api/pr/staff", async (req, res) => {
  try {
    await handlePrCollectionGet("staff", res);
  } catch (err) {
    res.status(err?.statusCode || 500).json({ ok: false, error: err?.message || String(err) });
  }
});

app.post("/api/pr/staff", async (req, res) => {
  try {
    await handlePrCollectionCreate("staff", req, res);
  } catch (err) {
    res.status(err?.statusCode || 500).json({ ok: false, error: err?.message || String(err) });
  }
});

app.put("/api/pr/staff/:id", async (req, res) => {
  try {
    await handlePrCollectionUpdate("staff", req, res);
  } catch (err) {
    res.status(err?.statusCode || 500).json({ ok: false, error: err?.message || String(err) });
  }
});

app.delete("/api/pr/staff/:id", async (req, res) => {
  try {
    await handlePrCollectionDelete("staff", req, res);
  } catch (err) {
    res.status(err?.statusCode || 500).json({ ok: false, error: err?.message || String(err) });
  }
});

app.get("/api/pr/schedule", async (req, res) => {
  try {
    await handlePrCollectionGet("schedule", res);
  } catch (err) {
    res.status(err?.statusCode || 500).json({ ok: false, error: err?.message || String(err) });
  }
});

app.get("/api/pr/crisis-radar", async (req, res) => {
  try {
    await handlePrCrisisRadar(req, res);
  } catch (err) {
    res.status(err?.statusCode || 500).json({ ok: false, error: err?.message || String(err) });
  }
});

app.get("/api/pr/schedule/export", async (req, res) => {
  try {
    await handleScheduleExport(req, res);
  } catch (err) {
    res.status(err?.statusCode || 500).json({ ok: false, error: err?.message || String(err) });
  }
});

app.post("/api/pr/schedule/holiday-rotation", async (req, res) => {
  try {
    await handleHolidayRotation(req, res);
  } catch (err) {
    res.status(err?.statusCode || 500).json({ ok: false, error: err?.message || String(err) });
  }
});

app.get("/api/pr/attendance", async (req, res) => {
  try {
    await handleAttendanceGet(req, res);
  } catch (err) {
    res.status(err?.statusCode || 500).json({ ok: false, error: err?.message || String(err) });
  }
});

app.post("/api/pr/attendance", async (req, res) => {
  try {
    await handleAttendanceSave(req, res);
  } catch (err) {
    res.status(err?.statusCode || 500).json({ ok: false, error: err?.message || String(err) });
  }
});

app.post("/api/pr/attendance/generate", async (req, res) => {
  try {
    await handleAttendanceGenerate(req, res);
  } catch (err) {
    res.status(err?.statusCode || 500).json({ ok: false, error: err?.message || String(err) });
  }
});

app.put("/api/pr/schedule", async (req, res) => {
  try {
    const schedules = extractScheduleItems(req.body);
    if (!schedules) {
      throw createHttpError(400, "schedules payload is required");
    }

    const nextPayload = await writePrCollection("schedule", schedules);
    res.json(createPrResponse("schedule", nextPayload));
  } catch (err) {
    res.status(err?.statusCode || 500).json({ ok: false, error: err?.message || String(err) });
  }
});

app.get("/api/feishu/webhook/config", (req, res) => {
  res.json({
    ok: true,
    data: {
      publicUrl: buildAbsoluteUrl(FEISHU_WEBHOOK_PUBLIC_BASE_URL, FEISHU_WEBHOOK_PATH),
      validationMode: getFeishuWebhookValidationMode(),
      encryptKeyConfigured: Boolean(FEISHU_WEBHOOK_ENCRYPT_KEY),
      verificationTokenConfigured: Boolean(FEISHU_WEBHOOK_VERIFICATION_TOKEN),
    },
  });
});

app.get("/api/feishu/proxy/image/:token", async (req, res) => {
  try {
    await proxyFeishuMedia(req, res, req.params.token, "image");
  } catch (err) {
    console.error("[Feishu Proxy] image failed:", err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get("/api/feishu/proxy/file/:token", async (req, res) => {
  try {
    await proxyFeishuMedia(req, res, req.params.token, "file");
  } catch (err) {
    console.error("[Feishu Proxy] file failed:", err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get("/api/feishu/docs", async (req, res) => {
  try {
    const meta = await readDocsMeta();
    res.json({ ok: true, data: meta });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// POST /api/feishu/docs — 新建文档 / 绑定飞书文档
app.post("/api/feishu/docs", async (req, res) => {
  try {
    const { title, source, feishuUrl } = req.body;
    const meta = await readDocsMeta();
    const binding = source === "feishu" ? await resolveFeishuDocBindingCompat(feishuUrl) : null;
    const feishuDocId = binding?.docId || null;

    if (source === "feishu" && !binding) {
      return res.status(400).json({ ok: false, error: "Unable to resolve Feishu document link." });
    }

    if (false && source === "feishu" && !feishuDocId) {
      return res.status(400).json({ ok: false, error: "无法解析飞书文档链接" });
    }

    if (source === "feishu") {
      const existingDoc = meta.find((item) => (
        feishuDocId
          ? item.feishuDocId === feishuDocId
          : ensureString(item.feishuUrl) === ensureString(binding?.resolvedUrl || feishuUrl)
      ));
      if (existingDoc) {
        let existingContent = null;
        try {
          const raw = await fs.readFile(docContentPath(existingDoc.id), "utf-8");
          existingContent = JSON.parse(raw);
        } catch {
          existingContent = null;
        }

        return res.json({
          ok: true,
          data: existingDoc,
          content: existingContent,
          reused: true,
        });
      }
    }

    const docId = crypto.randomUUID();
    const now = new Date().toISOString();

    let doc = {
      id: docId,
      title: title || (source === "feishu" ? "飞书文档" : "未命名文档"),
      source: source || "local",
      feishuUrl: source === "feishu" ? feishuUrl : null,
      feishuDocId,
      feishuLinkType: binding?.linkType || null,
      syncMode: binding?.syncMode || (feishuDocId ? "api-first" : "browser-fallback"),
      lastSyncMethod: null,
      lastSyncError: binding?.bindingError || null,
      createdAt: now,
      updatedAt: now,
      lastSaved: now,
      lastSync: null,
    };
    doc.title = title || binding?.title || (source === "feishu" ? "飞书文档" : "未命名文档");
    doc.feishuUrl = source === "feishu" ? (binding?.resolvedUrl || feishuUrl) : null;
    doc.title = title || binding?.title || (source === "feishu" ? "Feishu Doc" : "Untitled Document");

    // 初始化文档内容
    const content = {
      html: `<h1>${doc.title}</h1><p>开始编辑...</p>`,
      text: doc.title,
      feishuRaw: null, // 飞书原始 Block 数据（后续对接时填充）
      version: 1,
    };
    content.html = `<h1>${doc.title}</h1><p>Loading Feishu content...</p>`;
    content.text = doc.title;
    content.version = 1;
    await fs.writeFile(docContentPath(docId), JSON.stringify(content, null, 2), "utf-8");

    meta.unshift(doc);
    await writeDocsMeta(meta);

    // 广播文档创建事件（前端立即显示在列表中）
    broadcastSSE("doc-created", doc);

    // 如果是飞书文档，后台异步拉取内容（不阻塞绑定响应）
    if (false && source === "feishu" && doc.feishuDocId) {
      console.log(`[Feishu] 首次绑定文档，后台异步拉取: ${doc.feishuDocId}`);
      // 异步拉取，不 await
      (async () => {
        try {
          const synced = await syncFeishuDocCompat(doc);
          if (synced) {
            // 读取更新后的内容，通过 SSE 广播给前端
            const raw = await fs.readFile(docContentPath(docId), "utf-8");
            const content = JSON.parse(raw);
            broadcastSSE("doc-update", {
              docId: doc.id,
              html: content.html,
              text: content.text,
              version: content.version,
            });
            console.log(`[Feishu] 异步拉取成功，已广播: ${doc.feishuDocId}`);
          } else {
            console.warn(`[Feishu] 异步拉取失败: ${doc.feishuDocId}`);
          }
        } catch (err) {
          console.error(`[Feishu] 异步拉取异常: ${doc.feishuDocId}`, err.message);
        }
      })();
    }

    let syncedContent = null;
    let syncError = null;
    let syncPending = false;
    let syncMessage = "";
    if (source === "feishu" && (doc.feishuDocId || doc.feishuUrl)) {
      if (shouldRunFeishuSyncInBackground(doc)) {
        queueFeishuDocSync(doc, { trigger: "bind" });
        syncedContent = await readDocContentIfExists(docId);
        syncPending = true;
        syncMessage = "文件夹同步已转入后台处理，当前页面会在同步完成后自动刷新内容。";
      } else {
        try {
          const synced = await syncFeishuDocCompat(doc);
          if (synced) {
            syncedContent = await readDocContentIfExists(docId);
            const updatedMeta = await readDocsMeta();
            doc = updatedMeta.find((item) => item.id === docId) || doc;
            if (syncedContent) {
              broadcastSSE("doc-update", {
                docId: doc.id,
                html: syncedContent.html,
                text: syncedContent.text,
                version: syncedContent.version,
                syncedAt: syncedContent.lastSyncAt,
              });
            }
          } else {
            const updatedMeta = await readDocsMeta();
            doc = updatedMeta.find((item) => item.id === docId) || doc;
            syncError = doc.lastSyncError || "Initial sync failed. Please check Feishu document permissions and retry.";
          }
        } catch (syncErr) {
          syncError = syncErr?.message || "Initial sync failed.";
        }
      }
    }

    res.json({ ok: true, data: doc, content: syncedContent, syncError, pending: syncPending, message: syncMessage });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// GET /api/feishu/docs/:docId/content — 获取文档内容
app.get("/api/feishu/docs/:docId/content", async (req, res) => {
  try {
    const { docId } = req.params;
    const filePath = docContentPath(docId);
    try {
      const raw = await fs.readFile(filePath, "utf-8");
      const content = JSON.parse(raw);
      res.json({ ok: true, ...content });
    } catch {
      res.json({ ok: true, html: "<p>空文档</p>", text: "", version: 0 });
    }
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// PUT /api/feishu/docs/:docId/content — 保存文档内容（前端编辑后 debounce 调用）
app.put("/api/feishu/docs/:docId/content", async (req, res) => {
  try {
    const { docId } = req.params;
    const { html, text } = req.body;
    const filePath = docContentPath(docId);

    let content;
    try {
      const raw = await fs.readFile(filePath, "utf-8");
      content = JSON.parse(raw);
    } catch {
      content = { version: 0, feishuRaw: null };
    }

    content.html = html;
    content.text = text;
    content.version = (content.version || 0) + 1;
    content.savedAt = new Date().toISOString();

    await fs.writeFile(filePath, JSON.stringify(content, null, 2), "utf-8");

    // 更新元数据
    const meta = await readDocsMeta();
    const doc = meta.find(d => d.id === docId);
    if (doc) {
      doc.lastSaved = new Date().toISOString();
      doc.updatedAt = new Date().toISOString();
      await writeDocsMeta(meta);
    }

    // TODO: 如果是飞书文档且配置了写入权限，可以推送到飞书
    // if (doc?.source === "feishu" && doc.feishuDocId) {
    //   await pushToFeishuDoc(doc.feishuDocId, html);
    // }

    res.json({ ok: true, version: content.version });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// DELETE /api/feishu/docs/:docId — 删除文档
app.delete("/api/feishu/docs/:docId", async (req, res) => {
  try {
    const { docId } = req.params;
    const meta = await readDocsMeta();
    const idx = meta.findIndex(d => d.id === docId);
    if (idx === -1) {
      return res.status(404).json({ ok: false, error: "Document not found" });
    }

    let content = null;
    try {
      const raw = await fs.readFile(docContentPath(docId), "utf-8");
      content = JSON.parse(raw);
    } catch {
      content = null;
    }

    await cleanupFeishuDocImportedArtifacts(content);

    meta.splice(idx, 1);
    await writeDocsMeta(meta);

    // 删除内容文件（忽略不存在的文件）
    try {
      await fs.unlink(docContentPath(docId));
    } catch { /* ignore */ }

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// GET /api/feishu/sse — SSE 长连接，实时推送文档变更
app.get("/api/feishu/sse", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");

  // 发送心跳
  const heartbeat = setInterval(() => {
    try {
      res.write(": heartbeat\n\n");
    } catch {
      clearInterval(heartbeat);
      sseClients.delete(res);
    }
  }, 30000);

  sseClients.add(res);

  req.on("close", () => {
    clearInterval(heartbeat);
    sseClients.delete(res);
  });
});

function calculateFeishuWebhookSignature(timestamp, nonce, bodyBuffer) {
  const prefix = Buffer.from(`${timestamp}${nonce}${FEISHU_WEBHOOK_ENCRYPT_KEY}`, "utf8");
  return crypto.createHash("sha256")
    .update(Buffer.concat([prefix, bodyBuffer]))
    .digest("hex");
}

function verifyFeishuWebhookSignature(req) {
  if (!FEISHU_WEBHOOK_ENCRYPT_KEY) {
    return;
  }

  const timestamp = req.get("X-Lark-Request-Timestamp") || "";
  const nonce = req.get("X-Lark-Request-Nonce") || "";
  const signature = (req.get("X-Lark-Signature") || "").toLowerCase();
  if (!timestamp || !nonce || !signature) {
    const error = new Error("Missing Feishu signature headers");
    error.statusCode = 401;
    throw error;
  }

  const actual = calculateFeishuWebhookSignature(
    timestamp,
    nonce,
    req.rawBodyBuffer || Buffer.from(req.rawBodyText || "", "utf8"),
  );
  if (actual.length !== signature.length) {
    const error = new Error("Invalid Feishu signature");
    error.statusCode = 401;
    throw error;
  }

  const left = Buffer.from(actual, "utf8");
  const right = Buffer.from(signature, "utf8");
  if (!crypto.timingSafeEqual(left, right)) {
    const error = new Error("Invalid Feishu signature");
    error.statusCode = 401;
    throw error;
  }
}

function decryptFeishuWebhookBody(encrypted) {
  if (!FEISHU_WEBHOOK_ENCRYPT_KEY) {
    const error = new Error("Missing FEISHU_WEBHOOK_ENCRYPT_KEY for encrypted Feishu webhook");
    error.statusCode = 500;
    throw error;
  }

  const payload = Buffer.from(encrypted, "base64");
  const iv = payload.subarray(0, 16);
  const ciphertext = payload.subarray(16);
  const key = crypto.createHash("sha256").update(FEISHU_WEBHOOK_ENCRYPT_KEY, "utf8").digest();
  const decipher = crypto.createDecipheriv("aes-256-cbc", key, iv);
  decipher.setAutoPadding(true);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return JSON.parse(decrypted.toString("utf8"));
}

function parseFeishuWebhookPayload(req) {
  if (req.body?.encrypt) {
    return decryptFeishuWebhookBody(req.body.encrypt);
  }
  return req.body ?? {};
}

function verifyFeishuWebhookToken(payload) {
  if (!FEISHU_WEBHOOK_VERIFICATION_TOKEN) {
    return;
  }
  const providedToken = payload?.token || payload?.header?.token;
  if (providedToken !== FEISHU_WEBHOOK_VERIFICATION_TOKEN) {
    const error = new Error("Invalid Feishu verification token");
    error.statusCode = 401;
    throw error;
  }
}

function normalizeFeishuWebhookEvent(payload) {
  const event = payload?.event;
  if (!event || typeof event !== "object") {
    return null;
  }

  if (event.change_type) {
    return event;
  }

  const eventType = payload?.header?.event_type || payload?.event_type;
  if (eventType === "drive.file.edit_v1") {
    const fileType = String(event.file_type || "").toLowerCase();
    if (fileType && fileType !== "doc" && fileType !== "docx") {
      console.log(`[Feishu Webhook] ignored ${eventType} for unsupported file type: ${fileType}`);
      return null;
    }
    if (!event.file_token) {
      console.log(`[Feishu Webhook] ignored ${eventType} without file_token`);
      return null;
    }
    return {
      ...event,
      obj_token: event.file_token,
      doc_token: event.file_token,
      change_type: "content_modified",
      source_event_type: eventType,
    };
  }

  return event;
}

async function processFeishuWebhookEvent(event) {
  if (!event) {
    return;
  }

  const { doc_token, obj_token, change_type } = event;
  if (change_type !== "docx_changed" && change_type !== "content_modified") {
    return;
  }

  const docToken = obj_token || doc_token;
  if (!docToken) {
    return;
  }

  const meta = await readDocsMeta();
  const doc = meta.find((item) => item.feishuDocId === docToken);
  if (!doc) {
    console.log(`[Feishu Webhook] ignored unbound doc change: ${docToken}`);
    return;
  }

  console.log(`[Feishu Webhook] syncing ${docToken} -> ${doc.id} (${doc.title})`);
  const synced = await syncFeishuDocCompat(doc);
  if (!synced) {
    return;
  }

  const filePath = docContentPath(doc.id);
  const raw = await fs.readFile(filePath, "utf-8");
  const content = JSON.parse(raw);
  broadcastSSE("doc-update", {
    docId: doc.id,
    html: content.html,
    text: content.text,
    version: content.version,
    syncedAt: content.lastSyncAt,
  });
  console.log(`[Feishu Webhook] broadcast doc update: ${doc.id}`);
}

app.post("/api/feishu/webhook", async (req, res) => {
  try {
    verifyFeishuWebhookSignature(req);
    const payload = parseFeishuWebhookPayload(req);
    verifyFeishuWebhookToken(payload);

    if (payload?.type === "url_verification") {
      return res.json({ challenge: payload.challenge });
    }

    const event = normalizeFeishuWebhookEvent(payload);
    if (!event) {
      return res.json({ code: 0 });
    }

    res.json({ code: 0 });

    void processFeishuWebhookEvent(event).catch((err) => {
      console.error("[Feishu Webhook] Error processing event:", err);
    });
  } catch (err) {
    if (res.headersSent) {
      return;
    }
    const statusCode = err?.statusCode || 500;
    console.error("[Feishu Webhook] request rejected:", err?.message || err);
    res.status(statusCode).json({ code: statusCode, msg: err?.message || "Webhook processing failed" });
  }
});

app.post("/api/feishu/docs/:docId/sync", async (req, res) => {
  try {
    const { docId } = req.params;
    const meta = await readDocsMeta();
    const doc = meta.find(d => d.id === docId);

    if (!doc) {
      return res.status(404).json({ ok: false, error: "文档不存在" });
    }
    if (doc.source !== "feishu" || (!doc.feishuDocId && !doc.feishuUrl)) {
      return res.status(400).json({ ok: false, error: "该文档不是飞书文档，无法同步" });
    }

    if (shouldRunFeishuSyncInBackground(doc)) {
      const job = queueFeishuDocSync(doc, { trigger: "manual-sync" });
      const content = await readDocContentIfExists(docId);
      return res.status(202).json({
        ok: true,
        pending: true,
        message: job.status === "running"
          ? "文件夹同步已转入后台处理，完成后当前页面会自动刷新。"
          : "文件夹同步任务已创建，完成后当前页面会自动刷新。",
        data: doc,
        content,
      });
    }

    const synced = await syncFeishuDocCompat(doc);

    if (synced) {
      const filePath = docContentPath(docId);
      const raw = await fs.readFile(filePath, "utf-8");
      const content = JSON.parse(raw);

      // 广播更新
      broadcastSSE("doc-update", {
        docId: doc.id,
        html: content.html,
        text: content.text,
        version: content.version,
        syncedAt: content.lastSyncAt,
      });

      // 返回最新的元数据
      const updatedMeta = await readDocsMeta();
      const updatedDoc = updatedMeta.find(d => d.id === docId);

      res.json({ ok: true, data: updatedDoc, content });
    } else {
      const updatedMeta = await readDocsMeta();
      const updatedDoc = updatedMeta.find(d => d.id === docId) || doc;
      res.json({
        ok: false,
        error: updatedDoc?.lastSyncError || "同步失败，请检查飞书文档权限",
      });
    }
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// POST /api/feishu/wiki/parse — 解析知识库链接，获取文档列表
app.post("/api/feishu/wiki/parse", async (req, res) => {
  try {
    const { url } = req.body;
    if (!url) {
      return res.status(400).json({ ok: false, error: "缺少 url 参数" });
    }

    const linkInfo = parseFeishuLinkInfo(url);
    if (!linkInfo?.isFeishuHost) {
      return res.status(400).json({ ok: false, error: "鏃犳硶瑙ｆ瀽椋炰功閾炬帴" });
    }

    if (linkInfo.requiresBrowserFallback || linkInfo.kind === "share" || linkInfo.kind === "file" || linkInfo.kind === "folder") {
      return res.json({
        ok: true,
        type: "doc",
        docId: null,
        title: "Feishu Shared Link",
        fallback: true,
        linkType: linkInfo.kind,
      });
    }

    const parsed = parseWikiUrl(url);
    if (!parsed) {
      return res.status(400).json({ ok: false, error: "无法解析飞书链接" });
    }

    const docId = extractFeishuDocId(url);
    if (docId && !url.includes("/wiki/")) {
      return res.json({ ok: true, type: "doc", docId, title: "飞书文档" });
    }

    let { spaceId, nodeToken } = parsed;

    if (nodeToken) {
      try {
        const resolvedNode = await resolveWikiNode(nodeToken);
        if (resolvedNode && isFeishuDocObjectType(resolvedNode.objType) && resolvedNode.objToken) {
          return res.json({
            ok: true,
            type: "doc",
            docId: resolvedNode.objToken,
            title: resolvedNode.title || "Feishu Doc",
            source: "wiki",
            nodeToken: resolvedNode.nodeToken,
          });
        }
        if (!spaceId && resolvedNode?.spaceId) {
          spaceId = resolvedNode.spaceId;
        }
      } catch (error) {
        return res.json({
          ok: true,
          type: "doc",
          docId: null,
          title: "Feishu Shared Link",
          fallback: true,
          linkType: linkInfo.kind,
          errorHint: error?.message || "Failed to resolve wiki link.",
        });
      }
    }

    if (!spaceId) {
      return res.status(400).json({ ok: false, error: "无法获取知识空间 ID，请确认链接格式是否正确" });
    }

    const docs = nodeToken
      ? await fetchWikiChildren(spaceId, nodeToken)
      : await fetchWikiChildren(spaceId);

    const docItems = docs.filter((item) => item.objType === "doc");

    res.json({
      ok: true,
      type: "wiki",
      spaceId,
      nodeToken,
      docs: docItems,
      total: docs.length,
      docCount: docItems.length,
    });
  } catch (err) {
    console.error("[Feishu Wiki] parse failed:", err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// POST /api/feishu/wiki/bind-batch — 批量绑定知识库文档
app.post("/api/feishu/wiki/bind-batch", async (req, res) => {
  try {
    const { items } = req.body;
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ ok: false, error: "items 不能为空" });
    }

    const meta = await readDocsMeta();
    const boundDocs = [];

    for (const item of items) {
      if (!item?.objToken) continue;

      const docId = crypto.randomUUID();
      const now = new Date().toISOString();
      const doc = {
        id: docId,
        title: item.title || "飞书文档",
        source: "feishu",
        feishuUrl: `https://open.feishu.cn/docx/${item.objToken}`,
        feishuDocId: item.objToken,
        createdAt: now,
        updatedAt: now,
        lastSaved: now,
        lastSync: null,
      };

      const content = {
        html: `<h1>${doc.title}</h1><p>同步中...</p>`,
        text: doc.title,
        feishuRaw: null,
        version: 1,
      };
      await fs.writeFile(docContentPath(docId), JSON.stringify(content, null, 2), "utf-8");

      meta.unshift(doc);
      boundDocs.push(doc);
    }

    await writeDocsMeta(meta);

    for (const doc of boundDocs) {
      broadcastSSE("doc-created", doc);
    }

    (async () => {
      for (const doc of boundDocs) {
        try {
          const synced = await syncFeishuDocCompat(doc);
          if (!synced) continue;

          const raw = await fs.readFile(docContentPath(doc.id), "utf-8");
          const content = JSON.parse(raw);
          broadcastSSE("doc-update", {
            docId: doc.id,
            html: content.html,
            text: content.text,
            version: content.version,
          });
          console.log(`[Feishu Wiki] 批量拉取成功: ${doc.title}`);
        } catch (err) {
          console.error(`[Feishu Wiki] 批量拉取失败: ${doc.title}`, err.message);
        }
      }
    })();

    res.json({ ok: true, data: boundDocs, count: boundDocs.length });
  } catch (err) {
    console.error("[Feishu Wiki] bind-batch failed:", err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// SPA 兜底：非 API、非静态资源的 GET 请求返回 index.html
// 排除 /login 相关路径，避免登录页被主应用覆盖
app.get(/^(?!\/(login|api|assets|logs|uploads|generated|favicon\.ico)).*/, async (req, res) => {
  res.sendFile(path.join(distDir, "index.html"));
});

await ensureBaseDirs();

const port = Number(process.env.PORT ?? 3088);
app.listen(port, () => {
  console.log(`WeChat MP desktop console: http://127.0.0.1:${port}`);
  console.log(`[Feishu Webhook] public url: ${buildAbsoluteUrl(FEISHU_WEBHOOK_PUBLIC_BASE_URL, FEISHU_WEBHOOK_PATH)}`);
  console.log(`[Feishu Webhook] validation mode: ${getFeishuWebhookValidationMode()}`);
});
