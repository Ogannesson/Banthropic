# Contributing to Banthropic.org

Thanks for helping chronicle 2026's wildest automated ban policies!

## Easy Ways to Contribute

1. **Add a New Language (`src/i18n/`)**
   - Copy `src/i18n/en.ts` to `src/i18n/<locale>.ts` (e.g., `ja.ts`, `ko.ts`, `fr.ts`, `de.ts`, `zh-TW.ts`).
   - Register it in `src/i18n/types.ts` (`LocaleCode`) and `src/i18n/index.ts` (`LOCALE_REGISTRY`).
   - Run `npm run typecheck && npm run build` to verify every key matches `LocaleDictionary`.

2. **Add a New Verified Ban Ending or 2026 Receipt**
   - Every new timeline entry or verbatim quote **must reference a publicly verifiable source** (official policy page, blog post, public status/social post, or reproducible technical reverse engineering).
   - Keep satire focused on corporate policies, automated classifiers, and public statements — **never** include doxxing, private individual info, real user PII/passports, or unverified personal attacks.

3. **Respect Parody & Trademark Boundaries**
   - Do **not** commit official Anthropic / Claude brand logos, proprietary font binaries, or copied copyrighted assets. All icons and "The Severed Bloom" logo must remain original SVG work.

## Pull Request & Release Flow

- Open a PR against `main`. GitHub Actions will automatically run `npm run typecheck` and `npm run build` on your branch/PR.
- **Inbound = Outbound**: By submitting a pull request, you agree that your contribution is licensed under the repository's [MITNC-1.0](./LICENSE) license (`LicenseRef-MITNC-1.0`) and may be deployed to `banthropic.org`.
- Once reviewed and approved by a maintainer, merging into `main` automatically deploys to `banthropic.org` via Cloudflare Workers Builds.
