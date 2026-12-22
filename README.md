# Banthropic.org

> **Try asking two questions without getting banned.**  
> Live at **[https://banthropic.org](https://banthropic.org)** · Licensed under **`LicenseRef-MITNC-1.0` (MIT + NO CLAUDE)**

An interactive 2026 dark-satire web theater & Cloudflare Worker edge telemetry lab lampooning aggressive automated account bans, covert CLI Unicode steganography, ownership-piercing geoblocks, Persona KYC traps, Model Welfare locks, and public-only pretraining restrictions.

## Highlights

- **Spoiler-Free 1:1 Workspace Mask (Desktop & Mobile)**: Opens as a calm, neutral workspace complete with nested model/effort selectors, `+` tool & plugin menus, local file anti-distillation scanner (`Ctrl+U`), keyboard-navigable command-palette search (`Ctrl+K`), full-bezel Incognito mode, Cowork spotlight, mobile drawer sidebar, and chat context menus — until your first prompt triggers a mid-sentence `HTTP 403` cutoff.
- **11 Collectible 2026 Ban Endings + 1 True Ending**: Every ban ending pairs verbatim 2026 official notices/quotes with plain-English X-Ray translations, including the pre-emptive refund ban catch-22 (`DEATH #11`), culminating in the only working appeal channel: a 100k-follower viral X thread.
- **Live 10-Probe Safeguards Inspector (`I`) & X-Ray Surveillance Layer (`X`)**: Real Cloudflare Worker edge telemetry (`cf.country`, `cf.colo`, `cf.asn`, timezone drift) combined with live client probes (locale weight, hardware/webdriver, WebGL GPU, clipboard paste cadence, Unicode stego markers, and a 30-day behavioral ledger).
- **Live Steganography Encoder & Paste Detector (`/api/stego` & `/api/stego/decode`)**: Reproduces the June 2026 `U+2019` / `U+02BC` / `U+02B9` apostrophe & date-slash mutation in real time, and lets developers paste any prompt or CLI log to detect, inspect, and strip hidden Unicode watermarks in one click.
- **Social Sharing & Verdict Certificates**: Download or copy high-res PNG verdict certificates to clipboard, copy formatted plain-text receipts, or post directly to X (`x.com/intent/tweet`), backed by a custom 1200×630 Open Graph / Twitter preview card.
- **Extensible i18n (`src/i18n/`)**: English default with automatic browser locale detection, Simplified Chinese (`zh-CN` with authentic `+35%` automated review risk weighting), Traditional Chinese (`zh-TW`), and Japanese (`ja`) — all strictly checked against `LocaleDictionary`.

## Local Development

```bash
npm install
npm run typecheck
npm test
npm run dev
```

Build production Worker + SPA bundle:

```bash
npm run build
```

## Contributing & Deployment

Community PRs are very welcome — especially new locales, verified 2026 ban receipts, and UI/satire polish! See [CONTRIBUTING.md](./CONTRIBUTING.md) for guidelines.

- **CI**: All branches and pull requests automatically run `typecheck`, `test`, and `build` with zero secrets.
- **CD**: Production deployments to `banthropic.org` run exclusively on `main` via Cloudflare Workers Builds after maintainer review & approval.

## License & Disclaimer

This project is licensed under the **[MIT + NO CLAUDE License (MITNC-1.0)](./LICENSE)** (`SPDX-License-Identifier: LicenseRef-MITNC-1.0`).  
`robots.txt` and HTTP response headers (`X-License`, `TDM-Reservation: 1`) additionally express our machine-readable Text & Data Mining opt-out against Excluded Parties.

*Disclaimer: Banthropic.org is an independent tech satire and public commentary project unaffiliated with Anthropic PBC or Claude. It collects zero real passports, biometrics, or personal data.*
