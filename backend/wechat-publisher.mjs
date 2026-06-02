import fs from "node:fs/promises";
import path from "node:path";

const MP_HOME_URL = "https://mp.weixin.qq.com/";
const LOGIN_QR_SELECTOR = ".login__type__container__scan__qrcode";
const LOGIN_QR_SELECTORS = [
  ".login__type__container__scan__qrcode img",
  ".login__type__container__scan__qrcode",
  ".login__type__container__qrcode img",
  ".login__qrcode img",
  "img[src*='qrcode']",
  "img[src*='scan']",
];
const EDITOR_READY_SELECTORS = ["#title", "#author", "#js_submit", '[contenteditable="true"]'];
const TITLE_SELECTORS = [
  "#title",
  "textarea#title",
  'textarea[placeholder*="标题"]',
  'input[placeholder*="标题"]',
  "input[type='text']",
];
const AUTHOR_SELECTORS = ["#author", 'input[placeholder*="作者"]'];
const DIGEST_SELECTORS = ["#js_description", 'textarea[placeholder*="摘要"]', 'textarea[placeholder*="选填"]'];
const COVER_UPLOAD_BUTTON_PATTERNS = ["上传封面", "本地上传", "选择图片", "上传图片"];
const GENERIC_CONFIRM_BUTTON_PATTERNS = ["确定", "完成", "保存"];
const PUBLISH_SECURITY_TEXT = ["微信验证", "管理员确认", "扫码确认", "风险操作保护"];
const PUBLISH_QUOTA_TEXT = ["今天还可以群发", "今日群发次数已用完"];
const PUBLISH_CONFIRM_BUTTON_PATTERNS = [
  "^继续群发$",
  "^立即群发$",
  "^确认群发$",
  "^群发$",
  "^发表$",
  "^发布$",
  "^发送$",
];
const PUBLISH_SUCCESS_TEXT = ["群发成功", "发表成功", "发布成功", "已发表", "已发布"];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function ensureDir(dirPath) {
  await fs.mkdir(dirPath, { recursive: true });
}

export async function createRunDir(root = "logs") {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const runDir = path.resolve(root, stamp);
  await ensureDir(runDir);
  return runDir;
}

export async function saveScreenshot(page, runDir, name) {
  const filePath = path.join(runDir, `${name}.png`);
  await page.screenshot({ path: filePath, fullPage: true });
  return filePath;
}

async function waitForLoginPreviewReady(page, timeoutMs = 15000) {
  await page.waitForFunction(
    (qrSelectors) => {
      const token = (
        window.wx?.commonData?.data?.t ??
        window.commonData?.data?.t ??
        new URLSearchParams(location.search).get("token")
      );
      if (token) return true;

      return qrSelectors.some((selector) => {
        const node = document.querySelector(selector);
        if (!node) return false;
        const rect = node.getBoundingClientRect();
        const visible = rect.width > 80 && rect.height > 80;
        if (!visible) return false;
        if (node.tagName === "IMG") {
          return node.complete === true && node.naturalWidth > 80 && node.naturalHeight > 80;
        }
        const img = node.querySelector?.("img");
        if (!img) return true;
        return img.complete === true && img.naturalWidth > 80 && img.naturalHeight > 80;
      });
    },
    LOGIN_QR_SELECTORS,
    { timeout: timeoutMs },
  ).catch(() => {});
}

async function saveLoginQrScreenshot(page, runDir) {
  const filePath = path.join(runDir, "login-qrcode.png");
  for (const selector of LOGIN_QR_SELECTORS) {
    const locator = page.locator(selector).first();
    if ((await locator.count()) === 0) {
      continue;
    }

    try {
      const box = await locator.boundingBox();
      if (!box || box.width < 80 || box.height < 80) {
        continue;
      }
      await locator.screenshot({ path: filePath });
      return filePath;
    } catch {
      // Try the next selector; WeChat occasionally changes the QR wrapper.
    }
  }
  return "";
}

async function saveLoginPreview(page, runDir) {
  if (!runDir) return "";
  await waitForLoginPreviewReady(page, 4000);
  const filePath = await saveScreenshot(page, runDir, "login-page");
  await saveLoginQrScreenshot(page, runDir);
  return filePath;
}

async function pageContains(page, fragments) {
  return page.evaluate((items) => {
    const text = document.body?.innerText ?? "";
    return items.some((item) => text.includes(item));
  }, fragments);
}

async function clickByDomText(page, patterns) {
  return page.evaluate((items) => {
    const regexes = items.map((item) => new RegExp(item));
    const nodes = Array.from(document.querySelectorAll("button, a, div, span"));

    const isVisible = (node) => {
      const style = window.getComputedStyle(node);
      const rect = node.getBoundingClientRect();
      return style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0;
    };

    const isInteractive = (node) => {
      const tag = node.tagName;
      const cls = String(node.className ?? "");
      const role = node.getAttribute("role") ?? "";
      return (
        tag === "BUTTON" ||
        tag === "A" ||
        role === "button" ||
        /btn|button|submit|send|publish|dialog|footer/i.test(cls)
      );
    };

    for (const node of nodes) {
      const text = node.textContent?.replace(/\s+/g, " ").trim() ?? "";
      if (!text || !isVisible(node) || !isInteractive(node)) {
        continue;
      }

      if (regexes.some((regex) => regex.test(text))) {
        node.click();
        return { clicked: true, text };
      }
    }

    return { clicked: false, text: null };
  }, patterns);
}

