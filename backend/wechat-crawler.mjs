import { ensureLoggedIn } from "./wechat-publisher.mjs";

const MP_HOME_URL = "https://mp.weixin.qq.com/";
const SEARCH_BIZ_URL = "https://mp.weixin.qq.com/cgi-bin/searchbiz";
const LIST_APPMSG_URL = "https://mp.weixin.qq.com/cgi-bin/appmsg";

function clampNumber(value, min, max, fallback) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.trunc(numeric)));
}

function decodeHtmlEntities(value) {
  return String(value ?? "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .trim();
}

function normalizeArticleUrl(value) {
  const raw = decodeHtmlEntities(value);
  if (!raw) {
    return "";
  }

  if (raw.startsWith("//")) {
    return `https:${raw}`;
  }

  if (raw.startsWith("/")) {
    return `https://mp.weixin.qq.com${raw}`;
  }

  return raw;
}

function normalizeTimestamp(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return 0;
  }
  return numeric < 1e12 ? numeric * 1000 : numeric;
}

function stripHtml(html) {
  return decodeHtmlEntities(
    String(html ?? "")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .replace(/[ \t]{2,}/g, " ")
      .trim(),
  );
}

function extractArticleBody(html) {
  const bodyMatch = String(html ?? "").match(/<div[^>]+id="js_content"[^>]*>([\s\S]*?)<\/div>/i);
  if (!bodyMatch) {
    return "";
  }
  return stripHtml(bodyMatch[1]);
}

async function fetchWechatJson(page, url) {
  const response = await page.evaluate(async (requestUrl) => {
    const res = await fetch(requestUrl, {
      credentials: "include",
      headers: {
        "X-Requested-With": "XMLHttpRequest",
      },
    });
    const text = await res.text();
    return {
      ok: res.ok,
      status: res.status,
      text,
    };
  }, url);

  if (!response?.ok) {
    throw new Error(`WeChat request failed with HTTP ${response?.status ?? "unknown"}`);
  }

  let parsed = null;
  try {
    parsed = JSON.parse(response.text);
  } catch {
    throw new Error("WeChat returned a non-JSON response. Please confirm the public account session is still logged in.");
  }

  if (parsed?.base_resp?.ret && parsed.base_resp.ret !== 0) {
    throw new Error(parsed.base_resp.err_msg || "WeChat request was rejected");
  }

  return parsed;
}

function normalizeAccount(item = {}) {
  return {
    fakeid: String(item.fakeid ?? item.fake_id ?? "").trim(),
    nickname: decodeHtmlEntities(item.nickname ?? item.nick_name ?? item.name ?? ""),
    alias: decodeHtmlEntities(item.alias ?? ""),
    signature: decodeHtmlEntities(item.signature ?? item.desc ?? item.introduction ?? ""),
    avatar: normalizeArticleUrl(item.round_head_img ?? item.head_img ?? item.avatar ?? ""),
  };
}

function normalizeArticle(item = {}, includeContent = false) {
  const publishTime = normalizeTimestamp(item.update_time ?? item.create_time ?? item.datetime);
  const article = {
    title: decodeHtmlEntities(item.title ?? ""),
    digest: decodeHtmlEntities(item.digest ?? item.summary ?? ""),
    cover: normalizeArticleUrl(item.cover ?? item.cover_url ?? item.cover_img ?? ""),
    url: normalizeArticleUrl(item.link ?? item.url ?? item.content_url ?? ""),
    publishTime,
    publishTimeIso: publishTime ? new Date(publishTime).toISOString() : "",
    author: decodeHtmlEntities(item.author ?? ""),
  };

  if (includeContent) {
    article.contentText = "";
    article.contentLength = 0;
  }

  return article;
}

async function searchOfficialAccounts(page, token, keyword, accountLimit) {
  const url = new URL(SEARCH_BIZ_URL);
  url.searchParams.set("action", "search_biz");
  url.searchParams.set("token", token);
  url.searchParams.set("lang", "zh_CN");
  url.searchParams.set("f", "json");
  url.searchParams.set("ajax", "1");
  url.searchParams.set("query", keyword);
  url.searchParams.set("begin", "0");
  url.searchParams.set("count", String(accountLimit));
  url.searchParams.set("random", String(Math.random()));

  const data = await fetchWechatJson(page, url.toString());
  const list = Array.isArray(data?.list)
    ? data.list
    : Array.isArray(data?.biz_list)
      ? data.biz_list
      : [];

  return list
    .map(normalizeAccount)
    .filter((item) => item.fakeid && (item.nickname || item.alias));
}

async function listOfficialAccountArticles(page, token, fakeid, articleLimit, includeContent) {
  const url = new URL(LIST_APPMSG_URL);
  url.searchParams.set("action", "list_ex");
  url.searchParams.set("token", token);
  url.searchParams.set("lang", "zh_CN");
  url.searchParams.set("f", "json");
  url.searchParams.set("ajax", "1");
  url.searchParams.set("begin", "0");
  url.searchParams.set("count", String(articleLimit));
  url.searchParams.set("query", "");
  url.searchParams.set("type", "9");
  url.searchParams.set("fakeid", fakeid);
  url.searchParams.set("random", String(Math.random()));

  const data = await fetchWechatJson(page, url.toString());
  const list = Array.isArray(data?.app_msg_list)
    ? data.app_msg_list
    : Array.isArray(data?.list)
      ? data.list
      : [];

  const articles = list.map((item) => normalizeArticle(item, includeContent)).filter((item) => item.title && item.url);

  if (!includeContent || !articles.length) {
    return articles;
  }

  const limit = Math.min(articles.length, 5);
  for (let index = 0; index < limit; index += 1) {
    const article = articles[index];
    try {
      const res = await fetch(article.url, {
        headers: {
          "User-Agent": "Mozilla/5.0",
        },
      });
      if (!res.ok) {
        continue;
      }
      const html = await res.text();
      const contentText = extractArticleBody(html);
      article.contentText = contentText;
      article.contentLength = contentText.length;
    } catch {
      // Ignore single-article extraction failures and keep the metadata result.
    }
  }

  return articles;
}

export async function crawlWechatOfficialAccount(page, runDir, options = {}) {
  await page.goto(MP_HOME_URL, { waitUntil: "domcontentloaded" }).catch(() => {});

  const token = await ensureLoggedIn(page, runDir);
  const keyword = String(options.keyword ?? "").trim();
  if (!keyword) {
    throw new Error("Keyword is required");
  }

  const accountLimit = clampNumber(options.accountLimit, 1, 20, 6);
  const articleLimit = clampNumber(options.articleLimit, 1, 20, 10);
  const includeContent = Boolean(options.includeContent);
  const selectedFakeid = String(options.selectedFakeid ?? "").trim();

  const accounts = await searchOfficialAccounts(page, token, keyword, accountLimit);
  const selectedAccount =
    accounts.find((item) => item.fakeid === selectedFakeid) ??
    accounts[0] ??
    null;

  const articles = selectedAccount
    ? await listOfficialAccountArticles(page, token, selectedAccount.fakeid, articleLimit, includeContent)
    : [];

  return {
    keyword,
    accountLimit,
    articleLimit,
    includeContent,
    accounts,
    selectedFakeid: selectedAccount?.fakeid ?? "",
    selectedAccount,
    articles,
  };
}
