/** The message is for the manager. Only the code is safe to log, because messages can quote guests. */
export interface Warning {
  code: string;
  message: string;
}

export const warn = (code: string, message: string): Warning => ({ code, message });
