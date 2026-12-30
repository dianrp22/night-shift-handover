import { readFileSync } from "node:fs";
import type { Handover } from "@/lib/handover/types";
import { SAMPLE_PROSE } from "./sample-prose";

export const readProjectFile = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

export interface Row {
  refs: string;
  priority: string;
  state: string;
}

/** Reads the reviewed table, so the document stays the single source of truth. */
export function expectedRows(day: string): Row[] {
  const section = readProjectFile("docs/expected-results.md").split(`## Morning of ${day} May 2026`)[1].split("\n## ")[0];
  return section
    .split("\n")
    .filter((line) => /\| (act|pending|fyi) \|/.test(line))
    .map((line) => {
      const [, , priority, state, refs] = line.split("|").map((cell) => cell.trim());
      return { refs: refs.split(", ").sort().join(", "), priority, state };
    });
}

/** Turns generated IDs into the labels of the document, by comparing the original words. */
export function actualRows(handover: Handover): Row[] {
  const label = (id: string): string => {
    if (id.startsWith("evt_")) return id.replace("evt_", "");
    const text = handover.sources[id].text;
    const match = Object.entries(SAMPLE_PROSE).find(([, { excerpt }]) => excerpt.includes(text) || text.includes(excerpt.slice(0, 40)));
    return match?.[0] ?? `unknown(${text.slice(0, 40)})`;
  };
  return handover.items.map(({ refs, priority, state }) => ({ refs: refs.map(label).sort().join(", "), priority, state }));
}

export function differences(expected: Row[], actual: Row[]): string[] {
  const show = ({ refs, priority, state }: Row) => `${refs} | ${priority} | ${state}`;
  const [want, got] = [expected.map(show), actual.map(show)];
  return [
    ...want.filter((row) => !got.includes(row)).map((row) => `missing: ${row}`),
    ...got.filter((row, index) => !want.includes(row) || got.indexOf(row) !== index).map((row) => `extra:   ${row}`),
  ];
}
