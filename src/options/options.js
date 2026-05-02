import { API_FORMAT_OPTIONS, TARGET_LANGUAGE_OPTIONS } from "../core/settings-schema.js";
import { loadSettings, normalizeSettings, saveSettings } from "../core/settings.js";
import { buildApiEndpoint, testConnection } from "../core/responses-api.js";
import { applyDocumentLanguage, createTranslator } from "../ui/i18n.js";

const form = document.getElementById("settingsForm");
const statusText = document.getElementById("statusText");
const targetLanguageSelect = document.getElementById("targetLanguageSelect");
const translationInstructionsInput = document.getElementById("translationInstructionsInput");
const ocrApiFields = document.getElementById("ocrApiFields");
const pdfShortcutFields = document.getElementById("pdfShortcutFields");
const saveButton = document.getElementById("saveButton");
const testButton = document.getElementById("testButton");

const fields = {
  translationFormat: document.getElementById("translationFormatSelect"),
  translationApiUrl: document.getElementById("translationApiUrlInput"),
  translationApiKey: document.getElementById("translationApiKeyInput"),
  translationModel: document.getElementById("translationModelInput"),
  ocrUsesTranslationApi: document.getElementById("ocrUsesTranslationApiInput"),
  ocrFormat: document.getElementById("ocrFormatSelect"),
  ocrApiUrl: document.getElementById("ocrApiUrlInput"),
  ocrApiKey: document.getElementById("ocrApiKeyInput"),
  ocrModel: document.getElementById("ocrModelInput"),
  targetLanguage: targetLanguageSelect,
  translationInstructions: translationInstructionsInput,
  ocrInstructions: document.getElementById("ocrInstructionsInput"),
  pdfShortcutsEnabled: document.getElementById("pdfShortcutsEnabledInput"),
  pdfShortcutAppend: document.getElementById("pdfShortcutAppendInput"),
  pdfShortcutOcr: document.getElementById("pdfShortcutOcrInput"),
  pdfShortcutRedoMask: document.getElementById("pdfShortcutRedoMaskInput"),
  pdfShortcutLock: document.getElementById("pdfShortcutLockInput"),
  pdfShortcutClear: document.getElementById("pdfShortcutClearInput"),
  pdfShortcutTranslate: document.getElementById("pdfShortcutTranslateInput")
};

let settings = null;
let t = createTranslator();

init().catch((error) => {
  statusText.textContent = error instanceof Error ? error.message : String(error);
});

async function init() {
  settings = await loadSettings();
  populateLanguageOptions(settings.targetLanguage);
  populateApiFormatOptions(fields.translationFormat, settings.translationApi.format);
  populateApiFormatOptions(fields.ocrFormat, settings.ocrApi.format);
  writeForm(settings);
  applyLocale(settings.targetLanguage);
  syncOcrApiVisibility();
  syncPdfShortcutVisibility();

  targetLanguageSelect.addEventListener("change", handleTargetLanguageChange);
  fields.ocrUsesTranslationApi.addEventListener("change", syncOcrApiVisibility);
  fields.pdfShortcutsEnabled.addEventListener("change", syncPdfShortcutVisibility);
  for (const input of [fields.translationFormat, fields.translationApiUrl, fields.ocrFormat, fields.ocrApiUrl]) {
    input.addEventListener("input", updateResolvedApiUrls);
    input.addEventListener("change", updateResolvedApiUrls);
  }
  form.addEventListener("submit", handleSave);
  testButton.addEventListener("click", handleConnectionTest);
  for (const input of document.querySelectorAll(".shortcut-input")) {
    input.addEventListener("input", normalizeShortcutInput);
  }
}

function populateApiFormatOptions(select, selectedValue) {
  select.replaceChildren();
  for (const option of API_FORMAT_OPTIONS) {
    const element = document.createElement("option");
    element.value = option.value;
    element.selected = option.value === selectedValue;
    select.append(element);
  }
}

