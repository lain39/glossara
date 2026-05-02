export const SETTINGS_SCHEMA_VERSION = 2;

export const API_FORMATS = Object.freeze({
  RESPONSES: "responses",
  CHAT_COMPLETIONS: "chatCompletions"
});

export const API_FORMAT_OPTIONS = Object.freeze([
  { value: API_FORMATS.RESPONSES, labelKey: "apiFormatResponses" },
  { value: API_FORMATS.CHAT_COMPLETIONS, labelKey: "apiFormatChatCompletions" }
]);

export const TARGET_LANGUAGE_OPTIONS = Object.freeze([
  { value: "Simplified Chinese", code: "zh-CN", labelKey: "languageSimplifiedChinese" },
  { value: "Traditional Chinese", code: "zh-TW", labelKey: "languageTraditionalChinese" },
  { value: "English", code: "en", labelKey: "languageEnglish" },
  { value: "Japanese", code: "ja", labelKey: "languageJapanese" },
  { value: "Korean", code: "ko", labelKey: "languageKorean" },
  { value: "French", code: "fr", labelKey: "languageFrench" },
  { value: "German", code: "de", labelKey: "languageGerman" },
  { value: "Spanish", code: "es", labelKey: "languageSpanish" },
  { value: "Portuguese", code: "pt", labelKey: "languagePortuguese" },
  { value: "Russian", code: "ru", labelKey: "languageRussian" }
]);

export const DEFAULT_TARGET_LANGUAGE = TARGET_LANGUAGE_OPTIONS[0].value;

export function buildDefaultTranslationInstructions() {
  return [
    "Translate the provided text faithfully.",
    "Preserve technical terms when appropriate.",
    "Return only the translation. Do not add language labels, explanations, headings, quotes, markdown, or code fences."
  ].join(" ");
}

export function buildDefaultOcrInstructions() {
  return [
    "Read the image and return only the source text visible in the unmasked area.",
    "Do not identify the language.",
    "Do not add labels, headings, quotes, markdown, or code fences."
  ].join(" ");
}

export const DEFAULT_TRANSLATION_API = Object.freeze({
  format: API_FORMATS.RESPONSES,
  apiUrl: "https://api.openai.com/v1",
  apiKey: "",
  model: "gpt-5-mini"
});

export const DEFAULT_OCR_API = Object.freeze({
  ...DEFAULT_TRANSLATION_API
});

export const DEFAULT_SETTINGS = Object.freeze({
  schemaVersion: SETTINGS_SCHEMA_VERSION,
  translationApi: DEFAULT_TRANSLATION_API,
  ocrUsesTranslationApi: true,
  ocrApi: DEFAULT_OCR_API,
  targetLanguage: DEFAULT_TARGET_LANGUAGE,
  translationInstructions: buildDefaultTranslationInstructions(DEFAULT_TARGET_LANGUAGE),
  ocrInstructions: buildDefaultOcrInstructions(),
  pdfShortcutsEnabled: true,
  pdfShortcutAppend: "A",
  pdfShortcutOcr: "S",
  pdfShortcutRedoMask: "Z",
  pdfShortcutLock: "X",
  pdfShortcutClear: "C",
  pdfShortcutTranslate: "V"
});

export const SETTINGS_KEYS = Object.freeze(Object.keys(DEFAULT_SETTINGS));
