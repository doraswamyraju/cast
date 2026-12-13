export type UserRole = 'SUPER_ADMIN' | 'ADMIN' | 'ADVERTISER' | 'DISPLAY_PARTNER';
export type UserStatus = 'ACTIVE' | 'SUSPENDED';
export type CreativeType = 'IMAGE' | 'VIDEO';
export type CreativeStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type CampaignTargetMode = 'ALL' | 'AREAS' | 'CATEGORIES' | 'BUSINESSES';
export type CampaignStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'ACTIVE'
  | 'PAUSED'
  | 'COMPLETED'
  | 'REJECTED';

export interface User {
  id: string;
  email: string;
  phone: string | null;
  fullName: string;
  externalMemberId: string | null;
  roles: UserRole[];
  status: UserStatus;
  lastLoginAt: string | null;
  createdAt: string;
  businessCount?: number;
  _count?: {
    businesses: number;
  };
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isActive: boolean;
  _count?: {
    businesses: number;
  };
}

export interface Business {
  id: string;
  ownerId: string;
  categoryId: string | null;
  name: string;
  area: string;
  city: string;
  address: string | null;
  contactPhone: string | null;
  isDisplayPartner: boolean;
  isActive: boolean;
  createdAt: string;
  category: { id: string; name: string; slug: string } | null;
  owner: { id: string; fullName: string; email: string; phone: string | null };
}

export interface Creative {
  id: string;
  businessId: string;
  uploadedById: string;
  title: string;
  type: CreativeType;
  mimeType: string;
  originalName: string;
  storedFileName: string;
  publicUrl: string;
  fileSizeBytes: number;
  sha256: string;
  defaultDurationSec: number;
  status: CreativeStatus;
  rejectionReason: string | null;
  reviewedAt: string | null;
  createdAt: string;
  business: { id: string; name: string; area: string; ownerId: string };
  uploadedBy: { id: string; fullName: string; email: string };
  reviewedBy: { id: string; fullName: string; email: string } | null;
  _count?: { campaigns: number };
}

export interface Campaign {
  id: string;
  businessId: string;
  creativeId: string;
  name: string;
  startDate: string;
  endDate: string;
  displayDurationSec: number;
  priority: number;
  targetMode: CampaignTargetMode;
  targetAreas: string[];
  targetCategoryIds: string[];
  targetBusinessIds: string[];
  status: CampaignStatus;
  notes: string | null;
  rejectionReason: string | null;
  approvedAt: string | null;
  createdAt: string;
  business: { id: string; name: string; area: string; ownerId: string };
  creative: {
    id: string;
    title: string;
    type: CreativeType;
    publicUrl: string;
    status: CreativeStatus;
    defaultDurationSec: number;
  };
  createdBy: { id: string; fullName: string; email: string };
  approvedBy: { id: string; fullName: string; email: string } | null;
}

export interface TargetingOptions {
  areas: string[];
  categories: { id: string; name: string; slug: string }[];
  displayPartners: {
    id: string;
    name: string;
    area: string;
    city: string;
    category: { id: string; name: string } | null;
  }[];
}

export interface AuditLog {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
  actor: { id: string; fullName: string; email: string } | null;
}

export interface HealthInfo {
  status: string;
  service: string;
  version: string;
  environment: string;
  port: number;
  database: 'connected' | 'disconnected';
  uptimeSeconds: number;
  startedAt: string;
  timestamp: string;
}

export interface AdminOverview {
  stats: {
    totalUsers: number;
    activeUsers: number;
    totalBusinesses: number;
    displayPartnerBusinesses: number;
    activeCategories: number;
    pendingCreatives: number;
    approvedCreatives: number;
    activeCampaigns: number;
    pendingCampaigns: number;
  };
  recentLogs: AuditLog[];
}
