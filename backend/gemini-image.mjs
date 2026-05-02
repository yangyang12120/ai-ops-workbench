import fs from "node:fs/promises";
import path from "node:path";

const DEFAULT_MODEL = "gemini-2.5-flash-image";
const GEMINI_BASE_URL = process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta";

function getImageMimeExtension(mimeType) {
  switch (mimeType) {
    case "image/jpeg":
      return ".jpg";
    case "image/webp":
      return ".webp";
    case "image/png":
    default:
      return ".png";
  }
}

function buildRequestBody({ prompt, aspectRatio, imageSize, model }) {
  const generationConfig = {
    responseModalities: ["Image"],
  };

  generationConfig.imageConfig = {};
  if (aspectRatio) {
    generationConfig.imageConfig.aspectRatio = aspectRatio;
  }
  if (imageSize) {
    generationConfig.imageConfig.imageSize = imageSize;
  }

  return {
    contents: [
      {
        parts: [{ text: prompt }],
      },
    ],
    generationConfig,
  };
}

function extractImagePart(payload) {
  const candidates = payload?.candidates ?? [];
  for (const candidate of candidates) {
    const parts = candidate?.content?.parts ?? [];
    for (const part of parts) {
      if (part?.inlineData?.data) {
        return {
          mimeType: part.inlineData.mimeType ?? "image/png",
          data: part.inlineData.data,
          text: part.text ?? null,
        };
      }
    }
  }

  return null;
}

export async function generateGeminiImage(options) {
  const apiKey = options.apiKey ?? process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing");
  }

  const model = options.model?.trim() || DEFAULT_MODEL;
  const prompt = options.prompt?.trim();
  if (!prompt) {
    throw new Error("prompt is required");
  }

  const endpoint = `${GEMINI_BASE_URL}/models/${model}:generateContent`;
  const response = await fetch(`${endpoint}?key=${encodeURIComponent(apiKey)}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(
      buildRequestBody({
        prompt,
        aspectRatio: options.aspectRatio,
        imageSize: options.imageSize,
        model,
      }),
    ),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      payload?.error?.message ||
      `Gemini image generation failed with status ${response.status}`;
    throw new Error(message);
  }

  const imagePart = extractImagePart(payload);
  if (!imagePart) {
    throw new Error("Gemini did not return image data");
  }

  const ext = getImageMimeExtension(imagePart.mimeType);
  const outputDir = path.resolve(options.outputDir);
  await fs.mkdir(outputDir, { recursive: true });
  const filename = `${Date.now()}-${model.replace(/[^\w.-]+/g, "-")}${ext}`;
  const filePath = path.join(outputDir, filename);
  await fs.writeFile(filePath, Buffer.from(imagePart.data, "base64"));

  return {
    filePath,
    filename,
    mimeType: imagePart.mimeType,
    model,
    prompt,
    text: imagePart.text ?? null,
  };
}
