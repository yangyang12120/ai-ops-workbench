import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const DEFAULT_MODEL = "gpt-5.5";
const DEFAULT_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_REASONING_EFFORT = "high";
const DEFAULT_TEXT_API_TIMEOUT_MS = 240_000;

class ApiRequestError extends Error {
  constructor(message, options = {}) {
    super(message);
    this.name = "ApiRequestError";
    this.status = options.status ?? null;
    this.body = options.body ?? null;
    this.endpoint = options.endpoint ?? null;
  }
}

function cleanText(value) {
  return String(value ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/\u0000/g, "")
    .trim();
}

function getDefaultModel() {
  return cleanText(process.env.OPENAI_MODEL) || DEFAULT_MODEL;
}

function getDefaultBaseUrl() {
  return cleanText(process.env.OPENAI_BASE_URL) || DEFAULT_BASE_URL;
}

function getDefaultReasoningEffort() {
  return cleanText(process.env.OPENAI_REASONING_EFFORT || process.env.OPENAI_REASONING) || DEFAULT_REASONING_EFFORT;
}

function normalizeBaseUrl(value) {
  const raw = cleanText(value || getDefaultBaseUrl());
  if (!raw) {
    throw new Error("API Base URL is missing");
  }

  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error("API Base URL is invalid");
  }

  parsed.hash = "";
  parsed.search = "";
  parsed.pathname = parsed.pathname.replace(/\/+$/, "");

  if (!parsed.pathname || parsed.pathname === "/") {
    parsed.pathname = "/v1";
  }

  return parsed.toString().replace(/\/$/, "");
}

function normalizeReasoningEffort(value = "") {
  const normalized = cleanText(value).toLowerCase();
  if (["minimal", "low", "medium", "high"].includes(normalized)) return normalized;
  if (normalized === "none") return "";
  return "";
}

function withChatReasoning(payload = {}) {
  const effort = normalizeReasoningEffort(payload.reasoningEffort || getDefaultReasoningEffort());
  const { reasoningEffort, ...rest } = payload;
  if (!effort) return rest;
  return { ...rest, reasoning_effort: effort };
}

function withResponsesReasoning(payload = {}) {
  const effort = normalizeReasoningEffort(payload.reasoningEffort || getDefaultReasoningEffort());
  const { reasoningEffort, ...rest } = payload;
  if (!effort) return rest;
  return { ...rest, reasoning: { ...(rest.reasoning || {}), effort } };
}

function buildBrief(options) {
  const lines = [
    `Content type: ${options.contentType || "general"}`,
    `Theme: ${options.theme}`,
    `Target audience: ${options.audience || "Chinese finance and business readers"}`,
    `Tone: ${options.tone || "professional, direct, high information density"}`,
    `Length target: ${options.length || "900-1400 Chinese characters"}`,
    `Angle: ${options.angle || "state the conclusion first, then explain the logic"}`,
  ];

  if (options.sourceRequirement) {
    lines.push(`Source requirement: ${options.sourceRequirement}`);
  }

  if (options.factRequirement) {
    lines.push(`Fact requirement: ${options.factRequirement}`);
  }

  if (options.riskLevel) {
    lines.push(`Risk level: ${options.riskLevel}`);
  }

  if (options.needsFundamentalFramework) {
    lines.push(
      "Fundamental framework required: latest news, supply, demand, inventory, policy, macro, seasonality, price structure, market sentiment, risks, and follow-up indicators.",
    );
  }

  if (options.researchBrief) {
    lines.push(`Research brief:\n${options.researchBrief}`);
  }

  if (options.notes) {
    lines.push(`Additional requirements: ${options.notes}`);
  }

  return lines.join("\n");
}

