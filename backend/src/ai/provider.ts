// Model saglayicisi: AI_PROVIDER=gemini (varsayilan) ya da claude. Ikisi de ayni kucuk
// arayuzu verir: sistem talimati + metin (+ istege bagli fotograf) -> semaya uyan JSON.
// Dusunme seviyesi dusuk tutulur (hiz ve maliyet). Model isimleri .env'den:
// VERIFIER_MODEL (fotograf inceler), LIGHT_MODEL (planlayici, sentezleyici).
//
// Gemini: @google/genai, Interactions API (aistudio.google.com/docs: image-understanding,
//         structured-output, thinking). Claude: @anthropic-ai/sdk, messages.parse + JSON Schema.
import Anthropic from "@anthropic-ai/sdk";
import { jsonSchemaOutputFormat } from "@anthropic-ai/sdk/helpers/json-schema";
import { GoogleGenAI } from "@google/genai";
import { cfg } from "../config";

export interface JsonRequest {
  system: string;
  text: string;
  image?: { base64: string; mimeType: string };
  schema: Record<string, unknown>; // JSON Schema (object)
  kind: "verifier" | "light";
}

export interface JsonResponse<T> {
  data: T;
  model: string;
}

const DEFAULT_MODELS = {
  gemini: { verifier: "gemini-4-hydrogen", light: "gemini-3.1-flash-lite" },
  claude: { verifier: "claude-opus-5-5", light: "claude-opus-5-5" },
};

/** .env'deki isim baska saglayiciya aitse (orn. claude secili ama gemini-... yazili) varsayilan kullanilir. */
export function modelFor(kind: "verifier" | "light"): string {
  const fromEnv = kind === "verifier" ? cfg.verifierModel : cfg.lightModel;
  const matches = fromEnv && (cfg.aiProvider === "gemini" ? fromEnv.startsWith("gemini") : fromEnv.startsWith("claude"));
  return matches ? fromEnv : DEFAULT_MODELS[cfg.aiProvider][kind];
}

let gemini: GoogleGenAI | undefined;
let claude: Anthropic | undefined;

async function askGemini<T>(req: JsonRequest, model: string): Promise<T> {
  if (!cfg.geminiApiKey) throw new Error("GEMINI_API_KEY .env'de yok");
  gemini ??= new GoogleGenAI({ apiKey: cfg.geminiApiKey });
  const input: Array<{ type: "text"; text: string } | { type: "image"; data: string; mime_type: string }> = [
    { type: "text", text: req.text },
  ];
  if (req.image) input.push({ type: "image", data: req.image.base64, mime_type: req.image.mimeType });

  const interaction = await gemini.interactions.create({
    model,
    system_instruction: req.system,
    input,
    response_format: { type: "text", mime_type: "application/json", schema: req.schema },
    generation_config: { thinking_level: "low" },
  });
  const text = (interaction as { output_text?: string }).output_text;
  if (!text) throw new Error("Gemini bos cevap dondu");
  return JSON.parse(text) as T;
}

async function askClaude<T>(req: JsonRequest, model: string): Promise<T> {
  // Anahtar: ANTHROPIC_API_KEY (.env) ya da makinedeki `ant auth login` oturumu
  claude ??= new Anthropic(cfg.anthropicApiKey ? { apiKey: cfg.anthropicApiKey } : {});
  const content: Anthropic.ContentBlockParam[] = [];
  if (req.image) {
    content.push({
      type: "image",
      source: { type: "base64", media_type: req.image.mimeType as "image/jpeg", data: req.image.base64 },
    });
  }
  content.push({ type: "text", text: req.text });

  const response = await claude.messages.parse({
    model,
    max_tokens: 4000,
    system: req.system,
    output_config: { effort: "low", format: jsonSchemaOutputFormat(req.schema as never) },
    messages: [{ role: "user", content }],
  });
  if (response.stop_reason === "refusal") throw new Error("Claude istegi reddetti (refusal)");
  if (!response.parsed_output) throw new Error(`Claude JSON donmedi (stop_reason=${response.stop_reason})`);
  return response.parsed_output as T;
}

/** Secili saglayiciyla yapilandirilmis JSON ister. */
export async function askJson<T>(req: JsonRequest): Promise<JsonResponse<T>> {
  const model = modelFor(req.kind);
  const data = cfg.aiProvider === "claude" ? await askClaude<T>(req, model) : await askGemini<T>(req, model);
  return { data, model };
}
