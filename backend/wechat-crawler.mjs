import { ensureLoggedIn } from "./wechat-publisher.mjs";
import { mpRequest } from "./wechat-web-session.mjs";

const MP_HOME_URL = "https://mp.weixin.qq.com/";
const SEARCH_BIZ_URL = "https://mp.weixin.qq.com/cgi-bin/searchbiz";
const APPMSG_PUBLISH_URL = "https://mp.weixin.qq.com/cgi-bin/appmsgpublish";
const LIST_APPMSG_URL = "https://mp.weixin.qq.com/cgi-bin/appmsg";

function clampNumber(value, min, max, fallback) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return fallback;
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
  if (!raw) return "";
  if (raw.startsWith("//")) return `https:${raw}`;
  if (raw.startsWith("/")) return `https://mp.weixin.qq.com${raw}`;
  return raw;
}

function normalizeTimestamp(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) return 0;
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

function safeParseJson(value) {
  if (value == null || value === "") return null;
  if (typeof value === "object") return value;
  if (typeof value !== "string") return null;

  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function extractArticleBody(html) {
  const bodyMatch = String(html ?? "").match(/<div[^>]+id="js_content"[^>]*>([\s\S]*?)<\/div>/i);
  return bodyMatch ? stripHtml(bodyMatch[1]) : "";
}

async function fetchWechatJson(page, url) {
  const response = await page.evaluate(async (requestUrl) => {
    const res = await fetch(requestUrl, {
      credentials: "include",
      headers: {
        "Accept": "application/json, text/javascript, */*; q=0.01",
        "X-Requested-With": "XMLHttpRequest",
      },
    });
    return { ok: res.ok, status: res.status, text: await res.text() };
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
    throw new Error(parsed.base_resp.err_msg || parsed.base_resp.errmsg || "WeChat request was rejected");
  }

  return parsed;
}

async function fetchWechatJsonWithWebSession(session, url) {
  if (!session?.cookieHeader) {
    throw new Error("WeChat web session is missing cookies");
  }

  const { data } = await mpRequest({
    endpoint: url,
    cookie: session.cookieHeader,
    parseJson: true,
  });

  if (data?.base_resp?.ret && data.base_resp.ret !== 0) {
    throw new Error(data.base_resp.err_msg || data.base_resp.errmsg || "WeChat request was rejected");
  }

  return data;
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
  const publishTime = normalizeTimestamp(
    item.update_time ??
    item.create_time ??
    item.datetime ??
    item.sent_time ??
    item.publish_time,
  );
  const article = {
    id: String(item.appmsgid ?? item.app_msg_id ?? item.msgid ?? item.id ?? "").trim(),
    itemIndex: Number(item.itemidx ?? item.item_idx ?? item.idx ?? 0) || 0,
    title: decodeHtmlEntities(item.title ?? ""),
    digest: decodeHtmlEntities(item.digest ?? item.summary ?? ""),
    cover: normalizeArticleUrl(item.cover ?? item.cover_url ?? item.cover_img ?? item.image_url ?? ""),
    url: normalizeArticleUrl(item.link ?? item.url ?? item.content_url ?? item.content_url_html ?? ""),
    publishTime,
    publishTimeIso: publishTime ? new Date(publishTime).toISOString() : "",
    author: decodeHtmlEntities(item.author ?? ""),
    sourceUrl: normalizeArticleUrl(item.source_url ?? ""),
  };

  if (includeContent) {
    article.contentText = "";
    article.contentLength = 0;
  }

  return article;
}

function normalizePublishedArticleCandidates(data, includeContent) {
  const publishPage = safeParseJson(data?.publish_page) ?? data?.publish_page ?? data;
  const listCandidates = [
    publishPage?.publish_list,
    publishPage?.list,
    data?.publish_list,
    data?.app_msg_list,
    data?.list,
  ];
  const publishList = listCandidates.find((candidate) => Array.isArray(candidate)) ?? [];
  const articles = [];

  for (const item of publishList) {
    const publishInfo = safeParseJson(item?.publish_info) ?? item?.publish_info ?? {};
    const sentInfo = publishInfo?.sent_info ?? item?.sent_info ?? {};
    const appmsgListCandidates = [
      publishInfo?.appmsg_info,
      publishInfo?.app_msg_list,
      publishInfo?.appmsg_list,
      item?.appmsg_info,
      item?.app_msg_list,
    ];
    const appmsgList = appmsgListCandidates.find((candidate) => Array.isArray(candidate));
    const sourceItems = appmsgList?.length ? appmsgList : [item];

    for (const sourceItem of sourceItems) {
      const merged = {
        ...(typeof publishInfo === "object" ? publishInfo : {}),
        ...(typeof item === "object" ? item : {}),
        ...(typeof sourceItem === "object" ? sourceItem : {}),
        sent_time: sentInfo?.time ?? sentInfo?.sent_time,
      };
      const article = normalizeArticle(merged, includeContent);
      if (article.title && article.url) {
        articles.push(article);
      }
    }
  }

  return articles;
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

  return list.map(normalizeAccount).filter((item) => item.fakeid && (item.nickname || item.alias));
}

async function searchOfficialAccountsWithWebSession(session, keyword, accountLimit) {
  const url = new URL(SEARCH_BIZ_URL);
  url.searchParams.set("action", "search_biz");
  url.searchParams.set("token", session.token);
  url.searchParams.set("lang", "zh_CN");
  url.searchParams.set("f", "json");
  url.searchParams.set("ajax", "1");
  url.searchParams.set("query", keyword);
  url.searchParams.set("begin", "0");
  url.searchParams.set("count", String(accountLimit));
  url.searchParams.set("random", String(Math.random()));

  const data = await fetchWechatJsonWithWebSession(session, url.toString());
  const list = Array.isArray(data?.list)
    ? data.list
    : Array.isArray(data?.biz_list)
      ? data.biz_list
      : [];

  return list.map(normalizeAccount).filter((item) => item.fakeid && (item.nickname || item.alias));
}

async function listOfficialAccountArticles(page, token, fakeid, articleLimit, includeContent) {
  const modernArticles = await listOfficialAccountArticlesByPublishApi(page, token, fakeid, articleLimit, includeContent)
    .catch(() => null);
  if (modernArticles?.length) {
    return modernArticles;
  }

  return listOfficialAccountArticlesByLegacyApi(page, token, fakeid, articleLimit, includeContent);
}

async function listOfficialAccountArticlesWithWebSession(session, fakeid, articleLimit, includeContent) {
  const modernArticles = await listOfficialAccountArticlesByPublishApiWithWebSession(session, fakeid, articleLimit, includeContent)
    .catch(() => null);
  if (modernArticles?.length) {
    return modernArticles;
  }

  return listOfficialAccountArticlesByLegacyApiWithWebSession(session, fakeid, articleLimit, includeContent);
}

async function listOfficialAccountArticlesByPublishApi(page, token, fakeid, articleLimit, includeContent) {
  const url = new URL(APPMSG_PUBLISH_URL);
  url.searchParams.set("sub", "list");
  url.searchParams.set("search_field", "null");
  url.searchParams.set("begin", "0");
  url.searchParams.set("count", String(articleLimit));
  url.searchParams.set("query", "");
  url.searchParams.set("fakeid", fakeid);
  url.searchParams.set("type", "101_1");
  url.searchParams.set("free_publish_type", "1");
  url.searchParams.set("sub_action", "list_ex");
  url.searchParams.set("token", token);
  url.searchParams.set("lang", "zh_CN");
  url.searchParams.set("f", "json");
  url.searchParams.set("ajax", "1");

  const data = await fetchWechatJson(page, url.toString());
  const articles = normalizePublishedArticleCandidates(data, includeContent).slice(0, articleLimit);
  if (!includeContent || !articles.length) return articles;

  return hydrateArticleBodies(articles);
}

async function listOfficialAccountArticlesByPublishApiWithWebSession(session, fakeid, articleLimit, includeContent) {
  const url = new URL(APPMSG_PUBLISH_URL);
  url.searchParams.set("sub", "list");
  url.searchParams.set("search_field", "null");
  url.searchParams.set("begin", "0");
  url.searchParams.set("count", String(articleLimit));
  url.searchParams.set("query", "");
  url.searchParams.set("fakeid", fakeid);
  url.searchParams.set("type", "101_1");
  url.searchParams.set("free_publish_type", "1");
  url.searchParams.set("sub_action", "list_ex");
  url.searchParams.set("token", session.token);
  url.searchParams.set("lang", "zh_CN");
  url.searchParams.set("f", "json");
  url.searchParams.set("ajax", "1");

  const data = await fetchWechatJsonWithWebSession(session, url.toString());
  const articles = normalizePublishedArticleCandidates(data, includeContent).slice(0, articleLimit);
  if (!includeContent || !articles.length) return articles;

  return hydrateArticleBodies(articles);
}

async function listOfficialAccountArticlesByLegacyApi(page, token, fakeid, articleLimit, includeContent) {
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
  if (!includeContent || !articles.length) return articles;

  return hydrateArticleBodies(articles);
}

async function listOfficialAccountArticlesByLegacyApiWithWebSession(session, fakeid, articleLimit, includeContent) {
  const url = new URL(LIST_APPMSG_URL);
  url.searchParams.set("action", "list_ex");
  url.searchParams.set("token", session.token);
  url.searchParams.set("lang", "zh_CN");
  url.searchParams.set("f", "json");
  url.searchParams.set("ajax", "1");
  url.searchParams.set("begin", "0");
  url.searchParams.set("count", String(articleLimit));
  url.searchParams.set("query", "");
  url.searchParams.set("type", "9");
  url.searchParams.set("fakeid", fakeid);
  url.searchParams.set("random", String(Math.random()));

  const data = await fetchWechatJsonWithWebSession(session, url.toString());
  const list = Array.isArray(data?.app_msg_list)
    ? data.app_msg_list
    : Array.isArray(data?.list)
      ? data.list
      : [];

  const articles = list.map((item) => normalizeArticle(item, includeContent)).filter((item) => item.title && item.url);
  if (!includeContent || !articles.length) return articles;

  return hydrateArticleBodies(articles);
}

async function hydrateArticleBodies(articles) {
  const limit = Math.min(articles.length, 5);
  for (let index = 0; index < limit; index += 1) {
    const article = articles[index];
    try {
      const res = await fetch(article.url, { headers: { "User-Agent": "Mozilla/5.0" } });
      if (!res.ok) continue;
      const contentText = extractArticleBody(await res.text());
      article.contentText = contentText;
      article.contentLength = contentText.length;
    } catch {
      // Keep metadata even if one article body cannot be extracted.
    }
  }

  return articles;
}

export async function crawlWechatOfficialAccount(page, runDir, options = {}) {
  const webSession = options.webSession;
  if (webSession?.token && webSession?.cookieHeader) {
    const keyword = String(options.keyword ?? "").trim();
    if (!keyword) throw new Error("Keyword is required");

    const accountLimit = clampNumber(options.accountLimit, 1, 20, 6);
    const articleLimit = clampNumber(options.articleLimit, 1, 20, 10);
    const includeContent = Boolean(options.includeContent);
    const selectedFakeid = String(options.selectedFakeid ?? "").trim();

    const accounts = await searchOfficialAccountsWithWebSession(webSession, keyword, accountLimit);
    const selectedAccount = accounts.find((item) => item.fakeid === selectedFakeid) ?? accounts[0] ?? null;
    const articles = selectedAccount
      ? await listOfficialAccountArticlesWithWebSession(webSession, selectedAccount.fakeid, articleLimit, includeContent)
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

  await page.goto(MP_HOME_URL, { waitUntil: "domcontentloaded" }).catch(() => {});
  const token = await ensureLoggedIn(page, runDir);
  const keyword = String(options.keyword ?? "").trim();
  if (!keyword) throw new Error("Keyword is required");

  const accountLimit = clampNumber(options.accountLimit, 1, 20, 6);
  const articleLimit = clampNumber(options.articleLimit, 1, 20, 10);
  const includeContent = Boolean(options.includeContent);
  const selectedFakeid = String(options.selectedFakeid ?? "").trim();

  const accounts = await searchOfficialAccounts(page, token, keyword, accountLimit);
  const selectedAccount = accounts.find((item) => item.fakeid === selectedFakeid) ?? accounts[0] ?? null;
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
