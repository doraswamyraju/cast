import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { PlaylistItem } from './types';

function extensionForMime(mimeType: string, fallbackUrl: string): string {
  if (mimeType === 'image/jpeg') return '.jpg';
  if (mimeType === 'image/png') return '.png';
  if (mimeType === 'video/mp4') return '.mp4';
  const ext = path.extname(fallbackUrl.split('?')[0] ?? '').toLowerCase();
  return ext || '.bin';
}

async function computeSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

export class MediaCache {
  readonly cacheDir: string;

  constructor(userDataDir: string) {
    this.cacheDir = path.join(userDataDir, 'media-cache');
    fs.mkdirSync(this.cacheDir, { recursive: true });
  }

  getLocalFilePath(fileName: string): string {
    return path.join(this.cacheDir, path.basename(fileName));
  }

  private getCacheFileName(item: PlaylistItem): string {
    const ext = extensionForMime(item.mimeType, item.url);
    return `${item.creativeId}-${item.sha256.slice(0, 12)}${ext}`;
  }

  /**
   * Ensures all playlist media files are downloaded locally and verified by SHA-256.
   * Returns playable items with `localUrl: jci-media://<fileName>` plus list of newly downloaded items.
   */
  async syncPlaylistMedia(
    serverUrl: string,
    items: PlaylistItem[]
  ): Promise<{
    readyItems: PlaylistItem[];
    newlyDownloaded: PlaylistItem[];
  }> {
    const expectedFiles = new Set<string>();
    const readyItems: PlaylistItem[] = [];
    const newlyDownloaded: PlaylistItem[] = [];
    const seenDownloads = new Set<string>();

    for (const item of items) {
      const fileName = this.getCacheFileName(item);
      expectedFiles.add(fileName);
      const destPath = this.getLocalFilePath(fileName);

      let validOnDisk = false;
      if (fs.existsSync(destPath)) {
        try {
          const existingHash = await computeSha256(destPath);
          validOnDisk = existingHash === item.sha256;
        } catch {
          validOnDisk = false;
        }
      }

      if (!validOnDisk) {
        const remoteUrl = item.url.startsWith('http')
          ? item.url
          : `${serverUrl}${item.url.startsWith('/') ? '' : '/'}${item.url}`;

        const tmpPath = `${destPath}.tmp`;
        try {
          const res = await fetch(remoteUrl);
          if (!res.ok || !res.body) {
            throw new Error(`HTTP ${res.status} downloading ${remoteUrl}`);
          }
          const nodeStream = Readable.fromWeb(
            res.body as unknown as import('node:stream/web').ReadableStream
          );
          await pipeline(nodeStream, fs.createWriteStream(tmpPath));

          const downloadedHash = await computeSha256(tmpPath);
          if (downloadedHash !== item.sha256) {
            fs.rmSync(tmpPath, { force: true });
            throw new Error(
              `SHA-256 mismatch for ${item.title}: expected ${item.sha256}, got ${downloadedHash}`
            );
          }

          fs.renameSync(tmpPath, destPath);
          validOnDisk = true;

          if (!seenDownloads.has(item.creativeId)) {
            seenDownloads.add(item.creativeId);
            newlyDownloaded.push(item);
          }
        } catch (err) {
          fs.rmSync(tmpPath, { force: true });
          console.error('[cache] Failed to cache creative:', item.title, err);
        }
      }

      if (validOnDisk) {
        readyItems.push({
          ...item,
          localUrl: `jci-media://media/${encodeURIComponent(fileName)}`,
        });
      }
    }

    // Prune stale cached files no longer in the playlist
    try {
      const existing = fs.readdirSync(this.cacheDir);
      for (const file of existing) {
        if (!expectedFiles.has(file) && !file.endsWith('.tmp')) {
          fs.rmSync(path.join(this.cacheDir, file), { force: true });
        }
      }
    } catch {
      // Ignore cleanup errors
    }

    return { readyItems, newlyDownloaded };
  }

  /**
   * Filters a previously persisted playlist to only items actually present on local disk
   * (used for instant offline startup on reboot when broadband is temporarily down).
   */
  resolveCachedItems(items: PlaylistItem[]): PlaylistItem[] {
    const ready: PlaylistItem[] = [];
    for (const item of items) {
      const fileName = this.getCacheFileName(item);
      if (fs.existsSync(this.getLocalFilePath(fileName))) {
        ready.push({
          ...item,
          localUrl: `jci-media://media/${encodeURIComponent(fileName)}`,
        });
      }
    }
    return ready;
  }
}