function populateLanguageOptions(selectedValue) {
  targetLanguageSelect.replaceChildren();
  for (const option of TARGET_LANGUAGE_OPTIONS) {
    const element = document.createElement("option");
    element.value = option.value;
    element.selected = option.value === selectedValue;
    targetLanguageSelect.append(element);
  }
}

function writeForm(nextSettings) {
  fields.translationFormat.value = nextSettings.translationApi.format;
  fields.translationApiUrl.value = nextSettings.translationApi.apiUrl;
  fields.translationApiKey.value = nextSettings.translationApi.apiKey;
  fields.translationModel.value = nextSettings.translationApi.model;
  fields.ocrUsesTranslationApi.checked = nextSettings.ocrUsesTranslationApi;
  fields.ocrFormat.value = nextSettings.ocrApi.format;
  fields.ocrApiUrl.value = nextSettings.ocrApi.apiUrl;
  fields.ocrApiKey.value = nextSettings.ocrApi.apiKey;
  fields.ocrModel.value = nextSettings.ocrApi.model;
  fields.targetLanguage.value = nextSettings.targetLanguage;
  fields.translationInstructions.value = nextSettings.translationInstructions;
  fields.ocrInstructions.value = nextSettings.ocrInstructions;
  fields.pdfShortcutsEnabled.checked = Boolean(nextSettings.pdfShortcutsEnabled);
  fields.pdfShortcutAppend.value = nextSettings.pdfShortcutAppend;
  fields.pdfShortcutOcr.value = nextSettings.pdfShortcutOcr;
  fields.pdfShortcutRedoMask.value = nextSettings.pdfShortcutRedoMask;
  fields.pdfShortcutLock.value = nextSettings.pdfShortcutLock;
  fields.pdfShortcutClear.value = nextSettings.pdfShortcutClear;
  fields.pdfShortcutTranslate.value = nextSettings.pdfShortcutTranslate;
}

function readForm() {
  return normalizeSettings({
    translationApi: {
      format: fields.translationFormat.value,
      apiUrl: fields.translationApiUrl.value,
      apiKey: fields.translationApiKey.value,
      model: fields.translationModel.value
    },
    ocrUsesTranslationApi: fields.ocrUsesTranslationApi.checked,
    ocrApi: {
      format: fields.ocrFormat.value,
      apiUrl: fields.ocrApiUrl.value,
      apiKey: fields.ocrApiKey.value,
      model: fields.ocrModel.value
    },
    targetLanguage: fields.targetLanguage.value,
    translationInstructions: fields.translationInstructions.value,
    ocrInstructions: fields.ocrInstructions.value,
    pdfShortcutsEnabled: fields.pdfShortcutsEnabled.checked,
    pdfShortcutAppend: fields.pdfShortcutAppend.value,
    pdfShortcutOcr: fields.pdfShortcutOcr.value,
    pdfShortcutRedoMask: fields.pdfShortcutRedoMask.value,
    pdfShortcutLock: fields.pdfShortcutLock.value,
    pdfShortcutClear: fields.pdfShortcutClear.value,
    pdfShortcutTranslate: fields.pdfShortcutTranslate.value
  });
}

