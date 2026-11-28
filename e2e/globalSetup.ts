import { execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export default function globalSetup(): void {
  const rootDir = path.resolve(__dirname, '..');
  const fixturesDir = path.join(__dirname, 'fixtures');
  fs.mkdirSync(fixturesDir, { recursive: true });

  execSync('npm run db:seed', {
    cwd: rootDir,
    stdio: 'inherit',
  });

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ffmpegPath = require('ffmpeg-static') as string | null;
  if (!ffmpegPath) {
    throw new Error('ffmpeg-static binary missing for e2e fixtures');
  }

  const mp3Path = path.join(fixturesDir, 'tiny.mp3');
  execFileSync(ffmpegPath, [
    '-y',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=440:duration=3',
    '-ac',
    '1',
    '-b:a',
    '64k',
    mp3Path,
  ]);

  const svgPath = path.join(fixturesDir, 'cover.svg');
  fs.writeFileSync(
    svgPath,
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400">
  <rect width="400" height="400" fill="#7c5cff"/>
  <text x="200" y="215" text-anchor="middle" font-size="64" fill="#ffffff">E2E</text>
</svg>
`,
    'utf8',
  );
}
