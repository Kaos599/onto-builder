import { z } from 'zod';
import type { PresetDoc, RenderDiagnostic, SlotDefinition } from './schema';

// ---------------------------------------------------------------------------
// Input Validation Schemas
// ---------------------------------------------------------------------------

export const MAX_CSV_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_IMAGE_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_PRESET_JSON_BYTES = 2 * 1024 * 1024; // 2 MB

export const CsvFileMetaSchema = z.object({
  name: z
    .string()
    .min(1, 'Filename is required')
    .refine((n) => /\.csv$/i.test(n), 'File must have a .csv extension'),
  size: z
    .number()
    .int()
    .positive('CSV file is empty')
    .max(MAX_CSV_BYTES, 'CSV file exceeds 10 MB limit'),
});

export function validateCsvRawText(
  rawText: string
): { ok: true } | { ok: false; error: string } {
  if (!rawText || !rawText.trim()) {
    return { ok: false, error: 'CSV file is empty or whitespace-only.' };
  }
  if (rawText.includes('\u0000')) {
    return {
      ok: false,
      error: 'File appears to contain binary data rather than UTF-8 CSV text.',
    };
  }
  return { ok: true };
}

export const ImageFileMetaSchema = z.object({
  name: z.string().min(1, 'Image filename is required'),
  type: z
    .string()
    .refine(
      (t) =>
        t === '' ||
        ['image/png', 'image/jpeg', 'image/webp'].includes(t.toLowerCase()),
      'Unsupported image type (allowed: PNG, JPG, WebP)'
    ),
  size: z
    .number()
    .int()
    .positive('Image file is empty')
    .max(MAX_IMAGE_BYTES, 'Image file exceeds 25 MB limit'),
});

