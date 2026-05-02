import assert from "node:assert/strict";
import {
  buildApiEndpoint,
  buildTranslationInstructions,
  extractTextDelta,
  ocrImage,
  readServerSentEvents,
  streamModelRequest,
  testConnection
} from "../../src/core/responses-api.js";
import { API_FORMATS, DEFAULT_SETTINGS } from "../../src/core/settings-schema.js";

assert.equal(extractTextDelta(JSON.stringify({ type: "response.output_text.delta", delta: "hello" })), "hello");
assert.equal(extractTextDelta(JSON.stringify({ type: "response.output_text.done", text: "hello" })), "");
assert.equal(extractTextDelta(JSON.stringify({ choices: [{ delta: { content: "chat" } }] })), "chat");
assert.equal(extractTextDelta("{bad json"), "");
assert.match(
  buildTranslationInstructions({ ...DEFAULT_SETTINGS, targetLanguage: "Japanese" }),
  /Target language: Japanese/
);
assert.equal(
  buildApiEndpoint({ format: API_FORMATS.RESPONSES, apiUrl: "https://api.example.test" }),
  "https://api.example.test/v1/responses"
);
assert.equal(
  buildApiEndpoint({ format: API_FORMATS.RESPONSES, apiUrl: "https://api.example.test/v1" }),
  "https://api.example.test/v1/responses"
);
assert.equal(
  buildApiEndpoint({ format: API_FORMATS.CHAT_COMPLETIONS, apiUrl: "https://api.example.test/v1/responses" }),
  "https://api.example.test/v1/chat/completions"
);

const encoder = new TextEncoder();
const stream = new ReadableStream({
  start(controller) {
    controller.enqueue(encoder.encode("event: response.output_text.delta\ndata: {\"delta\":\"a\"}\n\n"));
    controller.enqueue(encoder.encode("data: {\"delta\":\"b\"}\n\n"));
    controller.close();
  }
});
const events = [];
for await (const event of readServerSentEvents(stream)) {
  events.push(event);
}
assert.deepEqual(events, ['{"delta":"a"}', '{"delta":"b"}']);

let requestBody = null;
let requestUrl = null;
const originalFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  requestUrl = url;
  requestBody = JSON.parse(init.body);
  return new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode("data: {\"delta\":\"ok\"}\n\n"));
        controller.close();
      }
    }),
    { status: 200 }
  );
};

await testConnection({
  ...DEFAULT_SETTINGS,
  translationApi: {
    ...DEFAULT_SETTINGS.translationApi,
    apiKey: "test-key"
  }
});

assert.equal(requestUrl, "https://api.openai.com/v1/responses");
assert.equal(requestBody.stream, true);
assert.equal(requestBody.instructions, "Reply with exactly: ok");
assert.equal(requestBody.input, "Connection test. Reply with exactly: ok");
assert.equal(Object.hasOwn(requestBody, "messages"), false);

await ocrImage({
  settings: {
    ...DEFAULT_SETTINGS,
    translationApi: {
      ...DEFAULT_SETTINGS.translationApi,
      apiKey: "test-key"
    }
  },
  imageUrl: "data:image/png;base64,abc"
});
assert.equal(requestBody.stream, true);
assert.equal(requestBody.instructions, DEFAULT_SETTINGS.ocrInstructions);
assert.equal(requestBody.input[0].content[1].type, "input_image");
assert.equal(requestBody.input[0].content[1].image_url, "data:image/png;base64,abc");

await streamModelRequest({
  apiConfig: {
    format: API_FORMATS.CHAT_COMPLETIONS,
    apiUrl: "https://example.test/v1",
    apiKey: "test-key",
    model: "chat-model"
  },
  instructions: "System text",
  textInput: "User text"
});
assert.equal(requestUrl, "https://example.test/v1/chat/completions");
assert.equal(requestBody.stream, true);
assert.equal(requestBody.model, "chat-model");
assert.deepEqual(requestBody.messages, [
  { role: "system", content: "System text" },
  { role: "user", content: "User text" }
]);
assert.equal(Object.hasOwn(requestBody, "instructions"), false);

await ocrImage({
  settings: {
    ...DEFAULT_SETTINGS,
    translationApi: {
      ...DEFAULT_SETTINGS.translationApi,
      apiKey: "translation-key"
    },
    ocrUsesTranslationApi: false,
    ocrApi: {
      format: API_FORMATS.CHAT_COMPLETIONS,
      apiUrl: "https://ocr.example.test",
      apiKey: "ocr-key",
      model: "ocr-model"
    }
  },
  imageUrl: "data:image/png;base64,ocr"
});
assert.equal(requestUrl, "https://ocr.example.test/v1/chat/completions");
assert.equal(requestBody.model, "ocr-model");
assert.equal(requestBody.messages[0].content, DEFAULT_SETTINGS.ocrInstructions);
assert.equal(requestBody.messages[1].content[0].type, "text");
assert.equal(requestBody.messages[1].content[1].type, "image_url");
assert.equal(requestBody.messages[1].content[1].image_url.url, "data:image/png;base64,ocr");
globalThis.fetch = originalFetch;

console.log("responses api ok");
