/** Renders the PNG app icons from app/public/icon.svg.  npm run data:icons */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const pub = resolve(dirname(fileURLToPath(import.meta.url)), '../app/public');
const svg = readFileSync(resolve(pub, 'icon.svg'));

const plain = (size: number, file: string) => sharp(svg, { density: 300 }).resize(size, size).png().toFile(resolve(pub, file));

/** Maskable icons need the artwork inside the central 80%. */
const maskable = async (size: number, file: string) => {
  const inner = Math.round(size * 0.78);
  const art = await sharp(svg, { density: 300 }).resize(inner, inner).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: '#9b2c3a' } })
    .composite([{ input: art, gravity: 'centre' }]).png().toFile(resolve(pub, file));
};

await Promise.all([
  plain(192, 'icon-192.png'),
  plain(512, 'icon-512.png'),
  plain(180, 'apple-touch-icon.png'),
  maskable(512, 'icon-maskable-512.png'),
]);
console.log('icons written to app/public');
