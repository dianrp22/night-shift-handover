"use client";

import { useEffect, useRef, useState } from "react";
import type { Handover, HandoverItem, Priority, State } from "@/lib/handover/types";
import type { SampleInput } from "@/lib/sample";

const GROUPS: { priority: Priority; title: string; short: string; hint: string }[] = [
  { priority: "act", title: "Act now", short: "Act now", hint: "Do these first." },
  { priority: "pending", title: "Pending", short: "Pending", hint: "Needs a decision or a follow-up." },
  { priority: "fyi", title: "For your information", short: "For info", hint: "No urgent action." },
];
const STATES: Record<State, string> = {
  still_open: "Still open from earlier",
  new_tonight: "New tonight",
  newly_resolved: "Resolved overnight",
  resolved_earlier: "Resolved earlier",
};
/** A little longer than the server's own limit of 90 seconds. */
const TIMEOUT_MS = 95_000;
const LONG_WARNING = 220;

type Outcome = { handover: Handover } | { error: string };

interface Props {
  sample: SampleInput;
  mornings: string[];
}

export function HandoverView({ sample, mornings }: Props) {
  // Each choice or retry is a new request object. A result counts only for its own request,
  // so an old result can never appear under a newly selected morning.
  const [request, setRequest] = useState(() => ({ morning: mornings[mornings.length - 1] }));
  const [done, setDone] = useState<{ request: object; outcome: Outcome } | null>(null);
  const results = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const abort = new AbortController();
    loadHandover(sample, request.morning, abort.signal).then((outcome) => {
      if (!abort.signal.aborted) setDone({ request, outcome });
    });
    return () => abort.abort();
  }, [sample, request]);

  const outcome = done?.request === request ? done.outcome : null;
  const retry = () => {
    setRequest({ morning: request.morning });
    // The button disappears, so move keyboard focus to the results.
    results.current?.focus();
  };

  return (
    <main>
      <header>
        <p className="hotel">{sample.hotel.name}</p>
        <h1>Night-shift handover</h1>
        <fieldset className="mornings">
          <legend>Choose a morning</legend>
          {mornings.map((morning) => (
            <label key={morning}>
              <input type="radio" name="morning" value={morning} checked={request.morning === morning} onChange={() => setRequest({ morning })} />
              <span>{formatShort(morning)}</span>
            </label>
          ))}
        </fieldset>
      </header>

      <div ref={results} tabIndex={-1} className="results" aria-busy={outcome === null}>
        <p role="status" className={outcome ? "visually-hidden" : "notice"}>
          {outcome === null && `Loading the handover for ${formatMorning(request.morning)}. This can take up to a minute.`}
          {outcome && "handover" in outcome && `Handover for ${formatMorning(request.morning)} loaded: ${outcome.handover.items.length} ${outcome.handover.items.length === 1 ? "item" : "items"}.`}
        </p>
        {outcome && "error" in outcome && (
          <div role="alert" className="notice failed">
            <h2>The handover for {formatMorning(request.morning)} could not be loaded</h2>
            <p>{outcome.error}</p>
            <p>This does not mean the night was quiet.</p>
            <button type="button" onClick={retry}>Retry</button>
          </div>
        )}
        {outcome && "handover" in outcome && <Results key={request.morning} handover={outcome.handover} />}
      </div>
    </main>
  );
}

