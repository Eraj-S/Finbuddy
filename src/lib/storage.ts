"use client";
import type { Overrides } from "./types";
import type { StatementFile } from "./analyze";

/**
 * Browser-only storage. Statements and category choices never leave the device unless the user
 * presses a "Claude" button. Swap this module for an API client when accounts arrive.
 */
const KEYS = { overrides: "fb-overrides", files: "fb-files-v1" };

function get<T>(k: string, d: T): T {
  try {
    const v = localStorage.getItem(k);
    return v == null ? d : (JSON.parse(v) as T);
  } catch {
    return d;
  }
}
function set(k: string, v: unknown) {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* storage full or blocked: keep working in memory */
  }
}

export const loadOverrides = () => get<Overrides>(KEYS.overrides, {});
export const saveOverrides = (o: Overrides) => set(KEYS.overrides, o);
export const loadFiles = () => get<StatementFile[]>(KEYS.files, []);
export const saveFiles = (f: StatementFile[]) => set(KEYS.files, f.filter((x) => x.parsed).map(({ id, name, parsed }) => ({ id, name, parsed })));
