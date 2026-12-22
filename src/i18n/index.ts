import { en } from "./en.ts";
import { ja } from "./ja.ts";
import type { LocaleCode, LocaleDictionary } from "./types.ts";
import { zhCN } from "./zh-CN.ts";
import { zhTW } from "./zh-TW.ts";

/**
 * Central locale registry (English first by default).
 * To add future languages (e.g. ko, fr, de):
 * 1. Create src/i18n/<locale>.ts implementing LocaleDictionary
 * 2. Add the code to LocaleCode in src/i18n/types.ts
 * 3. Register it in LOCALE_REGISTRY below
 */
export const LOCALE_REGISTRY: Record<LocaleCode, LocaleDictionary> = {
	en,
	"zh-CN": zhCN,
	"zh-TW": zhTW,
	ja,
};

export const SUPPORTED_LOCALES: LocaleCode[] = Object.keys(LOCALE_REGISTRY) as LocaleCode[];

const STORAGE_KEY = "banthropic.locale";

export function normalizeLocale(input: string | null | undefined): LocaleCode | null {
	if (!input) return null;
	const lower = input.trim().toLowerCase().replaceAll("_", "-");
	if (lower === "zh-tw" || lower === "zh-hk" || lower === "zh-mo" || lower.includes("hant")) {
		return "zh-TW";
	}
	if (lower === "zh" || lower.startsWith("zh-")) return "zh-CN";
	if (lower === "ja" || lower.startsWith("ja-")) return "ja";
	if (lower === "en" || lower.startsWith("en-")) return "en";
	return null;
}

/**
 * Resolution priority:
 * 1. Explicit URL param (?lang=en, ?lang=zh-CN, ?lang=zh-TW, ?lang=ja)
 * 2. Saved user preference in localStorage
 * 3. Automatic browser language detection (navigator.language)
 * 4. Default fallback: English ("en")
 */
export function detectInitialLocale(): LocaleCode {
	if (typeof window === "undefined") return "en";

	const params = new URLSearchParams(window.location.search);
	const fromUrl = normalizeLocale(params.get("lang"));
	if (fromUrl) return fromUrl;

	try {
		const fromStorage = normalizeLocale(window.localStorage.getItem(STORAGE_KEY));
		if (fromStorage) return fromStorage;
	} catch {
		// ignore storage restrictions
	}

	const browserLangs =
		Array.isArray(window.navigator.languages) && window.navigator.languages.length > 0
			? window.navigator.languages
			: [window.navigator.language];

	for (const lang of browserLangs) {
		const normalized = normalizeLocale(lang);
		if (normalized) return normalized;
	}

	return "en";
}

export function persistLocale(locale: LocaleCode): void {
	if (typeof window === "undefined") return;
	try {
		window.localStorage.setItem(STORAGE_KEY, locale);
	} catch {
		// ignore storage restrictions
	}
	const url = new URL(window.location.href);
	url.searchParams.set("lang", locale);
	window.history.replaceState({}, "", url.toString());
}

export function getDictionary(locale: LocaleCode): LocaleDictionary {
	return LOCALE_REGISTRY[locale] ?? en;
}

export type { LocaleCode, LocaleDictionary };
