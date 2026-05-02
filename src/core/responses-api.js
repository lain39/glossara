import { API_FORMATS } from "./settings-schema.js";
import { getOcrApiConfig, getTranslationApiConfig } from "./settings.js";

const API_FORMAT_PATHS = Object.freeze({
  [API_FORMATS.RESPONSES]: "v1/responses",
  [API_FORMATS.CHAT_COMPLETIONS]: "v1/chat/completions"
});

export async function streamModelRequest({ apiConfig, instructions, textInput, imageUrl, signal, onDelta }) {
  validateApiConfig(apiConfig);
  const response = await fetch(buildApiEndpoint(apiConfig), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiConfig.apiKey}`
    },
    body: JSON.stringify(buildRequestBody({ apiConfig, instructions, textInput, imageUrl })),
    signal
  });

  if (!response.ok) {
    throw new Error(await readErrorText(response));
  }
  if (!response.body) {
    throw new Error("Streaming response body is unavailable");
  }

  let output = "";
  for await (const event of readServerSentEvents(response.body)) {
    if (event === "[DONE]") {
      break;
    }
    const delta = extractTextDelta(event);
    if (delta) {
      output += delta;
      onDelta?.(delta, output);
    }
  }
  return output;
}

export function buildApiEndpoint(apiConfig) {
  const apiUrl = String(apiConfig?.apiUrl || "").trim().replace(/\/+$/, "");
  if (!apiUrl) {
    return "";
  }

  const targetPath = API_FORMAT_PATHS[apiConfig.format] || API_FORMAT_PATHS[API_FORMATS.RESPONSES];
  const baseUrl = stripKnownApiPath(apiUrl);
  if (/\/v1$/i.test(baseUrl)) {
    return `${baseUrl}/${targetPath.replace(/^v1\//, "")}`;
  }
  return `${baseUrl}/${targetPath}`;
}

export function buildTranslationInstructions(settings) {
  return `${settings.translationInstructions}\nTarget language: ${settings.targetLanguage}.\nReturn only the translation.`;
}

export async function translateText({ settings, sourceText, signal, onDelta }) {
  const text = String(sourceText || "").trim();
  if (!text) {
    throw new Error("Source text is empty");
  }
  return streamModelRequest({
    apiConfig: getTranslationApiConfig(settings),
    instructions: buildTranslationInstructions(settings),
    textInput: text,
    signal,
    onDelta
  });
}

export async function ocrImage({ settings, imageUrl, signal, onDelta }) {
  if (!imageUrl) {
    throw new Error("OCR image is empty");
  }
  return streamModelRequest({
    apiConfig: getOcrApiConfig(settings),
    instructions: settings.ocrInstructions,
    textInput: "Return only the source text visible in the unmasked image area.",
    imageUrl,
    signal,
    onDelta
  });
}

export async function testConnection(settings) {
  await testApiConnection(getTranslationApiConfig(settings));
  if (settings.ocrUsesTranslationApi === false) {
    await testApiConnection(getOcrApiConfig(settings));
  }
}

async function testApiConnection(apiConfig) {
  await streamModelRequest({
    apiConfig,
    instructions: "Reply with exactly: ok",
    textInput: "Connection test. Reply with exactly: ok",
    onDelta: () => {}
  });
}

export async function* readServerSentEvents(body) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        break;
      }
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split(/\r?\n\r?\n/);
      buffer = parts.pop() || "";
      for (const part of parts) {
        const data = parseSseData(part);
        if (data !== null) {
          yield data;
        }
      }
    }

    buffer += decoder.decode();
    const data = parseSseData(buffer);
    if (data !== null) {
      yield data;
    }
  } finally {
    reader.releaseLock();
  }
}

export function extractTextDelta(eventData) {
  let event;
  try {
    event = JSON.parse(eventData);
  } catch {
    return "";
  }

  const outputTextDelta = event.type === "response.output_text.delta" && typeof event.delta === "string";
  if (outputTextDelta) {
    return event.delta;
  }
  const chatDelta = event.choices?.[0]?.delta?.content;
  if (typeof chatDelta === "string") {
    return chatDelta;
  }
  return "";
}

function parseSseData(block) {
  const dataLines = String(block || "")
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart());
  if (dataLines.length === 0) {
    return null;
  }
  return dataLines.join("\n");
}

function buildRequestBody({ apiConfig, instructions, textInput, imageUrl }) {
  if (apiConfig.format === API_FORMATS.CHAT_COMPLETIONS) {
    return buildChatCompletionsBody({ apiConfig, instructions, textInput, imageUrl });
  }
  return buildResponsesBody({ apiConfig, instructions, textInput, imageUrl });
}

function buildResponsesBody({ apiConfig, instructions, textInput, imageUrl }) {
  return {
    model: apiConfig.model,
    instructions,
    input: imageUrl
      ? [
          {
            role: "user",
            content: [
              {
                type: "input_text",
                text: textInput
              },
              {
                type: "input_image",
                image_url: imageUrl
              }
            ]
          }
        ]
      : textInput,
    stream: true
  };
}

function buildChatCompletionsBody({ apiConfig, instructions, textInput, imageUrl }) {
  return {
    model: apiConfig.model,
    messages: [
      {
        role: "system",
        content: instructions
      },
      {
        role: "user",
        content: imageUrl
          ? [
              {
                type: "text",
                text: textInput
              },
              {
                type: "image_url",
                image_url: {
                  url: imageUrl
                }
              }
            ]
          : textInput
      }
    ],
    stream: true
  };
}

function stripKnownApiPath(apiUrl) {
  for (const suffix of ["/v1/responses", "/v1/chat/completions"]) {
    if (apiUrl.toLowerCase().endsWith(suffix)) {
      return apiUrl.slice(0, -suffix.length);
    }
  }
  return apiUrl;
}

function validateApiConfig(apiConfig) {
  if (!apiConfig?.apiUrl) {
    throw new Error("Missing API URL");
  }
  if (!apiConfig.apiKey) {
    throw new Error("Missing API key");
  }
  if (!apiConfig.model) {
    throw new Error("Missing model");
  }
}

async function readErrorText(response) {
  const text = await response.text().catch(() => "");
  if (!text) {
    return `${response.status} ${response.statusText}`.trim();
  }
  try {
    const payload = JSON.parse(text);
    return payload.error?.message || text;
  } catch {
    return text;
  }
}