function buildInstructions(options = {}) {
  const lines = [
    "You are a senior Chinese WeChat public account editor and topic strategist.",
    "Generate a package that can be used directly in a Chinese WeChat publishing workflow.",
    "Return JSON only. Do not wrap it in markdown code fences. Do not add explanations.",
    "The JSON object must contain exactly these keys: title, digest, markdown, coverPrompt, keywords.",
    "title: Chinese title, suitable for WeChat, under 26 Chinese characters, strong but not clickbait.",
    "digest: Chinese summary, 40 to 110 Chinese characters, high information density.",
    "markdown: Full Chinese markdown article with clear subheadings, suitable for direct publishing after conversion.",
    "coverPrompt: GPT image prompt for a vertical 9:16 Chinese financial media cover, no text inside image.",
    "keywords: array of 3 to 8 Chinese keywords.",
    "Write the article in Chinese.",
    "Article structure: conclusion first, then phenomenon, judgment, reasoning, reminder.",
    "Do not fabricate sources, dates, statistics, or quotes if the user did not provide them.",
    "No emoji. No marketing hype. No English title.",
  ];

  if (options.contentType === "commodity-analysis") {
    lines.push(
      "For commodity futures analysis, clearly separate facts, inference, and viewpoint.",
      "Do not provide buy/sell instructions, price targets, position advice, or deterministic investment conclusions.",
      "Must include sections equivalent to: 一句话结论, 今天发生了什么, 基本面怎么变了, 为什么价格会这样反应, 后续盯哪些指标, 风险提示, 公众号摘要.",
      "Must include a disclaimer: 仅为信息整理与研究框架，不构成投资建议。",
    );
  }

  if (options.factRequirement === "strict" || options.riskLevel === "high") {
    lines.push("When facts are uncertain or sources are incomplete, say so explicitly instead of inventing details.");
  }

  if (options.generateLayoutReady !== false) {
    lines.push("Markdown should be layout-ready for WeChat: short paragraphs, clear headings, no overly wide tables.");
  }

  return lines.join("\n");
}

function buildResponsesPayload(options) {
  return withResponsesReasoning({
    model: options.model || getDefaultModel(),
    instructions: buildInstructions(options),
    input: buildBrief(options),
    max_output_tokens: 4200,
    reasoningEffort: options.reasoningEffort,
  });
}

function buildChatCompletionsPayload(options) {
  return withChatReasoning({
    model: options.model || getDefaultModel(),
    messages: [
      { role: "system", content: buildInstructions(options) },
      { role: "user", content: buildBrief(options) },
    ],
    max_tokens: 4200,
    temperature: 0.3,
    reasoningEffort: options.reasoningEffort,
  });
}

function extractOutputText(payload) {
  if (typeof payload?.output_text === "string" && payload.output_text.trim()) {
    return payload.output_text.trim();
  }

  const parts = [];
  for (const item of payload?.output ?? []) {
    for (const content of item?.content ?? []) {
      if (content?.type === "output_text" && content?.text) {
        parts.push(content.text);
      }
    }
  }

  if (parts.length) {
    return parts.join("\n").trim();
  }

  const chatContent = payload?.choices?.[0]?.message?.content;
  if (typeof chatContent === "string") {
    return chatContent.trim();
  }

  if (Array.isArray(chatContent)) {
    return chatContent
      .map((item) => item?.text || item?.content || item?.output_text || "")
      .filter(Boolean)
      .join("\n")
      .trim();
  }

  return "";
}

function extractJsonBlock(rawText) {
  const text = cleanText(rawText);
  if (!text) {
    throw new Error("Text API returned empty output");
  }

  const fenced = text.match(/```(?:json)?\s*([\s\S]+?)```/i);
  if (fenced?.[1]) {
    return fenced[1].trim();
  }

  const firstBrace = text.indexOf("{");
  const lastBrace = text.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return text.slice(firstBrace, lastBrace + 1);
  }

  return text;
}

function normalizePackage(parsed) {
  const title = cleanText(parsed?.title);
  const digest = cleanText(parsed?.digest);
  const markdown = cleanText(parsed?.markdown);
  const coverPrompt = cleanText(parsed?.coverPrompt);

  if (!title) {
    throw new Error("Generated article is missing title");
  }

  if (!digest) {
    throw new Error("Generated article is missing digest");
  }

  if (!markdown) {
    throw new Error("Generated article is missing markdown");
  }

  if (!coverPrompt) {
    throw new Error("Generated article is missing coverPrompt");
  }

  return {
    title,
    digest,
    markdown,
    coverPrompt,
    keywords: Array.isArray(parsed?.keywords)
      ? parsed.keywords.map((item) => cleanText(item)).filter(Boolean).slice(0, 8)
      : [],
  };
}

function buildConnectionError(error) {
  const cause = error?.cause;
  const details = [error?.message, cause?.message, cause?.code].filter(Boolean).join(" | ");
  const message = details || "Text API request failed";
  const wrapped = new Error(`文字 API 连接失败：${message}`);
  wrapped.name = "TextApiConnectionError";
  wrapped.cause = error;
  return wrapped;
}

