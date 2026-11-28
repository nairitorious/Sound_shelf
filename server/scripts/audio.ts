import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

// eslint-disable-next-line @typescript-eslint/no-require-imports
const ffmpegPath = require('ffmpeg-static') as string | null;

const PENTATONIC_HZ = [220, 247, 277, 330, 370, 440, 494, 554];

export function getFfmpegPath(): string {
  if (!ffmpegPath) {
    throw new Error('ffmpeg-static binary path is unavailable on this platform');
  }
  return ffmpegPath;
}

export async function generateTrackAudio(trackIndex: number): Promise<{
  masterBuffer: Buffer;
  previewBuffer: Buffer;
}> {
  const bin = getFfmpegPath();
  const freq = PENTATONIC_HZ[trackIndex % PENTATONIC_HZ.length];
  const token = randomUUID();
  const tmpDir = os.tmpdir();
  const masterPath = path.join(tmpDir, `ss-master-${token}.mp3`);
  const previewPath = path.join(tmpDir, `ss-preview-${token}.mp3`);

  try {
    await execFileAsync(bin, [
      '-y',
      '-f',
      'lavfi',
      '-i',
      `sine=frequency=${freq}:duration=40`,
      '-af',
      'tremolo=f=4:d=0.4,afade=t=in:d=0.5,afade=t=out:st=39:d=1',
      '-ac',
      '1',
      '-b:a',
      '64k',
      masterPath,
    ]);

    await execFileAsync(bin, ['-y', '-i', masterPath, '-t', '30', '-c', 'copy', previewPath]);

    const [masterBuffer, previewBuffer] = await Promise.all([
      fs.readFile(masterPath),
      fs.readFile(previewPath),
    ]);

    return { masterBuffer, previewBuffer };
  } finally {
    await Promise.all([
      fs.rm(masterPath, { force: true }),
      fs.rm(previewPath, { force: true }),
    ]);
  }
}
