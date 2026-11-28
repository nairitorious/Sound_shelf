import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

// eslint-disable-next-line @typescript-eslint/no-require-imports
const ffmpegPath = require('ffmpeg-static') as string | null;

export function getFfmpegBinary(): string {
  if (!ffmpegPath) {
    throw new Error('ffmpeg-static binary is not available on this platform');
  }
  return ffmpegPath;
}

export function parseFfmpegDurationSec(stderr: string): number {
  const match = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!match) {
    throw new Error('Could not determine audio duration from ffmpeg output');
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  return Math.max(1, Math.round(hours * 3600 + minutes * 60 + seconds));
}

export async function probeAndCutPreview(masterBuffer: Buffer): Promise<{
  previewBuffer: Buffer;
  durationSec: number;
}> {
  const bin = getFfmpegBinary();
  const token = randomUUID();
  const tmpDir = os.tmpdir();
  const masterPath = path.join(tmpDir, `ss-admin-master-${token}.mp3`);
  const previewPath = path.join(tmpDir, `ss-admin-preview-${token}.mp3`);

  try {
    await fs.writeFile(masterPath, new Uint8Array(masterBuffer));

    let probeStderr = '';
    try {
      await execFileAsync(bin, ['-i', masterPath]);
    } catch (err: unknown) {
      probeStderr = String((err as { stderr?: string }).stderr ?? '');
    }

    const durationSec = parseFfmpegDurationSec(probeStderr);

    await execFileAsync(bin, ['-y', '-i', masterPath, '-t', '30', '-c', 'copy', previewPath]);
    const previewBuffer = await fs.readFile(previewPath);
    return { previewBuffer, durationSec };
  } finally {
    await Promise.all([
      fs.rm(masterPath, { force: true }),
      fs.rm(previewPath, { force: true }),
    ]);
  }
}
