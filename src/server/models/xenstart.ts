import mongoose, { Schema, type SchemaDefinition } from "mongoose";
import {
  BACKGROUND_FITS,
  CLOCK_FORMATS,
  REGION_ALIGNMENTS,
  REGION_HEIGHT_SHARES,
  WIDGET_REGIONS,
  WIDGET_TYPES,
  WIDGET_SIZES,
} from "@shared/xenstart";
import { CARD_RADII, CLOCK_FONTS, CLOCK_WEIGHTS, TEXT_FONTS, TEXT_SCALES, TILE_SHAPES } from "@shared/xenstartStyle";

// The fields mirror XenStartConfig (shared/xenstart.ts); xenStartConfigSchema validates every write. A group a document
// doesn't have yet is answered with its defaults (routes/xenstart/config.ts), so a new setting needs no migration.

const group = (fields: SchemaDefinition) => ({ type: new Schema(fields, { _id: false }) });
const required = <T>(type: T) => ({ type, required: true }) as const;

const regionStyleSchema = new Schema(
  {
    height: { type: Number, enum: REGION_HEIGHT_SHARES },
    alignment: { type: String, enum: REGION_ALIGNMENTS },
    paddingTop: Number,
  },
  { _id: false },
);

const xenStartSchema = new Schema({
  owner_id: { type: String, required: true, unique: true },
  revision: required(Number),
  layout: group(
    Object.fromEntries(
      WIDGET_REGIONS.map((region) => [region, { type: [String], enum: WIDGET_TYPES, required: true }]),
    ),
  ),
  regionStyles: {
    type: new Schema(Object.fromEntries(WIDGET_REGIONS.map((region) => [region, regionStyleSchema])), {
      _id: false,
      minimize: false,
    }),
  },
  search: group({
    engine: required(String),
    custom: [
      new Schema(
        { id: required(String), name: required(String), url: required(String), keyword: String },
        { _id: false },
      ),
    ],
    switcher: Boolean,
    keywords: Boolean,
    newTab: Boolean,
  }),
  links: group({
    items: [
      new Schema(
        { id: required(String), label: required(String), url: required(String), iconUrl: String, slot: Number },
        { _id: false },
      ),
    ],
    rows: Number,
    columns: Number,
    tileSize: { type: String, enum: WIDGET_SIZES },
  }),
  clock: group({
    format: { type: String, enum: CLOCK_FORMATS },
    size: { type: String, enum: WIDGET_SIZES },
    seconds: Boolean,
    date: Boolean,
  }),
  background: group({ url: String, fit: { type: String, enum: BACKGROUND_FITS }, dim: Number }),
  /** The uploaded image itself, apart from the settings so they can be read without it. */
  backgroundImage: {
    type: new Schema({ id: required(String), data: { type: Buffer, required: true } }, { _id: false }),
  },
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
    clock: group({ font: { type: String, enum: CLOCK_FONTS }, weight: { type: Number, enum: CLOCK_WEIGHTS } }),
    tiles: group({ labels: Boolean, shape: { type: String, enum: TILE_SHAPES } }),
  }),
});

export const XenStart = mongoose.model("XenStart", xenStartSchema);
