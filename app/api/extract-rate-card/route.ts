import { NextResponse } from "next/server";
import { PRIVACY_POLICY_VERSION } from "../../lib/privacy";

export const runtime = "nodejs";

type ExtractedRateCard = {
  currency: string;
  instagramStory: string;
  instagramReel: string;
  instagramPost: string;
  packageRate: string;
  notes: string;
};

const MAX_FILE_SIZE_BYTES = 12 * 1024 * 1024;
const MODEL = process.env.OPENAI_RATE_CARD_MODEL || "gpt-4.1-mini";

export async function POST(request: Request) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey || process.env.RATE_CARD_AI_APPROVED_POLICY_VERSION !== PRIVACY_POLICY_VERSION) {
    return NextResponse.json({
      mode: "manual",
      message: "Automatic extraction is not available right now. Please confirm the main rates manually.",
    });
  }

  const formData = await request.formData();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No rate card file received." }, { status: 400 });
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return NextResponse.json({ error: "Rate card file is too large." }, { status: 413 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const base64 = buffer.toString("base64");
  const mimeType = file.type || "application/octet-stream";
  const fileData = `data:${mimeType};base64,${base64}`;
  const isPdf = mimeType === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  const fileContent = isPdf
    ? {
        type: "input_file",
        filename: file.name || "rate-card.pdf",
        file_data: fileData,
      }
    : {
        type: "input_image",
        image_url: fileData,
      };

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      input: [
        {
          role: "user",
          content: [
            {
              type: "input_text",
              text:
                "Extract creator rate card pricing from this file. Return only valid JSON with keys: " +
                "currency, instagramStory, instagramReel, instagramPost, packageRate, notes. " +
                "Use short strings. If a value is not visible, return an empty string. " +
                "Do not invent prices. Notes should include usage rights, bundles, travel fees or visible caveats.",
            },
            fileContent,
          ],
        },
      ],
    }),
  });

  if (!response.ok) {
    const message = await response.text();
    return NextResponse.json(
      { error: `Rate card extraction failed: ${response.status} ${message}` },
      { status: 502 },
    );
  }

  const result = await response.json();
  const text = getResponseText(result);
  const rateCard = parseRateCardJson(text);

  if (!rateCard) {
    return NextResponse.json(
      { error: "Rate card extraction returned an unreadable result." },
      { status: 502 },
    );
  }

  return NextResponse.json({
    mode: "ai",
    rateCard,
  });
}

function getResponseText(result: unknown) {
  if (isRecord(result) && typeof result.output_text === "string") return result.output_text;

  const chunks: string[] = [];
  if (isRecord(result) && Array.isArray(result.output)) {
    for (const item of result.output) {
      if (!isRecord(item) || !Array.isArray(item.content)) continue;
      for (const content of item.content) {
        if (!isRecord(content)) continue;
        if (typeof content.text === "string") chunks.push(content.text);
      }
    }
  }

  return chunks.join("\n");
}

function parseRateCardJson(text: string): ExtractedRateCard | null {
  const trimmed = text.trim();
  const jsonText = trimmed.startsWith("{")
    ? trimmed
    : trimmed.match(/\{[\s\S]*\}/)?.[0] || "";
  if (!jsonText) return null;

  try {
    const parsed = JSON.parse(jsonText);
    if (!isRecord(parsed)) return null;
    return {
      currency: stringify(parsed.currency),
      instagramStory: stringify(parsed.instagramStory),
      instagramReel: stringify(parsed.instagramReel),
      instagramPost: stringify(parsed.instagramPost),
      packageRate: stringify(parsed.packageRate),
      notes: stringify(parsed.notes),
    };
  } catch {
    return null;
  }
}

function stringify(value: unknown) {
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
