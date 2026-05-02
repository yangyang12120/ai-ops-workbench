import fs from "node:fs/promises";
import path from "node:path";

const GEMINI_HOME_URL = "https://gemini.google.com/app";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function saveScreenshot(page, runDir, name) {
  const filePath = path.join(runDir, `${name}.png`);
  await page.screenshot({ path: filePath, fullPage: true });
  return filePath;
}

async function pageText(page) {
  return page.evaluate(() => document.body?.innerText ?? "");
}

async function clickByText(page, patterns) {
  return page.evaluate((items) => {
    const regexes = items.map((item) => new RegExp(item, "i"));
    const nodes = Array.from(document.querySelectorAll("button, a, div, span"));

    const isVisible = (node) => {
      const style = window.getComputedStyle(node);
      const rect = node.getBoundingClientRect();
      return style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0;
    };

    const interactive = (node) => {
      const role = node.getAttribute("role") ?? "";
      const cls = String(node.className ?? "");
      return role === "button" || /button|btn|action|fab|icon/i.test(cls) || ["BUTTON", "A"].includes(node.tagName);
    };

    for (const node of nodes) {
      const text = node.textContent?.replace(/\s+/g, " ").trim() ?? "";
      const aria = node.getAttribute("aria-label") ?? "";
      const title = node.getAttribute("title") ?? "";
      const haystack = `${text} ${aria} ${title}`.trim();
      if (!haystack || !isVisible(node) || !interactive(node)) {
        continue;
      }

      if (regexes.some((regex) => regex.test(haystack))) {
        node.click();
        return true;
      }
    }

    return false;
  }, patterns);
}

async function getPromptLocator(page) {
  const selectors = [
    "textarea",
    '[contenteditable="true"]',
    'div[role="textbox"]',
  ];

  for (const selector of selectors) {
    const locator = page.locator(selector).first();
    if ((await locator.count()) > 0) {
      return locator;
    }
  }

  return null;
}

async function fillPrompt(page, prompt) {
  const locator = await getPromptLocator(page);
  if (!locator) {
    throw new Error("Gemini prompt input not found");
  }

  try {
    await locator.fill(prompt);
    return;
  } catch {
    await locator.click();
    await page.keyboard.press("Control+A").catch(() => {});
    await page.keyboard.type(prompt, { delay: 12 });
  }
}

async function isGeminiReady(page) {
  if (!page.url().includes("gemini.google.com")) {
    return false;
  }

  const locator = await getPromptLocator(page);
  return Boolean(locator && (await locator.count()) > 0);
}

async function waitUntilGeminiLoggedIn(page, timeoutMs = 10 * 60 * 1000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await isGeminiReady(page)) {
      return true;
    }

    await sleep(1500);
    if (!page.url().includes("gemini.google.com")) {
      await page.goto(GEMINI_HOME_URL, { waitUntil: "domcontentloaded" }).catch(() => {});
    }
  }

  throw new Error("Gemini web login not completed within timeout");
}

