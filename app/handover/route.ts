import { createHandler } from "@/lib/handover/handler";
import { createProseReader } from "@/lib/handover/prose-reader";

// Two model attempts of 20 seconds each, plus some room.
export const maxDuration = 60;

export const POST = createHandler(
  createProseReader({ apiKey: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL || undefined }),
);