function getTextApiTimeoutMs() {
  const raw = Number(process.env.OPENAI_TEXT_TIMEOUT_MS || process.env.TEXT_API_TIMEOUT_MS || DEFAULT_TEXT_API_TIMEOUT_MS);
  return Number.isFinite(raw) && raw >= 30_000 ? raw : DEFAULT_TEXT_API_TIMEOUT_MS;
}

function replacementCharCount(value) {
  return (String(value ?? "").match(/\uFFFD/g) || []).length;
}

function decodeProcessBuffer(buffer) {
  if (!buffer) return "";
  if (typeof buffer === "string") return buffer;
  const utf8 = buffer.toString("utf8");
  if (!replacementCharCount(utf8)) return utf8;

  try {
    const gb18030 = new TextDecoder("gb18030").decode(buffer);
    return replacementCharCount(gb18030) < replacementCharCount(utf8) ? gb18030 : utf8;
  } catch {
    return utf8;
  }
}

function buildTextApiStatusMessage(status) {
  if (!status) return "";
  if (status === 401) {
    return "文字 API 鉴权失败（401），请检查服务端 OPENAI_API_KEY / OPENAI_BASE_URL 配置。";
  }
  if (status === 403) {
    return "文字 API 拒绝访问（403），请检查 API Key 权限、账户额度或模型访问权限。";
  }
  if (status === 404) {
    return "文字 API 地址或模型不存在（404），请检查 OPENAI_BASE_URL 和 OPENAI_MODEL 配置。";
  }
  if (status === 429) {
    return "文字 API 请求过于频繁或额度不足（429），请稍后重试或检查账户额度。";
  }
  return `Text API request failed with status ${status}`;
}

function isActionableTextApiStatus(status) {
  return [401, 403, 404, 429].includes(Number(status));
}

function buildTextApiErrorMessage(status, body, fallbackMessage = "") {
  const statusMessage = buildTextApiStatusMessage(status);
  if (isActionableTextApiStatus(status) && statusMessage) {
    return statusMessage;
  }

  const rawMessage =
    body?.error?.message ||
    body?.message ||
    body?.raw ||
    cleanText(fallbackMessage);

  if (!status && isTextApiConnectivityMessage(rawMessage)) {
    return `文字 API 连接失败：${rawMessage}。已尝试备用请求链路，请稍后重试或减少资料抓取/篇幅要求。`;
  }

  return (
    rawMessage ||
    statusMessage ||
    "Text API request failed"
  );
}

function isTextApiConnectivityMessage(value = "") {
  return /(connect|connection|socket|network|timeout|timed out|econnreset|etimedout|enotfound|eai_again|无法连接|连接失败|远程服务器|请求超时|操作超时)/i.test(
    String(value || ""),
  );
}

function shouldUsePowerShellFallback(error) {
  const code = error?.cause?.code || error?.code;
  return process.platform === "win32" && (
    error?.name === "AbortError" ||
    error?.name === "TimeoutError" ||
    [
      "UND_ERR_CONNECT_TIMEOUT",
      "UND_ERR_HEADERS_TIMEOUT",
      "UND_ERR_BODY_TIMEOUT",
      "UND_ERR_SOCKET",
      "ETIMEDOUT",
      "ECONNRESET",
      "ECONNREFUSED",
      "ENOTFOUND",
      "EAI_AGAIN",
    ].includes(code) ||
    isTextApiConnectivityMessage(error?.message)
  );
}

function tryParseJson(value) {
  try {
    return value ? JSON.parse(value) : {};
  } catch {
    return { raw: value };
  }
}

