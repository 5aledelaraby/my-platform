// /llms-full.txt: every fact about the store for AI assistants, in English and Arabic (lib/llms-full.ts). Empty on
// staging and previews, like /llms.txt.
import { deployEnvironment } from "../deploy-env.ts";
import { articlesIn } from "../lib/articles.ts";
import { llmsFullText } from "../lib/llms-full.ts";

export function GET(): Response {
  const body = deployEnvironment() === "production" ? llmsFullText({ en: articlesIn("en"), ar: articlesIn("ar") }) : "";
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
