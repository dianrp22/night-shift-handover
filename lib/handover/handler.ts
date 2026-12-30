import { buildHandover } from "./build";
import { InputError, parseRequest } from "./input";
import type { HandoverRequest, ProseEntry } from "./types";

export type ReadProse = (request: HandoverRequest) => Promise<ProseEntry[]>;

export class ProseReadError extends Error {}

/** The prose reader is passed in, so tests never call a model. */
export function createHandler(readProse: ReadProse) {
  return async function POST(request: Request): Promise<Response> {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: "The body is not valid JSON." }, { status: 400 });
    }
    try {
      const input = parseRequest(body);
      const prose = input.proseText.trim() === "" ? [] : await readProse(input);
      return Response.json(buildHandover(input, prose));
    } catch (error) {
      if (error instanceof InputError) {
        return Response.json({ error: "Invalid input.", problems: error.problems }, { status: 400 });
      }
      if (error instanceof ProseReadError) {
        return Response.json({ error: "The night log could not be read. No handover was made." }, { status: 503 });
      }
      return Response.json({ error: "The handover could not be generated." }, { status: 500 });
    }
  };
}