export const ParsedCsvDatasetSchema = z
  .object({
    headers: z
      .array(z.string().min(1, 'CSV contains an empty column header'))
      .min(1, 'CSV must have at least one column header'),
    rows: z
      .array(z.record(z.string(), z.string()))
      .min(1, 'CSV must contain at least one data row'),
    errors: z.array(z.string()),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    for (const h of data.headers) {
      const lower = h.toLowerCase();
      if (seen.has(lower)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate CSV header "${h}"`,
          path: ['headers'],
        });
      }
      seen.add(lower);
    }
  });

export function validateColumnMappingForSlots(
  columnMap: Record<string, string>,
  headers: string[],
  slots: SlotDefinition[]
): { ok: true } | { ok: false; errors: string[] } {
  const headerSet = new Set(headers);
  const errors: string[] = [];

  for (const slot of slots) {
    const mapped = columnMap[slot.id];
    if (slot.required && !mapped) {
      errors.push(`Required slot "${slot.id}" is not mapped to any CSV column.`);
    } else if (mapped && !headerSet.has(mapped)) {
      errors.push(
        `Slot "${slot.id}" is mapped to missing CSV column "${mapped}".`
      );
    }
  }

  return errors.length === 0 ? { ok: true } : { ok: false, errors };
}

export function validateRowInputs(
  values: Record<string, string>,
  slots: SlotDefinition[],
  registeredAssetKeys: Set<string>
): { ok: boolean; errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];

  for (const slot of slots) {
    const val = (values[slot.id] ?? '').trim();
    if (slot.required && !val) {
      errors.push(`Required ${slot.kind} slot "${slot.label}" is empty.`);
      continue;
    }
    if (slot.kind === 'image' && val && !registeredAssetKeys.has(val)) {
      warnings.push(
        `Image asset "${val}" for slot "${slot.label}" is not in the registered asset catalog.`
      );
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}

// ---------------------------------------------------------------------------
// Output Validation Schemas
// ---------------------------------------------------------------------------

export const RenderDiagnosticSchema = z.object({
  level: z.enum(['warning', 'error']),
  code: z.enum([
    'MISSING_INPUT',
    'ASSET_LOAD_FAILED',
    'FONT_FALLBACK',
    'TEXT_SHRUNK',
    'TEXT_CLAMPED',
    'INVALID_LAYER_PROPS',
    'UNKNOWN_LAYER_TYPE',
  ]),
  layerId: z.string().optional(),
  slotId: z.string().optional(),
  message: z.string().min(1),
});

export const RenderOutputSchema = z.object({
  sha256: z
    .string()
    .regex(/^[0-9a-f]{64}$/i, 'Render SHA-256 must be a 64-char hex digest'),
  durationMs: z.number().finite().min(0),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  diagnostics: z.array(RenderDiagnosticSchema),
  previewDataUrl: z
    .string()
    .refine(
      (u) => u.startsWith('data:image/'),
      'Preview must be a valid image data URL'
    )
    .optional(),
});

export const ExportFormatSchema = z.enum(['png', 'jpg', 'webp']);
export const ExportNamingSchema = z.enum([
  'row-title',
  'title-only',
  'campaign-row',
]);

export const ExportConfigSchema = z.object({
  format: ExportFormatSchema,
  naming: ExportNamingSchema,
  approvedCount: z.number().int().min(1, 'At least 1 approved row is required'),
});

export function validateRenderOutput(payload: {
  sha256: string;
  durationMs: number;
  preset: PresetDoc;
  diagnostics: RenderDiagnostic[];
  previewDataUrl?: string;
}): { ok: true } | { ok: false; error: string } {
  const res = RenderOutputSchema.safeParse({
    sha256: payload.sha256,
    durationMs: payload.durationMs,
    width: payload.preset.canvas.width,
    height: payload.preset.canvas.height,
    diagnostics: payload.diagnostics,
    previewDataUrl: payload.previewDataUrl,
  });
  if (!res.success) {
    return {
      ok: false,
      error: res.error.issues[0]?.message ?? 'Invalid render output',
    };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Download Validation & Safe Trigger
// ---------------------------------------------------------------------------

export const DownloadArtifactSchema = z.object({
  filename: z
    .string()
    .min(1, 'Download filename cannot be empty')
    .max(180, 'Download filename is too long')
    .refine(
      (f) => !/[\\/:*?"<>|]/.test(f) && !f.includes('..'),
      'Download filename contains invalid path characters'
    ),
  mimeType: z.enum([
    'image/png',
    'image/jpeg',
    'image/webp',
    'application/zip',
    'application/json',
    'text/csv',
  ]),
  byteSize: z.number().int().positive('Download payload is 0 bytes'),
});

export const CsvOutputRowSchema = z.object({
  row_number: z.number().int().positive(),
  output_filename: z.string().min(1),
  format: ExportFormatSchema,
  byte_size: z.number().int().positive(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/i),
  computed_font_size: z.number().positive(),
  status: z.enum(['approved']),
});

export type CsvOutputRow = z.infer<typeof CsvOutputRowSchema>;

export const CsvOutputDatasetSchema = z
  .array(CsvOutputRowSchema)
  .min(1, 'Export report must contain at least one exported row');

export function buildValidatedOutputCsv(
  rows: CsvOutputRow[]
): { ok: true; csvText: string } | { ok: false; error: string } {
  const check = CsvOutputDatasetSchema.safeParse(rows);
  if (!check.success) {
    return {
      ok: false,
      error: check.error.issues[0]?.message ?? 'Invalid CSV output schema',
    };
  }
  const escapeCell = (val: string | number): string => {
    const s = String(val);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = [
    'row_number',
    'output_filename',
    'format',
    'byte_size',
    'sha256',
    'computed_font_size',
    'status',
  ].join(',');
  const lines = check.data.map((r) =>
    [
      r.row_number,
      r.output_filename,
      r.format,
      r.byte_size,
      r.sha256,
      r.computed_font_size,
      r.status,
    ]
      .map(escapeCell)
      .join(',')
  );
  return { ok: true, csvText: `${header}\n${lines.join('\n')}\n` };
}

export function validateZipBytes(
  zipBytes: Uint8Array
): { ok: true } | { ok: false; error: string } {
  if (!(zipBytes instanceof Uint8Array) || zipBytes.byteLength < 22) {
    return { ok: false, error: 'Generated ZIP archive is empty or truncated.' };
  }
  // Standard ZIP local file header or EOCD starts with 'PK' (0x50, 0x4B)
  if (zipBytes[0] !== 0x50 || zipBytes[1] !== 0x4b) {
    return { ok: false, error: 'Generated ZIP archive failed PK header check.' };
  }
  return { ok: true };
}

export function validateAndTriggerDownload(
  blob: Blob,
  filename: string,
  expectedMimeType: z.infer<typeof DownloadArtifactSchema>['mimeType']
): { ok: true; filename: string; byteSize: number } | { ok: false; error: string } {
  if (!(blob instanceof Blob)) {
    return { ok: false, error: 'Download payload is not a valid Blob.' };
  }

  const check = DownloadArtifactSchema.safeParse({
    filename,
    mimeType: expectedMimeType,
    byteSize: blob.size,
  });

  if (!check.success) {
    return {
      ok: false,
      error: check.error.issues[0]?.message ?? 'Download validation failed.',
    };
  }

  if (blob.type && blob.type !== expectedMimeType) {
    return {
      ok: false,
      error: `MIME mismatch: expected "${expectedMimeType}", got "${blob.type}".`,
    };
  }

  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    a.click();
  } finally {
    URL.revokeObjectURL(url);
  }

  return { ok: true, filename, byteSize: blob.size };
}
