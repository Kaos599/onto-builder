import Papa from 'papaparse';
import type { SlotDefinition } from '../engine/schema';

export interface ParsedCsvDataset {
  headers: string[];
  rows: Record<string, string>[];
  errors: string[];
}

export function parseCsvText(rawText: string): ParsedCsvDataset {
  const cleaned = rawText.replace(/^\uFEFF/, '');
  const parsed = Papa.parse<Record<string, string>>(cleaned, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.trim(),
  });

  const headers = parsed.meta.fields ?? [];
  const errors = parsed.errors.map(
    (err) =>
      `Row ${err.row !== undefined ? err.row + 1 : '?'}: ${err.message}`
  );

  // Detect duplicate header columns
  const seen = new Set<string>();
  for (const h of headers) {
    const lower = h.toLowerCase();
    if (seen.has(lower)) {
      errors.push(`Duplicate CSV header "${h}"`);
    }
    seen.add(lower);
  }

  const rows = parsed.data.map((row) => {
    const out: Record<string, string> = {};
    for (const h of headers) {
      out[h] = (row[h] ?? '').trim();
    }
    return out;
  });

  return { headers, rows, errors };
}

export function inferColumnMapping(
  headers: string[],
  slots: SlotDefinition[]
): Record<string, string> {
  const mapping: Record<string, string> = {};
  const lowerHeaders = new Map(headers.map((h) => [h.toLowerCase(), h]));

  for (const slot of slots) {
    const byId = lowerHeaders.get(slot.id.toLowerCase());
    if (byId) {
      mapping[slot.id] = byId;
      continue;
    }
    const byLabel = lowerHeaders.get(slot.label.toLowerCase());
    if (byLabel) {
      mapping[slot.id] = byLabel;
    }
  }
  return mapping;
}