async function prepareNewGeminiImageSession(page) {
  await page.goto(GEMINI_HOME_URL, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle").catch(() => {});

  // Best effort: isolate the run in a fresh chat.
  await clickByText(page, ["^New chat$", "^新对话$", "^新聊天$"]).catch(() => false);
  await sleep(800);

  // Best effort: switch to image generation mode if the entry is visible.
  await clickByText(page, ["Create image", "创建图片", "创建图像"]).catch(() => false);
  await sleep(800);
}

async function readLargeImageCount(page) {
  return page.evaluate(() => {
    return Array.from(document.images).filter((img) => {
      const rect = img.getBoundingClientRect();
      return img.naturalWidth >= 360 && img.naturalHeight >= 360 && rect.width > 120 && rect.height > 120;
    }).length;
  });
}

async function submitPrompt(page) {
  const sendClicked = await clickByText(page, [
    "^Send$",
    "^发送$",
    "^提交$",
    "^Run$",
    "Generate",
    "生成",
  ]);

  if (!sendClicked) {
    await page.keyboard.press("Enter");
  }
}

async function tryDownloadImage(page, outputDir) {
  const downloadPromise = page.waitForEvent("download", { timeout: 4000 }).catch(() => null);
  const clicked = await clickByText(page, [
    "Download full size image",
    "Download image",
    "下载全尺寸图片",
    "下载图片",
  ]);

  if (!clicked) {
    return null;
  }

  const download = await downloadPromise;
  if (!download) {
    return null;
  }

  const ext = path.extname(download.suggestedFilename()) || ".png";
  const filePath = path.join(outputDir, `${Date.now()}-gemini-web${ext}`);
  await download.saveAs(filePath);
  return filePath;
}

async function screenshotLargestImage(page, outputDir) {
  const info = await page.evaluate(() => {
    const candidates = Array.from(document.images)
      .map((img, index) => {
        const rect = img.getBoundingClientRect();
        return {
          index,
          area: img.naturalWidth * img.naturalHeight,
          naturalWidth: img.naturalWidth,
          naturalHeight: img.naturalHeight,
          visibleArea: rect.width * rect.height,
        };
      })
      .filter((item) => item.naturalWidth >= 360 && item.naturalHeight >= 360 && item.visibleArea > 20000)
      .sort((a, b) => b.area - a.area);

    return candidates[0] ?? null;
  });

  if (!info) {
    throw new Error("Gemini web returned no detectable image");
  }

  const locator = page.locator("img").nth(info.index);
  const filePath = path.join(outputDir, `${Date.now()}-gemini-web.png`);
  await locator.screenshot({ path: filePath });
  return filePath;
}

export async function initGeminiWebLogin(page, runDir, timeoutMs) {
  await page.goto(GEMINI_HOME_URL, { waitUntil: "domcontentloaded" });
  await saveScreenshot(page, runDir, "gemini-login-page");
  await waitUntilGeminiLoggedIn(page, timeoutMs);
  await saveScreenshot(page, runDir, "gemini-login-success");
  return { url: page.url() };
}

export async function ensureGeminiWebLoggedIn(page, runDir) {
  await page.goto(GEMINI_HOME_URL, { waitUntil: "domcontentloaded" });
  if (await isGeminiReady(page)) {
    return true;
  }

  const text = await pageText(page);
  await saveScreenshot(page, runDir, "gemini-login-required");
  if (/sign in|登录|继续使用 google/i.test(text) || page.url().includes("accounts.google.com")) {
    throw new Error("Gemini web session expired. Run Gemini Web login first.");
  }

  throw new Error("Gemini web is not ready");
}

export async function generateGeminiWebImage(page, runDir, options) {
  const prompt = String(options.prompt ?? "").trim();
  if (!prompt) {
    throw new Error("prompt is required");
  }

  const outputDir = path.resolve(options.outputDir);
  await fs.mkdir(outputDir, { recursive: true });

  await ensureGeminiWebLoggedIn(page, runDir);
  await prepareNewGeminiImageSession(page);
  await saveScreenshot(page, runDir, "gemini-web-ready");

  const beforeCount = await readLargeImageCount(page);
  await fillPrompt(page, prompt);
  await submitPrompt(page);
  await saveScreenshot(page, runDir, "gemini-web-submitted");

  await page.waitForFunction(
    (previousCount) => {
      const count = Array.from(document.images).filter((img) => {
        const rect = img.getBoundingClientRect();
        return img.naturalWidth >= 360 && img.naturalHeight >= 360 && rect.width > 120 && rect.height > 120;
      }).length;

      return count > previousCount;
    },
    beforeCount,
    { timeout: 180000 },
  );

  await sleep(1500);
  let filePath = await tryDownloadImage(page, outputDir);
  if (!filePath) {
    filePath = await screenshotLargestImage(page, outputDir);
  }

  await saveScreenshot(page, runDir, "gemini-web-finished");
  return {
    filePath,
    filename: path.basename(filePath),
    mimeType: "image/png",
    prompt,
    model: "gemini-web-membership",
    provider: "web",
  };
}
