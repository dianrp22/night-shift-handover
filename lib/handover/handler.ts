import { buildReport } from "./build";
import { InputError, parseRequest, readBody, TooLargeError } from "./input";
import { jsonLog, type Log, type LogFields } from "./log";
import { ProseReadError, type ProseReader } from "./prose-reader";

/** The reader is passed in, so tests never call a model. */
export function createHandler(readProse: ProseReader, log: Log = jsonLog) {
  return async function POST(request: Request): Promise<Response> {
    const requestId = crypto.randomUUID();
    const started = performance.now();
    const fields: LogFields = { requestId };
    const finish = (status: number, body: object, reason?: string): Response => {
      const level = status >= 500 ? "error" : status >= 400 ? "warn" : "info";
      log(level, status < 400 ? "handover_created" : "handover_failed", {
        ...fields,
        status,
        ...(reason && { reason }),
        totalMs: Math.round(performance.now() - started),
      });
      return Response.json(body, { status, headers: { "x-request-id": requestId } });
    };

    let body: unknown;
    try {
      body = JSON.parse(await readBody(request));
    } catch (error) {
      if (error instanceof TooLargeError) return finish(413, { error: error.message, requestId }, "input_too_large");
      return finish(400, { error: "The body is not valid JSON.", requestId }, "invalid_json");
    }

    try {
      const input = parseRequest(body);
      Object.assign(fields, {
        hotelId: input.hotel.id,
        morningDate: input.morningDate,
        eventCount: input.events.length,
        proseChars: input.proseText.length,
      });

      const reading = input.proseText.trim() === "" ? null : await readProse(input.proseText);
      if (reading) Object.assign(fields, { modelMs: reading.modelMs, modelAttempts: reading.attempts, modelRetryReason: reading.retryReason, modelSecondRead: reading.secondRead, modelCached: reading.cached });

      const report = buildReport(input, reading?.nights ?? []);
      Object.assign(fields, {
        proseEntryCount: report.proseEntryCount,
        laterEntryCount: report.laterEntryCount,
        warnings: report.warnings.map(({ code }) => code),
        // Shows why each item is where it is, without guest text.
        items: report.handover.items.map(({ topic, state, priority, refs, flags }) => ({ topic, state, priority, refs, flagCount: flags.length })),
      });
      return finish(200, report.handover);
    } catch (error) {
      if (error instanceof InputError) {
        fields.problems = error.problems;
        return finish(400, { error: "Invalid input.", problems: error.problems, requestId }, "invalid_input");
      }
      if (error instanceof TooLargeError) return finish(413, { error: error.message, requestId }, "input_too_large");
      if (error instanceof ProseReadError) {
        Object.assign(fields, { modelMs: error.modelMs, modelAttempts: error.attempts });
        return finish(503, { error: "The night log could not be read. No handover was made. Please try again.", requestId }, error.reason);
      }
      // The message could contain input text, so log only the type and code location.
      if (error instanceof Error) {
        fields.errorName = error.name;
        fields.errorAt = error.stack?.split("\n").filter((line) => /^\s+at /.test(line)).slice(0, 5).map((line) => line.trim()) ?? [];
      }
      return finish(500, { error: "The handover could not be generated.", requestId }, "internal_error");
    }
  };
}