async function requestViaPowerShell(endpoint, apiKey, payload) {
  const script = `
$ErrorActionPreference = 'Stop'
$utf8NoBom = New-Object System.Text.UTF8Encoding -ArgumentList $false
[Console]::OutputEncoding = $utf8NoBom
$OutputEncoding = $utf8NoBom
$timeoutSec = [Math]::Max(30, [int]$env:TEXT_API_TIMEOUT_SEC)
$headers = @{
  Authorization = "Bearer $env:TEXT_API_KEY"
}

try {
  $requestBody = $utf8NoBom.GetBytes($env:TEXT_API_BODY)
  $response = Invoke-WebRequest -UseBasicParsing $env:TEXT_API_URL -Method Post -Headers $headers -ContentType 'application/json; charset=utf-8' -Body $requestBody -TimeoutSec $timeoutSec
  [pscustomobject]@{
    ok = $true
    status = [int]$response.StatusCode
    body = $response.Content
  } | ConvertTo-Json -Compress -Depth 8
} catch {
  $response = $_.Exception.Response
  $body = $null
  $status = $null

  if ($response -and $response.GetResponseStream()) {
    $encoding = $utf8NoBom
    if ($response.ContentType -match 'charset=([^;]+)') {
      try {
        $encoding = [System.Text.Encoding]::GetEncoding($matches[1].Trim('"'))
      } catch {
        $encoding = $utf8NoBom
      }
    }
    $reader = New-Object System.IO.StreamReader -ArgumentList $response.GetResponseStream(), $encoding
    $body = $reader.ReadToEnd()
    $status = [int]$response.StatusCode
  }

  [pscustomobject]@{
    ok = $false
    status = $status
    body = $body
    message = $_.Exception.Message
  } | ConvertTo-Json -Compress -Depth 8
}
`.trim();
  const timeoutMs = getTextApiTimeoutMs();
  const timeoutSec = Math.ceil(timeoutMs / 1000);

  const { stdout, stderr } = await execFileAsync(
    "powershell.exe",
    ["-NoProfile", "-Command", script],
    {
      env: {
        ...process.env,
        TEXT_API_URL: endpoint,
        TEXT_API_KEY: apiKey,
        TEXT_API_BODY: JSON.stringify(payload),
        TEXT_API_TIMEOUT_SEC: String(timeoutSec),
      },
      maxBuffer: 1024 * 1024 * 4,
      encoding: "buffer",
      timeout: timeoutMs + 15_000,
      windowsHide: true,
    },
  );

  const stdoutText = decodeProcessBuffer(stdout).trim();
  const stderrText = decodeProcessBuffer(stderr).trim();

  if (stderrText) {
    throw new Error(stderrText);
  }

  const parsed = JSON.parse(stdoutText);
  const body = tryParseJson(parsed?.body);
  if (!parsed?.ok) {
    const message = buildTextApiErrorMessage(parsed?.status, body, parsed?.message);
    throw new ApiRequestError(message, {
      status: parsed?.status ?? null,
      body,
      endpoint,
    });
  }

  return body;
}

async function requestJson(endpoint, apiKey, payload) {
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(getTextApiTimeoutMs()),
    });

    const text = await response.text();
    const result = tryParseJson(text);

    if (!response.ok) {
      const message = buildTextApiErrorMessage(response.status, result);

      throw new ApiRequestError(message, {
        status: response.status,
        body: result,
        endpoint,
      });
    }

    return result;
  } catch (error) {
    if (error instanceof ApiRequestError) {
      throw error;
    }

    if (shouldUsePowerShellFallback(error)) {
      try {
        return await requestViaPowerShell(endpoint, apiKey, payload);
      } catch (fallbackError) {
        if (fallbackError instanceof ApiRequestError) {
          throw fallbackError;
        }
        throw buildConnectionError(fallbackError);
      }
    }

    throw buildConnectionError(error);
  }
}

function extractStreamDelta(payload) {
  const choice = payload?.choices?.[0];
  const deltaContent = choice?.delta?.content;
  if (typeof deltaContent === "string") return deltaContent;

  const messageContent = choice?.message?.content;
  if (typeof messageContent === "string") return messageContent;

  if (Array.isArray(deltaContent)) {
    return deltaContent.map((item) => item?.text || item?.content || "").filter(Boolean).join("");
  }

  if (Array.isArray(messageContent)) {
    return messageContent.map((item) => item?.text || item?.content || item?.output_text || "").filter(Boolean).join("");
  }

  if (typeof payload?.delta === "string") return payload.delta;
  if (typeof payload?.output_text_delta === "string") return payload.output_text_delta;
  if (typeof payload?.text === "string") return payload.text;
  return "";
}

function extractStreamErrorMessage(payload) {
  return (
    payload?.error?.message ||
    payload?.response?.error?.message ||
    payload?.message ||
    payload?.choices?.[0]?.message?.refusal ||
    ""
  );
}

function parseSseDataBlock(block) {
  const data = block
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trim())
    .join("\n");

  if (!data || data === "[DONE]") {
    return null;
  }

  return tryParseJson(data);
}

