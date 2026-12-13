import { Router } from 'express';
import { DeviceStatus, PlaybackEventType } from '@prisma/client';
import { isDeviceOnline } from '../lib/playlist.js';
import { prisma } from '../lib/prisma.js';
import { isAdminRole, requireAuth } from '../middleware/auth.js';

export const reportsRouter = Router();

reportsRouter.get('/playback', requireAuth, async (req, res, next) => {
  try {
    const admin = isAdminRole(req.user!.roles);
    const days = Math.min(Math.max(Number(req.query.days ?? 30), 1), 365);
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const events = await prisma.playbackEvent.findMany({
      where: {
        occurredAt: { gte: since },
        ...(!admin
          ? {
              OR: [
                { campaign: { business: { ownerId: req.user!.id } } },
                { device: { business: { ownerId: req.user!.id } } },
              ],
            }
          : {}),
      },
      include: {
        campaign: {
          select: {
            id: true,
            name: true,
            business: { select: { name: true } },
            creative: { select: { title: true, type: true } },
          },
        },
        device: {
          select: {
            id: true,
            name: true,
            status: true,
            lastSeenAt: true,
            business: { select: { name: true, area: true } },
          },
        },
      },
    });

    const totals = {
      downloaded: 0,
      started: 0,
      completed: 0,
      totalPlaySeconds: 0,
    };

    const campaignMap = new Map<
      string,
      {
        campaignId: string;
        campaignName: string;
        businessName: string;
        creativeTitle: string;
        downloaded: number;
        started: number;
        completed: number;
        totalPlaySeconds: number;
      }
    >();

    const deviceMap = new Map<
      string,
      {
        deviceId: string;
        deviceName: string;
        businessName: string;
        area: string;
        isOnline: boolean;
        downloaded: number;
        started: number;
        completed: number;
        totalPlaySeconds: number;
      }
    >();

    for (const ev of events) {
      const playSec =
        ev.eventType === PlaybackEventType.COMPLETED ? (ev.durationPlayedSec ?? 0) : 0;

      if (ev.eventType === PlaybackEventType.DOWNLOADED) totals.downloaded++;
      if (ev.eventType === PlaybackEventType.STARTED) totals.started++;
      if (ev.eventType === PlaybackEventType.COMPLETED) {
        totals.completed++;
        totals.totalPlaySeconds += playSec;
      }

      // Per-campaign aggregation
      let campRow = campaignMap.get(ev.campaignId);
      if (!campRow) {
        campRow = {
          campaignId: ev.campaign.id,
          campaignName: ev.campaign.name,
          businessName: ev.campaign.business.name,
          creativeTitle: ev.campaign.creative.title,
          downloaded: 0,
          started: 0,
          completed: 0,
          totalPlaySeconds: 0,
        };
        campaignMap.set(ev.campaignId, campRow);
      }
      if (ev.eventType === PlaybackEventType.DOWNLOADED) campRow.downloaded++;
      if (ev.eventType === PlaybackEventType.STARTED) campRow.started++;
      if (ev.eventType === PlaybackEventType.COMPLETED) {
        campRow.completed++;
        campRow.totalPlaySeconds += playSec;
      }

      // Per-device aggregation
      let devRow = deviceMap.get(ev.deviceId);
      if (!devRow) {
        devRow = {
          deviceId: ev.device.id,
          deviceName: ev.device.name,
          businessName: ev.device.business.name,
          area: ev.device.business.area,
          isOnline:
            ev.device.status === DeviceStatus.ACTIVE &&
            isDeviceOnline(ev.device.lastSeenAt),
          downloaded: 0,
          started: 0,
          completed: 0,
          totalPlaySeconds: 0,
        };
        deviceMap.set(ev.deviceId, devRow);
      }
      if (ev.eventType === PlaybackEventType.DOWNLOADED) devRow.downloaded++;
      if (ev.eventType === PlaybackEventType.STARTED) devRow.started++;
      if (ev.eventType === PlaybackEventType.COMPLETED) {
        devRow.completed++;
        devRow.totalPlaySeconds += playSec;
      }
    }

    res.json({
      days,
      since: since.toISOString(),
      disclaimer:
        'Playback telemetry records media downloads, playback starts, and completed plays on display devices. These events do not independently verify human viewership.',
      totals,
      byCampaign: Array.from(campaignMap.values()).sort(
        (a, b) => b.completed - a.completed
      ),
      byDevice: Array.from(deviceMap.values()).sort(
        (a, b) => b.completed - a.completed
      ),
    });
  } catch (err) {
    next(err);
  }
});
