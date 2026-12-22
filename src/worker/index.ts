import { env } from "cloudflare:workers";
import { handleWorkerFetch } from "./core.ts";

export default {
	async fetch(request: Request): Promise<Response> {
		return handleWorkerFetch(request, env);
	},
} satisfies ExportedHandler;
