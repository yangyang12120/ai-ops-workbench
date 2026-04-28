import fs from "node:fs/promises";
import fsSync from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

function truthy(value, fallback = false) {
  if (value == null || value === "") {
    return fallback;
  }

  return ["1", "true", "yes", "on"].includes(String(value).toLowerCase());
}

function findExistingExecutablePath(candidates = []) {
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      if (fsSync.existsSync(candidate)) {
        return candidate;
      }
    } catch {
      // Ignore invalid candidate paths and continue probing.
    }
  }
  return null;
}

function resolveBrowserLaunchOptions(channel) {
  const normalizedChannel = String(channel || "").trim().toLowerCase();
  const envExecutablePath = process.env.BROWSER_EXECUTABLE_PATH || process.env.CHROME_EXECUTABLE_PATH || process.env.EDGE_EXECUTABLE_PATH;
  const windowsChromeCandidates = [
    process.env.PROGRAMFILES ? path.join(process.env.PROGRAMFILES, "Google", "Chrome", "Application", "chrome.exe") : null,
    process.env["PROGRAMFILES(X86)"] ? path.join(process.env["PROGRAMFILES(X86)"], "Google", "Chrome", "Application", "chrome.exe") : null,
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "Google", "Chrome", "Application", "chrome.exe") : null,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Users\\Administrator\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe",
  ];
  const windowsEdgeCandidates = [
    process.env.PROGRAMFILES ? path.join(process.env.PROGRAMFILES, "Microsoft", "Edge", "Application", "msedge.exe") : null,
    process.env["PROGRAMFILES(X86)"] ? path.join(process.env["PROGRAMFILES(X86)"], "Microsoft", "Edge", "Application", "msedge.exe") : null,
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "Microsoft", "Edge", "Application", "msedge.exe") : null,
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  ];

  const channelLaunch = { channel };
  if (normalizedChannel !== "chrome") {
    return channelLaunch;
  }

  const executablePath = findExistingExecutablePath([
    envExecutablePath,
    ...windowsChromeCandidates,
    ...windowsEdgeCandidates,
  ]);

  if (executablePath) {
    return { executablePath };
  }

  const bundledExecutablePath = chromium.executablePath();
  if (findExistingExecutablePath([bundledExecutablePath])) {
    return { executablePath: bundledExecutablePath };
  }

  throw new Error(`No supported browser executable found. Checked: ${[
    envExecutablePath,
    ...windowsChromeCandidates,
    ...windowsEdgeCandidates,
    bundledExecutablePath,
  ].filter(Boolean).join(" | ")}`);
}

export async function launchWechatContext(options = {}) {
  return launchPersistentBrowserContext({
    userDataDir:
      options.userDataDir ?? process.env.WECHAT_MP_SESSION_DIR ?? "sessions/chrome-profile",
    channel: options.channel ?? process.env.WECHAT_MP_BROWSER_CHANNEL ?? "chrome",
    headless: options.headless,
    slowMo: options.slowMo ?? process.env.WECHAT_MP_SLOW_MO ?? 80,
    timeoutMs: process.env.WECHAT_MP_TIMEOUT_MS ?? 20000,
    navigationTimeoutMs: process.env.WECHAT_MP_NAV_TIMEOUT_MS ?? 45000,
  });
}

export async function launchGeminiContext(options = {}) {
  return launchPersistentBrowserContext({
    userDataDir:
      options.userDataDir ?? process.env.GEMINI_WEB_SESSION_DIR ?? "sessions/gemini-profile",
    channel: options.channel ?? process.env.GEMINI_WEB_BROWSER_CHANNEL ?? "chrome",
    headless: options.headless,
    slowMo: options.slowMo ?? process.env.GEMINI_WEB_SLOW_MO ?? 80,
    timeoutMs: process.env.GEMINI_WEB_TIMEOUT_MS ?? 22000,
    navigationTimeoutMs: process.env.GEMINI_WEB_NAV_TIMEOUT_MS ?? 60000,
  });
}

export async function launchFeishuShareContext(options = {}) {
  return launchPersistentBrowserContext({
    userDataDir:
      options.userDataDir ?? process.env.FEISHU_SHARE_SESSION_DIR ?? "sessions/feishu-share-profile",
    channel: options.channel ?? process.env.FEISHU_SHARE_BROWSER_CHANNEL ?? "chrome",
    headless: options.headless,
    slowMo: options.slowMo ?? process.env.FEISHU_SHARE_SLOW_MO ?? 0,
    timeoutMs: process.env.FEISHU_SHARE_TIMEOUT_MS ?? 20000,
    navigationTimeoutMs: process.env.FEISHU_SHARE_NAV_TIMEOUT_MS ?? 45000,
    acceptDownloads: options.acceptDownloads ?? true,
    downloadsPath: options.downloadsPath,
  });
}

function isBrowserContextClosedError(error) {
  const message = String(error?.message || error || "");
  return /Target page, context or browser has been closed|browserContext\.newPage|Execution context was destroyed|Cannot find context with specified id/i.test(message);
}

function getExistingOpenPage(context) {
  return context.pages().find((page) => {
    try {
      return !page.isClosed();
    } catch {
      return false;
    }
  }) ?? null;
}

export async function launchPersistentBrowserContext(options = {}) {
  const userDataDir = path.resolve(options.userDataDir);
  await fs.mkdir(userDataDir, { recursive: true });
  const downloadsPath = options.downloadsPath ? path.resolve(options.downloadsPath) : null;
  if (downloadsPath) {
    await fs.mkdir(downloadsPath, { recursive: true });
  }

  const channel = options.channel ?? "chrome";
  const headless = options.headless ?? truthy(process.env.WECHAT_MP_HEADLESS, false);
  const slowMo = Number(options.slowMo ?? 80);
  const browserLaunchOptions = resolveBrowserLaunchOptions(channel);
  let lastError = null;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const context = await chromium.launchPersistentContext(userDataDir, {
      ...browserLaunchOptions,
      headless,
      slowMo,
      acceptDownloads: options.acceptDownloads ?? false,
      downloadsPath: downloadsPath ?? undefined,
      viewport: { width: 1440, height: 960 },
      ignoreHTTPSErrors: true,
      args: [
        "--disable-blink-features=AutomationControlled",
        "--disable-features=TranslateUI",
      ],
    });

    try {
      await context.addInitScript(() => {
        Object.defineProperty(navigator, "webdriver", { get: () => false });
      });

      const page = getExistingOpenPage(context) ?? (await context.newPage());
      page.setDefaultTimeout(Number(options.timeoutMs ?? 20000));
      page.setDefaultNavigationTimeout(Number(options.navigationTimeoutMs ?? 45000));

      return { context, page, userDataDir, channel, headless, downloadsPath };
    } catch (error) {
      lastError = error;
      await context.close().catch(() => {});
      if (!isBrowserContextClosedError(error) || attempt >= 1) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 350));
    }
  }

  throw lastError ?? new Error("Failed to launch persistent browser context.");
}
