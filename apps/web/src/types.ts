export type UserRole = 'SUPER_ADMIN' | 'ADMIN' | 'ADVERTISER' | 'DISPLAY_PARTNER';
export type UserStatus = 'ACTIVE' | 'SUSPENDED';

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
  };
  recentLogs: AuditLog[];
}
