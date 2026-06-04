import fs from "node:fs/promises";
import path from "node:path";

const MP_HOME_URL = "https://mp.weixin.qq.com/";
const SCAN_QR_URL = "https://mp.weixin.qq.com/cgi-bin/scanloginqrcode";
const BIZ_LOGIN_URL = "https://mp.weixin.qq.com/cgi-bin/bizlogin";
const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125 Safari/537.36";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function splitSetCookieHeader(value = "") {
  return String(value)
    .split(/,(?=\s*[^;,=\s]+=)/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function getSetCookieHeaders(headers) {
  if (typeof headers.getSetCookie === "function") {
    return headers.getSetCookie();
  }

  const raw = headers.get("set-cookie");
  return raw ? splitSetCookieHeader(raw) : [];
}

function parseCookieHeader(cookieHeader = "") {
  const jar = new Map();
  for (const item of String(cookieHeader).split(";")) {
    const [rawName, ...rest] = item.trim().split("=");
    const name = rawName?.trim();
    if (!name) continue;
    jar.set(name, rest.join("="));
  }
  return jar;
}

function mergeCookieHeader(cookieHeader = "", setCookies = []) {
  const jar = parseCookieHeader(cookieHeader);
  for (const setCookie of setCookies) {
    const [pair, ...attrs] = String(setCookie).split(";");
    const [rawName, ...rest] = pair.trim().split("=");
    const name = rawName?.trim();
    if (!name) continue;

    const value = rest.join("=");
    const attrText = attrs.join(";").toLowerCase();
    const isExpired = /max-age\s*=\s*0/.test(attrText) || /expires\s*=\s*thu,\s*01 jan 1970/.test(attrText);
    if (isExpired || value === "EXPIRED") {
      jar.delete(name);
    } else {
      jar.set(name, value);
    }
  }

  return Array.from(jar.entries()).map(([name, value]) => `${name}=${value}`).join("; ");
}

function buildUrl(endpoint, query = null) {
  const url = new URL(endpoint);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, String(value));
      }
    }
  }
  return url.toString();
}

export async function mpRequest(options = {}) {
  const headers = {
    Referer: MP_HOME_URL,
    Origin: MP_HOME_URL.slice(0, -1),
    "User-Agent": USER_AGENT,
    "Accept-Encoding": "identity",
    ...(options.headers || {}),
  };
  if (options.cookie) {
    headers.Cookie = options.cookie;
  }

  const requestOptions = {
    method: options.method || "GET",
    headers,
    redirect: options.redirect || "follow",
  };

  if (requestOptions.method === "POST") {
    requestOptions.headers["Content-Type"] = "application/x-www-form-urlencoded";
    requestOptions.body = new URLSearchParams(options.body || {}).toString();
  }

  const response = await fetch(buildUrl(options.endpoint, options.query), requestOptions);
  const setCookies = getSetCookieHeaders(response.headers);
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`WeChat request failed (${response.status}): ${detail.slice(0, 300)}`);
  }

  if (options.parseJson) {
    const text = await response.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(`WeChat returned non-JSON response: ${text.slice(0, 200)}`);
    }
    return { data, setCookies, response };
  }

  return { response, setCookies };
}

function extractTokenFromLoginResponse(data = {}) {
  const redirectUrl = String(data?.redirect_url || "").trim();
  if (!redirectUrl) return "";
  return new URL(redirectUrl, MP_HOME_URL).searchParams.get("token") || "";
}

async function saveWechatWebSession(sessionPath, payload) {
  await fs.mkdir(path.dirname(sessionPath), { recursive: true });
  const session = {
    savedAt: new Date().toISOString(),
    ...payload,
  };
  await fs.writeFile(sessionPath, `${JSON.stringify(session, null, 2)}\n`, "utf8");
  return session;
}

export async function readWechatWebSession(sessionPath) {
  try {
    const parsed = JSON.parse(await fs.readFile(sessionPath, "utf8"));
    return parsed?.token && parsed?.cookieHeader ? parsed : null;
  } catch {
    return null;
  }
}

export async function clearWechatWebSession(sessionPath) {
  await fs.rm(sessionPath, { force: true }).catch(() => {});
}

export function hasUsableWechatWebSession(session) {
  return Boolean(session?.token && session?.cookieHeader);
}

async function writeJsonDebug(runDir, fileName, payload) {
  if (!runDir) return;
  await fs.writeFile(path.join(runDir, fileName), `${JSON.stringify(payload, null, 2)}\n`, "utf8").catch(() => {});
}