async function fillBySelectors(page, selectors, value) {
  if (!value) {
    return false;
  }

  for (const selector of selectors) {
    const locator = page.locator(selector).first();
    if ((await locator.count()) === 0) {
      continue;
    }

    try {
      await locator.click({ force: true });
      await locator.fill(value);
      return true;
    } catch {
      // Try next selector.
    }
  }

  return false;
}

async function getToken(page) {
  return page.evaluate(() => {
    return (
      window.wx?.commonData?.data?.t ??
      window.commonData?.data?.t ??
      new URLSearchParams(location.search).get("token")
    );
  });
}

function isPageClosedError(error) {
  return /Target page, context or browser has been closed|Page closed|Context closed/i.test(String(error?.message || error || ""));
}

async function refreshLoginPreview(page, runDir) {
  if (!runDir) return;
  try {
    await saveLoginPreview(page, runDir);
  } catch {
    // Preview refresh is best-effort; the login loop handles fatal page errors.
  }
}

async function waitUntilLoggedIn(page, timeoutMs = 10 * 60 * 1000, options = {}) {
  const start = Date.now();
  let lastPreviewAt = 0;

  while (Date.now() - start < timeoutMs) {
    let token = "";
    try {
      token = await getToken(page);
    } catch (error) {
      if (isPageClosedError(error)) {
        throw new Error("公众号登录浏览器窗口已关闭，请重新点击“公众号登录”并扫码。");
      }
      throw error;
    }

    if (token) {
      return token;
    }

    if (options.runDir && Date.now() - lastPreviewAt > 3000) {
      await refreshLoginPreview(page, options.runDir);
      lastPreviewAt = Date.now();
    }

    await sleep(1500);
    if (!page.url().startsWith(MP_HOME_URL)) {
      await page.goto(MP_HOME_URL, { waitUntil: "domcontentloaded" });
    }
  }

  throw new Error("Login not completed within timeout");
}

function createWechatSessionExpiredError() {
  const error = new Error("公众号登录已过期，请先点击“公众号登录”并扫码完成登录。");
  error.statusCode = 428;
  return error;
}

