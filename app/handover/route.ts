import { createHandler } from "@/lib/handover/handler";
import { createProseReader } from "@/lib/handover/prose-reader";

// Two reads with one retry each: at most four calls of 20 seconds, plus short waits.
export const maxDuration = 90;

export const POST = createHandler(
  createProseReader({ apiKey: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL || undefined }),
);
