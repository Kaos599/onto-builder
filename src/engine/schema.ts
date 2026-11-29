import { z } from 'zod';
import { getLayerPlugin } from '../plugins/registry';

export const BlendModeSchema = z.enum([
  'source-over',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'color-dodge',
  'color-burn',
  'hard-light',
  'soft-light',
  'difference',
  'exclusion',
]);

export type BlendMode = z.infer<typeof BlendModeSchema>;

export const AnchorSchema = z.enum([
  'top-left',
  'top-center',
  'top-right',
  'center-left',
  'center',
  'center-right',
  'bottom-left',
  'bottom-center',
  'bottom-right',
]);

export type AnchorPoint = z.infer<typeof AnchorSchema>;

export const TransformSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  width: z.number().finite().positive(),
  height: z.number().finite().positive(),
});

export type LayerTransform = z.infer<typeof TransformSchema>;

export const ShadowSchema = z.object({
  offsetX: z.number().finite(),
  offsetY: z.number().finite(),
  blur: z.number().finite().min(0),
  color: z.string(),
});

export type LayerShadow = z.infer<typeof ShadowSchema>;

export const SlotDefinitionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  kind: z.enum(['image', 'text']),
  required: z.boolean().default(true),
});

export type SlotDefinition = z.infer<typeof SlotDefinitionSchema>;

export const ImageLayerPropsSchema = z.object({
  fit: z.enum(['contain', 'cover']).default('contain'),
  anchor: AnchorSchema.default('center'),
  trimTransparentBounds: z.boolean().default(true),
});

export type ImageLayerProps = z.infer<typeof ImageLayerPropsSchema>;

export const TextLayerPropsSchema = z.object({
  fontFamily: z.string().min(1).default('Instrument Serif'),
  fontSize: z.number().finite().min(6).max(400).default(72),
  fontWeight: z.number().int().min(100).max(900).default(400),
  color: z.string().min(1).default('#231F20'),
  align: z.enum(['left', 'center', 'right']).default('center'),
  lineHeight: z.number().finite().min(0.6).max(3.5).default(1.08),
  letterSpacing: z.number().finite().min(-10).max(40).default(-0.5),
  overflow: z.enum(['shrink-to-fit', 'wrap-clamp', 'clip']).default('shrink-to-fit'),
  minFontSize: z.number().finite().min(6).max(200).default(18),
  maxLines: z.number().int().min(1).max(40).optional(),
  staticText: z.string().default(''),
});

export type TextLayerProps = z.infer<typeof TextLayerPropsSchema>;

export const LayerRecordSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  name: z.string().min(1),
  slotId: z.string().min(1).optional(),
  visible: z.boolean().default(true),
  locked: z.boolean().default(false),
  transform: TransformSchema,
  opacity: z.number().finite().min(0).max(1).default(1),
  blendMode: BlendModeSchema.default('source-over'),
  borderRadius: z.number().finite().min(0).default(0),
  shadow: ShadowSchema.optional(),
  props: z.record(z.unknown()),
});

export type LayerRecord<TProps = Record<string, unknown>> = Omit<
  z.infer<typeof LayerRecordSchema>,
  'props'
> & {
  props: TProps;
};

export const CanvasBackgroundSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('solid'), color: z.string().min(1) }),
  z.object({ type: z.literal('transparent') }),
]);

export type CanvasBackground = z.infer<typeof CanvasBackgroundSchema>;

export const PresetDocSchema = z
  .object({
    schemaVersion: z.literal(1),
    id: z.string().min(1),
    name: z.string().min(1),
    canvas: z.object({
      width: z.number().int().min(64).max(4096),
      height: z.number().int().min(64).max(4096),
      background: CanvasBackgroundSchema,
    }),
    slots: z.array(SlotDefinitionSchema),
    layers: z.array(LayerRecordSchema),
  })
  .superRefine((doc, ctx) => {
    const slotMap = new Map<string, SlotDefinition>();
    for (const s of doc.slots) {
      if (slotMap.has(s.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate slot id "${s.id}"`,
          path: ['slots'],
        });
      }
      slotMap.set(s.id, s);
    }

    const layerIds = new Set<string>();
    doc.layers.forEach((layer, idx) => {
      if (layerIds.has(layer.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate layer id "${layer.id}"`,
          path: ['layers', idx, 'id'],
        });
      }
      layerIds.add(layer.id);

      const plugin = getLayerPlugin(layer.type);
      if (plugin) {
        const propsCheck = plugin.propsSchema.safeParse(layer.props);
        if (!propsCheck.success) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Invalid props for "${layer.name}" (${layer.type}): ${propsCheck.error.issues[0]?.message}`,
            path: ['layers', idx, 'props'],
          });
        }
      }

      if (layer.slotId) {
        const slot = slotMap.get(layer.slotId);
        if (!slot) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Layer "${layer.name}" references undeclared slotId "${layer.slotId}"`,
            path: ['layers', idx, 'slotId'],
          });
        } else if (plugin && plugin.slotKind && slot.kind !== plugin.slotKind) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Layer "${layer.name}" (${layer.type}) cannot bind to ${slot.kind} slot "${slot.id}"`,
            path: ['layers', idx, 'slotId'],
          });
        } else if (plugin && plugin.slotKind === null) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Layer "${layer.name}" (${layer.type}) does not support input slot binding`,
            path: ['layers', idx, 'slotId'],
          });
        }
      }
    });
  });

export type PresetDoc = z.infer<typeof PresetDocSchema>;

export function parsePreset(
  raw: unknown
): { ok: true; data: PresetDoc } | { ok: false; errors: string[] } {
  const res = PresetDocSchema.safeParse(raw);
  if (res.success) {
    return { ok: true, data: res.data };
  }
  return {
    ok: false,
    errors: res.error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`),
  };
}

export type ResolvedInputValue =
  | { kind: 'image'; assetKey: string; label?: string }
  | { kind: 'text'; value: string };

export type ResolvedInputs = Record<string, ResolvedInputValue>;

export interface RenderDiagnostic {
  level: 'warning' | 'error';
  code:
    | 'MISSING_INPUT'
    | 'ASSET_LOAD_FAILED'
    | 'FONT_FALLBACK'
    | 'TEXT_SHRUNK'
    | 'TEXT_CLAMPED'
    | 'INVALID_LAYER_PROPS'
    | 'UNKNOWN_LAYER_TYPE';
  layerId?: string;
  slotId?: string;
  message: string;
}

export function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
