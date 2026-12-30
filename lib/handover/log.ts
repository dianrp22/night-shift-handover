/** One JSON object per line. Pass only IDs, codes, and counts: never guest text or keys. */
export type LogFields = Record<string, string | number | boolean | null | object>;
export type Log = (level: "info" | "warn" | "error", event: string, fields: LogFields) => void;

export const jsonLog: Log = (level, event, fields) => {
  console[level](JSON.stringify({ time: new Date().toISOString(), level, event, ...fields }));
};