export async function initLogin(page, runDir, timeoutMs) {
  await page.goto(MP_HOME_URL, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle", { timeout: 10000 }).catch(() => {});
  await waitForLoginPreviewReady(page, 15000);
  await saveLoginPreview(page, runDir);
  const token = await waitUntilLoggedIn(page, timeoutMs, { runDir });
  await saveScreenshot(page, runDir, "login-success");
  return { token };
}

export async function ensureLoggedIn(page, runDir) {
  await page.goto(MP_HOME_URL, { waitUntil: "domcontentloaded" });
  const token = await getToken(page);
  if (token) {
    return token;
  }

  await saveScreenshot(page, runDir, "login-required");
  throw createWechatSessionExpiredError();
}

async function openEditor(page, token) {
  const editorUrl =
    `https://mp.weixin.qq.com/cgi-bin/appmsg?t=media/appmsg_edit_v2&action=edit` +
    `&isNew=1&type=10&createType=0&lang=zh_CN&token=${token}`;

  await page.goto(editorUrl, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle").catch(() => {});

  await page.waitForFunction(
    (selectors) => {
      const isVisible = (node) => {
        if (!node) {
          return false;
        }

        const style = window.getComputedStyle(node);
        const rect = node.getBoundingClientRect();
        return style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0;
      };

      return selectors.some((selector) => isVisible(document.querySelector(selector)));
    },
    EDITOR_READY_SELECTORS,
    { timeout: 30000 },
  );
}

async function uploadCover(page, filePath) {
  const fileInputs = page.locator('input[type="file"]');
  const count = await fileInputs.count();
  let uploaded = false;

  if (count > 0) {
    for (let index = 0; index < count; index += 1) {
      try {
        await fileInputs.nth(index).setInputFiles(filePath);
        uploaded = true;
        break;
      } catch {
        // Try next file input.
      }
    }
  }

  if (!uploaded) {
    const chooserPromise = page.waitForEvent("filechooser", { timeout: 5000 }).catch(() => null);
    const clicked = await clickByDomText(page, COVER_UPLOAD_BUTTON_PATTERNS);
    const chooser = clicked.clicked ? await chooserPromise : null;
    if (chooser) {
      await chooser.setFiles(filePath);
      uploaded = true;
    }
  }

  if (!uploaded) {
    throw new Error("Cover upload input not found");
  }

  await sleep(3000);

  // Some cover flows open a crop dialog before the form can continue.
  await clickByDomText(page, GENERIC_CONFIRM_BUTTON_PATTERNS);
  await sleep(1000);
}

async function setEditorHtml(page, html) {
  const done = await page.evaluate((contentHtml) => {
    const isVisible = (node) => {
      if (!node) {
        return false;
      }

      const style = window.getComputedStyle(node);
      const rect = node.getBoundingClientRect();
      return style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0;
    };

    const candidates = Array.from(document.querySelectorAll('[contenteditable="true"]'))
      .filter(isVisible)
      .map((node) => {
        const rect = node.getBoundingClientRect();
        const hint = [
          node.getAttribute("data-placeholder") ?? "",
          node.getAttribute("aria-label") ?? "",
          node.getAttribute("placeholder") ?? "",
          node.textContent ?? "",
          node.parentElement?.textContent ?? "",
        ].join(" ");

        let score = rect.width * rect.height;
        if (/正文|内容|开始写/.test(hint)) {
          score += 1_000_000;
        }
        if (node.closest('[class*="editor"], [class*="rich"], [class*="content"], [id*="editor"]')) {
          score += 100_000;
        }

        return { node, score };
      })
      .sort((left, right) => right.score - left.score);

    const editor = candidates[0]?.node;
    if (!editor) {
      return false;
    }

    editor.focus();

    const selection = window.getSelection();
    if (selection) {
      selection.removeAllRanges();
      const range = document.createRange();
      range.selectNodeContents(editor);
      selection.addRange(range);
    }

    editor.innerHTML = contentHtml;
    ["beforeinput", "input", "change", "keyup", "blur"].forEach((eventName) => {
      editor.dispatchEvent(new Event(eventName, { bubbles: true }));
    });
    return true;
  }, html);

  if (!done) {
    throw new Error("Unable to write content into the editor");
  }
}

async function saveDraft(page) {
  const saveButton = page.locator("#js_submit").first();
  if ((await saveButton.count()) > 0) {
    await saveButton.click();
  } else {
    const clicked = await clickByDomText(page, ["^保存$", "保存草稿"]);
    if (!clicked.clicked) {
      throw new Error("Save button not found");
    }
  }

  await sleep(4000);
}

async function handlePublishFlow(page, runDir) {
  const sendButton = page.locator("#js_send").first();
  if ((await sendButton.count()) > 0) {
    await sendButton.click();
  } else {
    const clicked = await clickByDomText(page, ["保存并群发", "群发", "发布", "发表"]);
    if (!clicked.clicked) {
      throw new Error("Publish button not found");
    }
  }

  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (await pageContains(page, PUBLISH_SECURITY_TEXT)) {
      await saveScreenshot(page, runDir, "publish-verification-required");
      throw new Error("Publish requires manual verification in WeChat security flow");
    }

    if (await pageContains(page, PUBLISH_QUOTA_TEXT)) {
      throw new Error("Today publish quota is exhausted");
    }

    // Some accounts have a checkbox to auto-insert ads.
    const autoInsertAd = page.locator(".js_auto_insert_ad").first();
    if ((await autoInsertAd.count()) > 0) {
      try {
        const checked = await autoInsertAd.isChecked();
        if (checked) {
          await autoInsertAd.uncheck({ force: true });
        }
      } catch {
        // Ignore ad toggle failures.
      }
    }

    const clicked = await clickByDomText(page, PUBLISH_CONFIRM_BUTTON_PATTERNS);
    if (clicked.clicked) {
      await sleep(2500);
    }

    if (await pageContains(page, PUBLISH_SUCCESS_TEXT)) {
      return;
    }

    await sleep(1000);
  }

  await saveScreenshot(page, runDir, "publish-timeout");
  throw new Error("Timed out while waiting for publish result");
}

export async function publishArticle(page, article, runDir) {
  const token = await ensureLoggedIn(page, runDir);
  await saveScreenshot(page, runDir, "dashboard");
  await openEditor(page, token);
  await saveScreenshot(page, runDir, "editor-opened");

  const titleFilled = await fillBySelectors(page, TITLE_SELECTORS, article.title);
  if (!titleFilled) {
    throw new Error("Title input not found");
  }

  await fillBySelectors(page, AUTHOR_SELECTORS, article.author);
  await fillBySelectors(page, DIGEST_SELECTORS, article.digest);

  await uploadCover(page, article.coverImagePath);
  await saveScreenshot(page, runDir, "cover-uploaded");

  await setEditorHtml(page, article.html);
  await sleep(1000);
  await saveScreenshot(page, runDir, "content-filled");

  await saveDraft(page);
  await saveScreenshot(page, runDir, "draft-saved");

  if (!article.publishImmediately) {
    return { status: "draft_saved" };
  }

  await handlePublishFlow(page, runDir);
  await saveScreenshot(page, runDir, "publish-finished");
  return { status: "published" };
}

export async function writeRunMeta(runDir, payload) {
  await ensureDir(runDir);
  await fs.writeFile(
    path.join(runDir, "result.json"),
    `${JSON.stringify(payload, null, 2)}\n`,
    "utf8",
  );
}
