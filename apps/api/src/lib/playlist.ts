import crypto from 'node:crypto';
import {
  CampaignStatus,
  CampaignTargetMode,
  CreativeStatus,
  type CreativeType,
} from '@prisma/client';
import { prisma } from './prisma.js';

const PAIRING_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ONLINE_THRESHOLD_MS = 90 * 1000;

export function generatePairingCode(length = 6): string {
  const bytes = crypto.randomBytes(length);
  let code = '';
  for (let i = 0; i < length; i++) {
    code += PAIRING_ALPHABET[bytes[i] % PAIRING_ALPHABET.length];
  }
  return code;
}

export function getPairingCodeExpiry(hours = 24): Date {
  const d = new Date();
  d.setHours(d.getHours() + hours);
  return d;
}

export function isDeviceOnline(lastSeenAt: Date | null): boolean {
  if (!lastSeenAt) return false;
  return Date.now() - lastSeenAt.getTime() <= ONLINE_THRESHOLD_MS;
}

export interface PlaylistItem {
  slotIndex: number;
  campaignId: string;
  campaignName: string;
  creativeId: string;
  title: string;
  type: CreativeType;
  mimeType: string;
  url: string;
  sha256: string;
  fileSizeBytes: number;
  durationSec: number;
  priority: number;
  businessName: string;
}

export interface ComputedPlaylist {
  playlistVersion: string;
  generatedAt: string;
  pollIntervalSec: number;
  itemCount: number;
  totalLoopDurationSec: number;
  items: PlaylistItem[];
}

export async function buildDevicePlaylist(
  deviceId: string
): Promise<ComputedPlaylist> {
  const device = await prisma.displayDevice.findUnique({
    where: { id: deviceId },
    include: {
      business: {
        select: {
          id: true,
          name: true,
          area: true,
          city: true,
          categoryId: true,
        },
      },
    },
  });

  if (!device) {
    return {
      playlistVersion: 'empty',
      generatedAt: new Date().toISOString(),
      pollIntervalSec: 30,
      itemCount: 0,
      totalLoopDurationSec: 0,
      items: [],
    };
  }

  const now = new Date();
  const activeCampaigns = await prisma.campaign.findMany({
    where: {
      status: CampaignStatus.ACTIVE,
      startDate: { lte: now },
      endDate: { gte: now },
      creative: {
        status: CreativeStatus.APPROVED,
      },
    },
    orderBy: [{ createdAt: 'asc' }],
    include: {
      business: { select: { name: true } },
      creative: {
        select: {
          id: true,
          title: true,
          type: true,
          mimeType: true,
          publicUrl: true,
          sha256: true,
          fileSizeBytes: true,
        },
      },
    },
  });

  const deviceArea = device.business.area.trim().toLowerCase();

  const matched = activeCampaigns.filter((campaign) => {
    switch (campaign.targetMode) {
      case CampaignTargetMode.ALL:
        return true;
      case CampaignTargetMode.AREAS:
        return campaign.targetAreas.some(
          (area) => area.trim().toLowerCase() === deviceArea
        );
      case CampaignTargetMode.CATEGORIES:
        return (
          Boolean(device.business.categoryId) &&
          campaign.targetCategoryIds.includes(device.business.categoryId!)
        );
      case CampaignTargetMode.BUSINESSES:
        return campaign.targetBusinessIds.includes(device.businessId);
      case CampaignTargetMode.DEVICES:
        return campaign.targetDeviceIds.includes(device.id);
      default:
        return false;
    }
  });

  // Round-robin fair interleaving by priority (capped at 5 passes so no single ad monopolizes)
  const maxPass = Math.min(
    Math.max(...matched.map((c) => Math.max(1, c.priority)), 0),
    5
  );

  const items: PlaylistItem[] = [];
  for (let pass = 1; pass <= maxPass; pass++) {
    for (const campaign of matched) {
      const weight = Math.min(Math.max(1, campaign.priority), 5);
      if (pass <= weight) {
        items.push({
          slotIndex: items.length,
          campaignId: campaign.id,
          campaignName: campaign.name,
          creativeId: campaign.creative.id,
          title: campaign.creative.title,
          type: campaign.creative.type,
          mimeType: campaign.creative.mimeType,
          url: campaign.creative.publicUrl,
          sha256: campaign.creative.sha256,
          fileSizeBytes: campaign.creative.fileSizeBytes,
          durationSec: campaign.displayDurationSec,
          priority: campaign.priority,
          businessName: campaign.business.name,
        });
      }
    }
  }

  const versionSeed = items
    .map(
      (i) => `${i.campaignId}:${i.creativeId}:${i.sha256}:${i.durationSec}:${i.priority}`
    )
    .join('|');

  const playlistVersion = crypto
    .createHash('sha256')
    .update(versionSeed || 'empty')
    .digest('hex')
    .slice(0, 16);

  const totalLoopDurationSec = items.reduce((sum, i) => sum + i.durationSec, 0);

  return {
    playlistVersion,
    generatedAt: now.toISOString(),
    pollIntervalSec: 30,
    itemCount: items.length,
    totalLoopDurationSec,
    items,
  };
}
