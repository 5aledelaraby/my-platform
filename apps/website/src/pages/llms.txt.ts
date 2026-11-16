// /llms.txt: the store described for AI assistants and AI search tools (lib/llms.ts). Empty on staging and previews.
import { deployEnvironment } from "../deploy-env.ts";
import { articlesIn } from "../lib/articles.ts";
import { llmsText } from "../lib/llms.ts";

export function GET(): Response {
  const body = deployEnvironment() === "production" ? llmsText(articlesIn("en")) : "";
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
