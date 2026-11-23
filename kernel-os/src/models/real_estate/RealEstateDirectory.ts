import mongoose, { Schema, Document } from 'mongoose';

export type DirectoryScope = 'developer' | 'broker';
export type DirectoryCategory = 'Residential' | 'Corporate' | 'Agricultural';
export type DirectoryKind = 'project_root' | 'tower' | 'folder' | 'collection';

export interface IDirectorySharePolicy {
  isEnabled: boolean;
  shareSlug: string;
  hideSoldUnits: boolean;
  hideHeldUnits: boolean;
  hideExactPrice: boolean;
  hideCostSheet: boolean;
  hideLegalDocs: boolean;
  hideContactOwner: boolean;
  customTitle?: string;
  customSubtitle?: string;
  expiresAt?: Date | null;
  revokedAt?: Date | null;
}

export interface IRealEstateDirectory extends Document {
  tenantId: string;
  scope: DirectoryScope;
  name: string;
  slug: string;
  kind: DirectoryKind;
  category: DirectoryCategory;
  parentId?: string | null;
  projectId?: string | null;
  projectCode?: string | null;
  coverImage?: string;
  description?: string;
  linkedUnitIds?: string[];
  linkedPropertyIds?: string[];
  isPublicHidden: boolean;
  sharePolicy: IDirectorySharePolicy;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

const DirectorySharePolicySchema = new Schema<IDirectorySharePolicy>(
  {
    isEnabled: { type: Boolean, default: true },
    shareSlug: { type: String, required: true, trim: true },
    hideSoldUnits: { type: Boolean, default: true },
    hideHeldUnits: { type: Boolean, default: false },
    hideExactPrice: { type: Boolean, default: false },
    hideCostSheet: { type: Boolean, default: false },
    hideLegalDocs: { type: Boolean, default: false },
    hideContactOwner: { type: Boolean, default: false },
    customTitle: { type: String, trim: true },
    customSubtitle: { type: String, trim: true },
    expiresAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null }
  },
  { _id: false }
);

const RealEstateDirectorySchema = new Schema<IRealEstateDirectory>(
  {
    tenantId: { type: String, required: true, index: true },
    scope: { type: String, enum: ['developer', 'broker'], required: true, default: 'developer' },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, trim: true },
    kind: {
      type: String,
      enum: ['project_root', 'tower', 'folder', 'collection'],
      default: 'folder'
    },
    category: {
      type: String,
      enum: ['Residential', 'Corporate', 'Agricultural'],
      default: 'Residential'
    },
    parentId: { type: String, default: null },
    projectId: { type: String, default: null },
    projectCode: { type: String, default: null },
    coverImage: { type: String, trim: true },
    description: { type: String, trim: true },
    linkedUnitIds: [{ type: String }],
    linkedPropertyIds: [{ type: String }],
    isPublicHidden: { type: Boolean, default: false },
    sharePolicy: { type: DirectorySharePolicySchema, required: true },
    sortOrder: { type: Number, default: 0 }
  },
  { timestamps: true }
);

RealEstateDirectorySchema.index({ tenantId: 1, scope: 1, parentId: 1 });
RealEstateDirectorySchema.index({ 'sharePolicy.shareSlug': 1 }, { sparse: true });
RealEstateDirectorySchema.index({ tenantId: 1, projectId: 1 });

export default mongoose.models.RealEstateDirectory ||
  mongoose.model<IRealEstateDirectory>('RealEstateDirectory', RealEstateDirectorySchema);
