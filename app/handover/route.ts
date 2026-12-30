import { createHandler, ProseReadError } from "@/lib/handover/handler";

// The Gemini reader is not built yet. Fail clearly instead of ignoring the log.
export const POST = createHandler(async () => {
  throw new ProseReadError("The prose reader is not built yet.");
});
