import mongoose, { Schema, type SchemaDefinition } from "mongoose";
import {
  BACKGROUND_FITS,
  CLOCK_FORMATS,
  SPACER_UNITS,
  TILE_SIZES,
  WIDGET_REGIONS,
  WIDGET_TYPES,
} from "@shared/xenstart";
import { CARD_RADII, CLOCK_FONTS, CLOCK_WEIGHTS, TEXT_FONTS, TEXT_SCALES, TILE_SHAPES } from "@shared/xenstartStyle";

// The fields mirror XenStartConfig (shared/xenstart.ts); xenStartConfigSchema validates every write. A setting a document
// doesn't have yet is answered with its default (routes/xenstart/config.ts), so a new one needs no migration.

const group = (fields: SchemaDefinition) => ({ type: new Schema(fields, { _id: false }) });
const required = <T>(type: T) => ({ type, required: true }) as const;

const linkSchema = new Schema(
  {
    id: required(String),
    label: required(String),
    url: required(String),
    iconUrl: String,
    ownIcon: Boolean,
    slot: Number,
  },
  { _id: false },
);

/** The settings of every type of widget together. Which of them a widget has depends on its type (WidgetSettings). */
const widgetSchema = new Schema(
  {
    id: required(String),
    type: { type: String, enum: WIDGET_TYPES, required: true },
    title: String,
    // Spacer
    height: Number,
    unit: { type: String, enum: SPACER_UNITS },
    fill: Boolean,
    // Clock
    timeZone: String,
    format: { type: String, enum: CLOCK_FORMATS },
    seconds: Boolean,
    date: Boolean,
    size: Number,
    font: { type: String, enum: CLOCK_FONTS },
    weight: { type: Number, enum: CLOCK_WEIGHTS },
    // Search
    engine: String,
    newTab: Boolean,
    width: Number,
    wide: Boolean,
    // Quick links. Without the default, every other widget would get an empty list.
    items: { type: [linkSchema], default: undefined },
    columns: Number,
    rows: Number,
    tileSize: { type: String, enum: TILE_SIZES },
    labels: Boolean,
    shape: { type: String, enum: TILE_SHAPES },
  },
  { _id: false },
);

const xenStartSchema = new Schema({
  owner_id: { type: String, required: true, unique: true },
  revision: required(Number),
  layout: group(Object.fromEntries(WIDGET_REGIONS.map((region) => [region, { type: [widgetSchema], required: true }]))),
  engines: [new Schema({ id: required(String), name: required(String), url: required(String) }, { _id: false })],
  spacing: group({ gap: Number, sides: Number }),
  background: group({ url: String, fit: { type: String, enum: BACKGROUND_FITS }, dim: Number }),
  /** The uploaded image's FileRecord (utils/xenStartFiles.ts). */
  backgroundFile: { type: Schema.Types.ObjectId, ref: "FileRecord" },
  style: group({
    card: group({
      color: String,
      opacity: Number,
      blur: Boolean,
      border: Boolean,
      borderColor: String,
      radius: { type: String, enum: CARD_RADII },
    }),
    text: group({
      font: { type: String, enum: TEXT_FONTS },
      scale: { type: String, enum: TEXT_SCALES },
      color: String,
    }),
    accent: String,
  }),
});

export const XenStart = mongoose.model("XenStart", xenStartSchema);
