import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LOCALE_REGISTRY, normalizeLocale, SUPPORTED_LOCALES } from "../src/i18n/index.ts";
import type { EndingId } from "../src/i18n/types.ts";

const EXPECTED_ENDINGS: EndingId[] = [
	"stego_tz",
	"pretrain_lock",
	"crypto_lock",
	"model_welfare",
	"oauth_harness",
	"ultra_speedrun",
	"persona_trap",
	"sg_shell",
	"incognito_snitch",
	"cowork_velocity",
	"refund_preempt",
];

function collectLeafPaths(obj: unknown, prefix = ""): Map<string, string> {
	const out = new Map<string, string>();
	if (typeof obj === "string") {
		out.set(prefix, obj);
	} else if (Array.isArray(obj)) {
		obj.forEach((item, idx) => {
			for (const [k, v] of collectLeafPaths(item, `${prefix}[${idx}]`)) {
				out.set(k, v);
			}
		});
	} else if (obj && typeof obj === "object") {
		for (const [key, val] of Object.entries(obj)) {
			const next = prefix ? `${prefix}.${key}` : key;
			for (const [k, v] of collectLeafPaths(val, next)) {
				out.set(k, v);
			}
		}
	}
	return out;
}

function extractPlaceholders(text: string): string[] {
	return Array.from(new Set(text.match(/\{[a-zA-Z0-9_]+\}/g) ?? [])).sort();
}

describe("i18n Registry & Dictionary Completeness", () => {
	it("normalizes browser locales across en, zh-CN, zh-TW, and ja", () => {
		assert.equal(normalizeLocale("en-US"), "en");
		assert.equal(normalizeLocale("zh-CN"), "zh-CN");
		assert.equal(normalizeLocale("zh-Hans-CN"), "zh-CN");
		assert.equal(normalizeLocale("zh-TW"), "zh-TW");
		assert.equal(normalizeLocale("zh-Hant"), "zh-TW");
		assert.equal(normalizeLocale("zh-HK"), "zh-TW");
		assert.equal(normalizeLocale("ja-JP"), "ja");
		assert.equal(normalizeLocale("fr-FR"), null);
	});

	it("registers all 4 supported locales with complete 11 endings", () => {
		assert.deepEqual(SUPPORTED_LOCALES, ["en", "zh-CN", "zh-TW", "ja"]);
		for (const locale of SUPPORTED_LOCALES) {
			const dict = LOCALE_REGISTRY[locale];
			for (const endingId of EXPECTED_ENDINGS) {
				assert.ok(dict.endings[endingId], `Missing ending ${endingId} in ${locale}`);
				assert.ok(dict.endings[endingId].banTitle.length > 0, `Empty banTitle for ${endingId} in ${locale}`);
			}
		}
	});

	it("keeps leaf key paths and interpolation placeholders consistent with English baseline", () => {
		const enLeaves = collectLeafPaths(LOCALE_REGISTRY.en);
		const allowEmpty = new Set([
			"chat.subGreetingMask",
			"endings.persona_trap.partialReply",
			"endings.sg_shell.partialReply",
		]);

		for (const locale of SUPPORTED_LOCALES) {
			if (locale === "en") continue;
			const leaves = collectLeafPaths(LOCALE_REGISTRY[locale]);

			for (const [path, enVal] of enLeaves.entries()) {
				assert.ok(leaves.has(path), `Locale ${locale} missing key: ${path}`);
				const val = leaves.get(path)!;
				if (!allowEmpty.has(path)) {
					assert.ok(val.trim().length > 0, `Locale ${locale} has empty value at ${path}`);
				}
				const enPh = extractPlaceholders(enVal);
				const locPh = extractPlaceholders(val);
				assert.deepEqual(
					locPh,
					enPh,
					`Placeholder mismatch in ${locale} at ${path}: got ${JSON.stringify(locPh)}, expected ${JSON.stringify(enPh)}`,
				);
			}
		}
	});
});
