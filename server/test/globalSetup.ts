import { execSync } from 'node:child_process';
import path from 'node:path';
import dotenv from 'dotenv';

export default function globalSetup(): void {
  const serverDir = path.resolve(__dirname, '..');
  dotenv.config({ path: path.join(serverDir, '.env.test'), override: true });

  execSync('npx prisma db push --skip-generate --accept-data-loss', {
    cwd: serverDir,
    env: process.env,
    stdio: 'inherit',
  });
}
