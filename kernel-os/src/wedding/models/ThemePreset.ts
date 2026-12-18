import { Schema, Document } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export interface IThemeTokens {
  background: string;
  surface: string;
  primary: string;
  accent: string;
  ink: string;
  mutedInk: string;
  motifAsset: string;
  headerBanner?: string;
}

export interface IThemePreset extends Document {
  presetKey: string;
  name: string;
  description: string;
  religionTag?: string;
  defaultCrest?: string;
  backdropWebpKey?: string;
  archFrameWebpKey?: string;
  crestWebpKey?: string;
  isSystem: boolean;
  isActive: boolean;
  ceremonySkins: {
    pre_wedding: IThemeTokens;
    haldi: IThemeTokens;
    mehendi: IThemeTokens;
    sangeet: IThemeTokens;
    pheras: IThemeTokens;
    reception: IThemeTokens;
    post_wedding: IThemeTokens;
  };
  createdAt: Date;
  updatedAt: Date;
}

const ThemeTokenSubSchema = new Schema<IThemeTokens>(
  {
    background: { type: String, required: true },
    surface: { type: String, required: true },
    primary: { type: String, required: true },
    accent: { type: String, required: true },
    ink: { type: String, required: true },
    mutedInk: { type: String, required: true },
    motifAsset: { type: String, required: true },
    headerBanner: { type: String },
  },
  { _id: false }
);

const ThemePresetSchema = new Schema<IThemePreset>(
  {
    presetKey: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true },
    description: { type: String, required: true },
    religionTag: { type: String, trim: true, default: '' },
    defaultCrest: { type: String, trim: true, default: '' },
    backdropWebpKey: { type: String, trim: true, default: '' },
    archFrameWebpKey: { type: String, trim: true, default: '' },
    crestWebpKey: { type: String, trim: true, default: '' },
    isSystem: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true, index: true },
    ceremonySkins: {
      pre_wedding: { type: ThemeTokenSubSchema, required: true },
      haldi: { type: ThemeTokenSubSchema, required: true },
      mehendi: { type: ThemeTokenSubSchema, required: true },
      sangeet: { type: ThemeTokenSubSchema, required: true },
      pheras: { type: ThemeTokenSubSchema, required: true },
      reception: { type: ThemeTokenSubSchema, required: true },
      post_wedding: { type: ThemeTokenSubSchema, required: true },
    },
  },
  { timestamps: true }
);

export default function getThemePresetModel() {
  return getWeddingModel<IThemePreset>('WeddingThemePreset', ThemePresetSchema, 'themePresets');
}