function Results({ handover }: { handover: Handover }) {
  const groups = GROUPS.map((group) => ({ ...group, items: handover.items.filter(({ priority }) => priority === group.priority) }));
  return (
    <>
      <h2>Handover for {formatMorning(handover.morningDate)}</h2>
      <Warnings warnings={handover.warnings} />
      {handover.items.length === 0 ? (
        <p className="notice">There are no items to show. This does not mean the night was quiet.</p>
      ) : (
        <nav aria-label="Priorities">
          {groups.map(({ priority, short, items }) => (
            // Without a link target, this is only a count.
            <a key={priority} href={items.length > 0 ? `#${priority}` : undefined} className={priority}>
              <strong>{items.length}</strong> {short}
            </a>
          ))}
        </nav>
      )}
      {groups.filter(({ items }) => items.length > 0).map(({ priority, title, hint, items }) => (
        <section key={priority} id={priority} className={priority} aria-labelledby={`${priority}-title`}>
          <h3 id={`${priority}-title`}>
            {title} ({items.length})
          </h3>
          <p className="hint">{hint}</p>
          <ul className="items">
            {items.map((item) => (
              <Item key={item.refs.join() + item.title} item={item} sources={handover.sources} />
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

/** React inserts all log text as plain text, so HTML in a log is shown and never run. */
function Item({ item, sources }: { item: HandoverItem; sources: Handover["sources"] }) {
  return (
    <li className="item">
      <h4>{item.title}</h4>
      <p className="state">{STATES[item.state]}</p>
      {item.action && (
        <p className="action">
          <strong>Suggested:</strong> {item.action}
        </p>
      )}
      <p>{item.detail}</p>
      {item.flags.length > 0 && (
        <div className="flags">
          <strong>Please check</strong>
          <ul>
            {item.flags.map((flag) => (
              <li key={flag}>{flag}</li>
            ))}
          </ul>
        </div>
      )}
      <details>
        <summary>
          View source ({item.refs.length})<span className="visually-hidden"> for {item.title}</span>
        </summary>
        <dl>
          {item.refs.map((id) => (
            <div key={id}>
              <dt>{id}</dt>
              <dd>{sources[id]?.text ?? "The original text is missing."}</dd>
            </div>
          ))}
        </dl>
      </details>
    </li>
  );
}

/** Short warnings come first and stay visible. Long ones start with one sentence and open in full. */
function Warnings({ warnings }: { warnings: string[] }) {
  if (warnings.length === 0) return null;
  const isLong = (warning: string) => warning.length > LONG_WARNING;
  const short = warnings.filter((warning) => !isLong(warning));
  return (
    <section className="warnings" aria-labelledby="warnings-title">
      <h3 id="warnings-title">Warnings ({warnings.length})</h3>
      {short.length > 0 && (
        <ul>
          {short.map((warning, index) => (
            <li key={index}>{warning}</li>
          ))}
        </ul>
      )}
      {warnings.filter(isLong).map((warning, index) => (
        <details key={index}>
          <summary>{firstSentence(warning)} Show full text</summary>
          <p>{warning}</p>
        </details>
      ))}
    </section>
  );
}

function firstSentence(text: string): string {
  const end = text.search(/[.!?。！？](\s|$)/);
  return end === -1 || end > LONG_WARNING ? `${text.slice(0, 100)}…` : text.slice(0, end + 1);
}

/** "2026-05-30" becomes "Saturday 30 May 2026". */
function formatMorning(date: string): string {
  return new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${date}T00:00:00Z`))
    .replace(",", "");
}

/** "2026-05-30" becomes "Sat 30 May". */
function formatShort(date: string): string {
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })
    .format(new Date(`${date}T00:00:00Z`))
    .replace(",", "");
}

async function loadHandover(sample: SampleInput, morningDate: string, signal: AbortSignal): Promise<Outcome> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  try {
    const response = await fetch("/handover", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...sample, morningDate }),
      signal: AbortSignal.any([signal, timeout]),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      const message = typeof body?.error === "string" ? body.error : `The server answered with an error (${response.status}).`;
      return { error: typeof body?.requestId === "string" ? `${message} Request ID: ${body.requestId}` : message };
    }
    const isUsable = body?.morningDate === morningDate && Array.isArray(body.items) && Array.isArray(body.warnings) && body.sources;
    return isUsable ? { handover: body } : { error: "The server sent an answer that does not fit the selected morning." };
  } catch {
    return { error: timeout.aborted ? "The server took too long to answer." : "The server could not be reached. Check the connection." };
  }
}
