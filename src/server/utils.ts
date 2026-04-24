import crypto from "node:crypto";

export function createId(prefix: string) {
  return `${prefix}_${crypto.randomUUID()}`;
}

export function nowIso() {
  return new Date().toISOString();
}

export function getPacificDateKey(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function parseJson<T>(value: string): T {
  return JSON.parse(value) as T;
}

export function stringifyJson(value: unknown) {
  return JSON.stringify(value);
}

export function average(numbers: number[]) {
  if (numbers.length === 0) {
    return 0;
  }
  return Number((numbers.reduce((sum, value) => sum + value, 0) / numbers.length).toFixed(2));
}
