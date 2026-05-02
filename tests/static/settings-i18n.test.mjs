import assert from "node:assert/strict";
import {
  buildDefaultTranslationInstructions,
  DEFAULT_SETTINGS,
  TARGET_LANGUAGE_OPTIONS
} from "../../src/core/settings-schema.js";
import { getTargetLanguageCode, normalizeSettings } from "../../src/core/settings.js";
import { createTranslator, findMissingMessageKeys, languageCodeForTarget } from "../../src/ui/i18n.js";

const normalized = normalizeSettings({
  ...DEFAULT_SETTINGS,
  pdfShortcutsEnabled: false,
  pdfShortcutAppend: "append",
  targetLanguage: "Japanese"
});

assert.equal(normalized.pdfShortcutsEnabled, false);
assert.equal(normalized.pdfShortcutAppend, "A");
assert.equal(getTargetLanguageCode("Japanese"), "ja");
assert.equal(languageCodeForTarget("Traditional Chinese"), "zh-TW");
assert.doesNotMatch(buildDefaultTranslationInstructions("English"), /English/);
assert.match(buildDefaultTranslationInstructions("English"), /Translate the provided text faithfully/);
assert.deepEqual(findMissingMessageKeys(), {});

for (const locale of TARGET_LANGUAGE_OPTIONS) {
  const t = createTranslator(locale.value);
  assert.equal(typeof t("settings"), "string");
  assert.notEqual(t("settings"), "");
  for (const option of TARGET_LANGUAGE_OPTIONS) {
    assert.notEqual(t(option.labelKey), option.labelKey);
  }
}

console.log("settings/i18n ok");
