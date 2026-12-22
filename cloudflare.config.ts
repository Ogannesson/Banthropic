import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/worker/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "banthropic",
		compatibilityDate: "2026-09-30",
		entrypoint,
		assets: {
			notFoundHandling: "single-page-application",
			runWorkerFirst: true,
		},
		env: {
			ASSETS: bindings.assets(),
			SITE_DOMAIN: bindings.text("banthropic.org"),
		},
		domains: ["banthropic.org", "www.banthropic.org"],
		workersDev: false,
		previewUrls: false,
	},
});