async function requestChatCompletionsStream(endpoint, apiKey, payload) {
  const streamPayload = { ...payload, stream: true };

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify(streamPayload),
      signal: AbortSignal.timeout(getTextApiTimeoutMs()),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      const body = tryParseJson(text);
      const message = buildTextApiErrorMessage(response.status, body, text);
      throw new ApiRequestError(message, {
        status: response.status,
        body,
        endpoint,
      });
    }

    if (!response.body) {
      throw new Error("Text API stream response did not include a body");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let output = "";
    let streamError = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() || "";

      for (const block of blocks) {
        const parsed = parseSseDataBlock(block);
        if (!parsed) continue;

        streamError ||= extractStreamErrorMessage(parsed);
        output += extractStreamDelta(parsed);
      }
    }

    buffer += decoder.decode();
    if (buffer.trim()) {
      const parsed = parseSseDataBlock(buffer);
      if (parsed) {
        streamError ||= extractStreamErrorMessage(parsed);
        output += extractStreamDelta(parsed);
      }
    }

    const content = cleanText(output);
    if (!content) {
      throw new Error(streamError || "Text API stream returned empty output");
    }

    return {
      choices: [
        {
          message: {
            role: "assistant",
            content,
          },
        },
      ],
    };
  } catch (error) {
    if (error instanceof ApiRequestError) {
      throw error;
    }

    throw buildConnectionError(error);
  }
}

function shouldFallbackToChatCompletions(error) {
  if (
    error?.name === "TextApiConnectionError" ||
    (error instanceof ApiRequestError && !error.status)
  ) {
    return true;
  }

  if (!(error instanceof ApiRequestError)) {
    return false;
  }

  if ([404, 405].includes(error.status)) {
    return true;
  }

  if (error.status !== 400 && error.status !== 422) {
    return false;
  }

  const haystack = JSON.stringify(error.body || {}).toLowerCase() + String(error.message || "").toLowerCase();
  return /(responses|unsupported|not support|unknown|not found|invalid url|no route|unrecognized)/.test(haystack);
}

async function requestArticlePayload(options) {
  const baseUrl = normalizeBaseUrl(options.baseUrl);
  const responsesPayload = buildResponsesPayload(options);

  try {
    const result = await requestJson(`${baseUrl}/responses`, options.apiKey, responsesPayload);
    return {
      result,
      model: responsesPayload.model,
      transport: "responses",
      baseUrl,
    };
  } catch (error) {
    if (!shouldFallbackToChatCompletions(error)) {
      throw error;
    }

    const chatPayload = buildChatCompletionsPayload(options);
    const result = await requestChatCompletionsStream(`${baseUrl}/chat/completions`, options.apiKey, chatPayload);
    return {
      result,
      model: chatPayload.model,
      transport: "chat.completions.stream",
      baseUrl,
    };
  }
}

export async function composeArticlePackage(options) {
  const apiKey = cleanText(options.apiKey || process.env.OPENAI_API_KEY);
  if (!apiKey) {
    throw new Error("API key is missing");
  }

  const theme = cleanText(options.theme);
  if (!theme) {
    throw new Error("theme is required");
  }

  const { result, model, transport, baseUrl } = await requestArticlePayload({
    contentType: cleanText(options.contentType),
    theme,
    audience: cleanText(options.audience),
    tone: cleanText(options.tone),
    length: cleanText(options.length),
    angle: cleanText(options.angle),
    notes: cleanText(options.notes),
    sourceRequirement: cleanText(options.sourceRequirement),
    factRequirement: cleanText(options.factRequirement),
    riskLevel: cleanText(options.riskLevel),
    needsFundamentalFramework: Boolean(options.needsFundamentalFramework),
    generateLayoutReady: options.generateLayoutReady !== false,
    researchBrief: cleanText(options.researchBrief),
    model: cleanText(options.model),
    reasoningEffort: cleanText(options.reasoningEffort),
    apiKey,
    baseUrl: cleanText(options.baseUrl),
  });

  const rawText = extractOutputText(result);
  const parsed = JSON.parse(extractJsonBlock(rawText));
  const article = normalizePackage(parsed);

  return {
    ...article,
    model,
    sourceTheme: theme,
    contentType: cleanText(options.contentType),
    transport,
    baseUrl,
  };
}