async function createLoginQrCode(runDir) {
  const sessionId = `${Date.now()}${Math.floor(Math.random() * 100)}`;
  const start = await mpRequest({
    endpoint: BIZ_LOGIN_URL,
    method: "POST",
    query: {
      action: "startlogin",
    },
    body: {
      userlang: "zh_CN",
      redirect_url: "",
      login_type: "3",
      sessionid: sessionId,
      token: "",
      lang: "zh_CN",
      f: "json",
      ajax: "1",
    },
    parseJson: true,
  });
  if (start.data?.base_resp?.ret !== 0 || !start.data?.uuid) {
    throw new Error(start.data?.base_resp?.err_msg || "WeChat startlogin did not return a uuid");
  }

  const cookieHeader = mergeCookieHeader("", start.setCookies);

  const qr = await mpRequest({
    endpoint: SCAN_QR_URL,
    query: {
      action: "getqrcode",
      random: Date.now(),
    },
    cookie: cookieHeader,
    parseJson: false,
  });
  const nextCookieHeader = mergeCookieHeader(cookieHeader, qr.setCookies);

  const bytes = Buffer.from(await qr.response.arrayBuffer());
  if (bytes.length < 1024) {
    const body = bytes.toString("utf8");
    throw new Error(`WeChat QR code response is not an image: ${body.slice(0, 200)}`);
  }

  await fs.mkdir(runDir, { recursive: true });
  await fs.writeFile(path.join(runDir, "login-qrcode.png"), bytes);
  await writeJsonDebug(runDir, "login-web-api.json", {
    stage: "qrcode",
    sessionId,
    uuid: start.data.uuid,
    cookieNames: Array.from(parseCookieHeader(nextCookieHeader).keys()),
  });
  return {
    cookieHeader: nextCookieHeader,
    sessionId,
  };
}

async function askWechatScanStatus(cookieHeader) {
  const { data, setCookies } = await mpRequest({
    endpoint: SCAN_QR_URL,
    query: {
      action: "ask",
      token: "",
      lang: "zh_CN",
      f: "json",
      ajax: "1",
      random: Date.now(),
    },
    cookie: cookieHeader,
    parseJson: true,
  });

  return {
    data,
    cookieHeader: mergeCookieHeader(cookieHeader, setCookies),
  };
}

async function finishWechatWebLogin(cookieHeader, sessionPath) {
  const { data, setCookies } = await mpRequest({
    endpoint: BIZ_LOGIN_URL,
    method: "POST",
    query: {
      action: "login",
      lang: "zh_CN",
    },
    body: {
      userlang: "zh_CN",
      redirect_url: "",
      cookie_forbidden: "0",
      cookie_cleaned: "0",
      plugin_used: "0",
      login_type: "3",
      token: "",
      lang: "zh_CN",
      f: "json",
      ajax: "1",
    },
    cookie: cookieHeader,
    parseJson: true,
  });

  const token = extractTokenFromLoginResponse(data);
  if (!token) {
    throw new Error(data?.base_resp?.err_msg || "WeChat login response did not include a token");
  }

  const nextCookieHeader = mergeCookieHeader(cookieHeader, setCookies);
  return saveWechatWebSession(sessionPath, {
    token,
    cookieHeader: nextCookieHeader,
    redirectUrl: data.redirect_url || "",
    cookieNames: Array.from(parseCookieHeader(nextCookieHeader).keys()),
  });
}

export async function initWechatWebLogin(options = {}) {
  const runDir = options.runDir;
  const sessionPath = options.sessionPath;
  const timeoutMs = Number(options.timeoutMs) || 10 * 60 * 1000;
  if (!runDir) throw new Error("runDir is required");
  if (!sessionPath) throw new Error("sessionPath is required");

  // Mirrors wechat-article-exporter's web login flow:
  // bizlogin?action=startlogin -> scanloginqrcode?action=getqrcode
  // -> scanloginqrcode?action=ask -> bizlogin?action=login.
  let { cookieHeader } = await createLoginQrCode(runDir);
  const startedAt = Date.now();
  let lastStatus = null;

  while (Date.now() - startedAt < timeoutMs) {
    const scan = await askWechatScanStatus(cookieHeader);
    cookieHeader = scan.cookieHeader;
    lastStatus = scan.data;
    await writeJsonDebug(runDir, "login-scan-status.json", lastStatus);

    const status = Number(scan.data?.status);
    if (status === 1) {
      return finishWechatWebLogin(cookieHeader, sessionPath);
    }

    if ([2, 3].includes(status)) {
      ({ cookieHeader } = await createLoginQrCode(runDir));
      await sleep(1500);
      continue;
    }

    if (status === 5) {
      throw new Error(scan.data?.base_resp?.err_msg || `WeChat QR login stopped with status ${status}`);
    }

    await sleep(1500);
  }

  throw new Error(`WeChat QR login timed out. Last scan status: ${JSON.stringify(lastStatus)}`);
}
