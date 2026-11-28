const PALETTES: [string, string][] = [
  ['#7c5cff', '#1f1b4d'],
  ['#ff5c8a', '#3b102f'],
  ['#14b8a6', '#0b2b33'],
  ['#f59e0b', '#422006'],
  ['#3b82f6', '#172554'],
  ['#ec4899', '#4a044e'],
  ['#10b981', '#064e3b'],
  ['#f97316', '#431407'],
  ['#8b5cf6', '#2e1065'],
  ['#06b6d4', '#083344'],
];

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getInitials(title: string): string {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'SS';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export function generateAlbumCoverSvg(
  albumIndex: number,
  title: string,
  artistName: string,
): string {
  const [c1, c2] = PALETTES[albumIndex % PALETTES.length];
  const initials = escapeXml(getInitials(title));
  const safeTitle = escapeXml(title);
  const safeArtist = escapeXml(artistName);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${c1}" />
      <stop offset="100%" stop-color="${c2}" />
    </linearGradient>
    <radialGradient id="glow" cx="30%" cy="25%" r="70%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.22" />
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect width="600" height="600" fill="url(#bg)" />
  <rect width="600" height="600" fill="url(#glow)" />
  <circle cx="300" cy="270" r="150" fill="none" stroke="#ffffff" stroke-opacity="0.18" stroke-width="2" />
  <circle cx="300" cy="270" r="110" fill="none" stroke="#ffffff" stroke-opacity="0.12" stroke-width="1.5" />
  <text x="300" y="305" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="140" font-weight="800" fill="#ffffff" letter-spacing="4">${initials}</text>
  <text x="300" y="490" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="28" font-weight="700" fill="#ffffff" fill-opacity="0.94">${safeTitle}</text>
  <text x="300" y="530" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="20" font-weight="500" fill="#ffffff" fill-opacity="0.75">${safeArtist}</text>
</svg>
`;
}
