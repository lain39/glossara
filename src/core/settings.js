import { API_FORMATS, DEFAULT_SETTINGS, SETTINGS_KEYS, TARGET_LANGUAGE_OPTIONS } from "./settings-schema.js";

export async function loadSettings() {
  const stored = await chrome.storage.local.get(SETTINGS_KEYS);
  return normalizeSettings(stored);
}

export async function saveSettings(nextSettings) {
  const normalized = normalizeSettings(nextSettings);
  await chrome.storage.local.set(normalized);
  return normalized;
}

export async function ensureDefaultSettings() {
  const stored = await chrome.storage.local.get(SETTINGS_KEYS);
  const normalized = normalizeSettings(stored);
  const missing = {};

  for (const key of SETTINGS_KEYS) {
    if (stored[key] === undefined) {
      missing[key] = normalized[key];
    }
  }

  if (Object.keys(missing).length > 0) {
    await chrome.storage.local.set(missing);
  }

  return normalizeSettings({ ...stored, ...missing });
}

export function normalizeSettings(input = {}) {
  const settings = {
    ...DEFAULT_SETTINGS,
    ...input
  };
  const supportedLanguage = TARGET_LANGUAGE_OPTIONS.some((option) => option.value === settings.targetLanguage);
  if (!supportedLanguage) {
    settings.targetLanguage = DEFAULT_SETTINGS.targetLanguage;
  }

  settings.schemaVersion = DEFAULT_SETTINGS.schemaVersion;
  settings.translationApi = normalizeApiConfig(settings.translationApi, DEFAULT_SETTINGS.translationApi);
  settings.ocrUsesTranslationApi = Boolean(settings.ocrUsesTranslationApi);
  settings.ocrApi = normalizeApiConfig(settings.ocrApi, DEFAULT_SETTINGS.ocrApi);
  settings.translationInstructions = normalizeString(
    settings.translationInstructions,
    DEFAULT_SETTINGS.translationInstructions
  );
  settings.ocrInstructions = normalizeString(settings.ocrInstructions, DEFAULT_SETTINGS.ocrInstructions);

  for (const key of SETTINGS_KEYS) {
    if (key !== "pdfShortcutsEnabled" && key.startsWith("pdfShortcut")) {
      settings[key] = normalizeShortcut(settings[key], DEFAULT_SETTINGS[key]);
    }
  }
  settings.pdfShortcutsEnabled = Boolean(settings.pdfShortcutsEnabled);
  return settings;
}

export function getTranslationApiConfig(settings) {
  return normalizeApiConfig(settings?.translationApi, DEFAULT_SETTINGS.translationApi);
}

export function getOcrApiConfig(settings) {
  if (settings?.ocrUsesTranslationApi !== false) {
    return getTranslationApiConfig(settings);
  }
  return normalizeApiConfig(settings.ocrApi, DEFAULT_SETTINGS.ocrApi);
}

export function getTargetLanguageCode(targetLanguage) {
  return (
    TARGET_LANGUAGE_OPTIONS.find((option) => option.value === targetLanguage)?.code ||
    TARGET_LANGUAGE_OPTIONS[0].code
  );
}

function normalizeString(value, fallback) {
  const normalized = String(value ?? "").trim();
  return normalized || fallback;
}

function normalizeApiConfig(value, fallback) {
  const input = value && typeof value === "object" ? value : {};
  return {
    format: normalizeApiFormat(input.format, fallback.format),
    apiUrl: normalizeString(input.apiUrl, fallback.apiUrl),
    apiKey: normalizeString(input.apiKey, fallback.apiKey),
    model: normalizeString(input.model, fallback.model)
  };
}

function normalizeApiFormat(value, fallback) {
  return Object.values(API_FORMATS).includes(value) ? value : fallback;
}

function normalizeShortcut(value, fallback) {
  const normalized = String(value || "").trim().slice(0, 1).toUpperCase();
  return normalized || fallback;
}