function applyLocale(targetLanguage) {
  t = createTranslator(targetLanguage);
  applyDocumentLanguage(targetLanguage);
  document.title = t("settings");

  setText("appName", "appName");
  setText("settingsTitle", "settings");
  setText("documentationLink", "documentation");
  setText("translationApiTitle", "translationApi");
  setText("translationFormatLabel", "apiFormat");
  setText("translationApiUrlLabel", "apiUrl");
  setText("translationApiKeyLabel", "apiKey");
  setText("translationModelLabel", "model");
  setText("ocrApiTitle", "ocrApi");
  setText("ocrUsesTranslationApiLabel", "ocrUsesTranslationApi");
  setText("ocrFormatLabel", "apiFormat");
  setText("ocrApiUrlLabel", "apiUrl");
  setText("ocrApiKeyLabel", "apiKey");
  setText("ocrModelLabel", "model");
  setText("targetLanguageLabel", "targetLanguage");
  setText("translationInstructionsLabel", "translationInstructions");
  setText("ocrInstructionsLabel", "ocrInstructions");
  setText("pdfShortcutsTitle", "pdfShortcuts");
  setText("pdfShortcutsEnabledLabel", "pdfShortcutsEnabled");
  setText("shortcutAppendLabel", "shortcutAppend");
  setText("shortcutOcrLabel", "shortcutOcr");
  setText("shortcutRedoMaskLabel", "shortcutRedoMask");
  setText("shortcutLockLabel", "shortcutLock");
  setText("shortcutClearLabel", "shortcutClear");
  setText("shortcutTranslateLabel", "shortcutTranslate");
  saveButton.textContent = t("saveSettings");
  testButton.textContent = t("testConnection");

  for (const optionElement of targetLanguageSelect.options) {
    const option = TARGET_LANGUAGE_OPTIONS.find((item) => item.value === optionElement.value);
    optionElement.textContent = t(option.labelKey);
  }
  for (const select of [fields.translationFormat, fields.ocrFormat]) {
    for (const optionElement of select.options) {
      const option = API_FORMAT_OPTIONS.find((item) => item.value === optionElement.value);
      optionElement.textContent = t(option.labelKey);
    }
  }
  updateResolvedApiUrls();
}

function setText(id, key) {
  document.getElementById(id).textContent = t(key);
}

function handleTargetLanguageChange() {
  const nextLanguage = targetLanguageSelect.value;

  settings = { ...settings, targetLanguage: nextLanguage };
  applyLocale(nextLanguage);
  statusText.textContent = "";
}

async function handleSave(event) {
  event.preventDefault();
  setBusy(saveButton, true, t("saveSettings"));
  try {
    settings = await saveSettings(readForm());
    writeForm(settings);
    applyLocale(settings.targetLanguage);
    syncOcrApiVisibility();
    syncPdfShortcutVisibility();
    statusText.textContent = t("settingsSaved");
  } catch (error) {
    statusText.textContent = t("settingsSaveFailed", { message: errorMessage(error) });
  } finally {
    setBusy(saveButton, false, t("saveSettings"));
  }
}

async function handleConnectionTest() {
  setBusy(testButton, true, t("testingConnection"));
  statusText.textContent = "";
  try {
    await testConnection(readForm());
    statusText.textContent = t("connectionOk");
  } catch (error) {
    statusText.textContent = t("connectionFailed", { message: errorMessage(error) });
  } finally {
    setBusy(testButton, false, t("testConnection"));
  }
}

function normalizeShortcutInput(event) {
  event.currentTarget.value = event.currentTarget.value.trim().slice(0, 1).toUpperCase();
}

function syncOcrApiVisibility() {
  ocrApiFields.hidden = fields.ocrUsesTranslationApi.checked;
  updateResolvedApiUrls();
}

function syncPdfShortcutVisibility() {
  pdfShortcutFields.hidden = !fields.pdfShortcutsEnabled.checked;
}

function updateResolvedApiUrls() {
  document.getElementById("translationResolvedApiUrl").textContent = t("resolvedApiUrl", {
    url: buildApiEndpoint({
      format: fields.translationFormat.value,
      apiUrl: fields.translationApiUrl.value
    })
  });
  document.getElementById("ocrResolvedApiUrl").textContent = t("resolvedApiUrl", {
    url: buildApiEndpoint({
      format: fields.ocrFormat.value,
      apiUrl: fields.ocrApiUrl.value
    })
  });
}

function setBusy(button, busy, label) {
  button.disabled = busy;
  button.textContent = label;
  button.setAttribute("aria-busy", String(busy));
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}
