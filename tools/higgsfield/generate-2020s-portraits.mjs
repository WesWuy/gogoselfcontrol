// Batch generator for the six "2020s: The Game" character portraits.
// Drops square portrait PNGs into the 2020s repo's art assets so the
// portrait-frame slots (art-system.js / art-direction.html) light up.
//
// Usage:
//   node generate-2020s-portraits.mjs            # generate all six
//   node generate-2020s-portraits.mjs prepper    # generate one (by slug)
//
// Credentials come from the repo-root .env (HF_API_KEY / HF_API_SECRET).
// Requires Higgsfield account credits — generation fails with
// "Not enough credits" when the balance is empty.

import { higgsfield, config } from '@higgsfield/client/v2';
import { writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

try {
  process.loadEnvFile(resolve(here, '../../.env'));
} catch {
  /* env may already be set in the shell; fall through */
}

const KEY = process.env.HF_API_KEY;
const SECRET = process.env.HF_API_SECRET;
if (!KEY || !SECRET) {
  console.error('Missing HF_API_KEY / HF_API_SECRET. Check ../../.env');
  process.exit(1);
}
config({ credentials: `${KEY}:${SECRET}` });

// Where the 2020s game keeps its art (sibling repo under the user home).
const OUT_DIR = resolve(here, '../../../2020s/docs/assets/art');

// Shared visual language, lifted from docs/art-direction.html.
const FORMULA =
  'Comic-book character portrait, head and shoulders, centered, square composition. ' +
  'Satirical retro-futurist news broadcast meets comic-book apocalypse, bold halftone shading, ' +
  'dramatic neon broadcast lighting, cinematic composition, exaggerated but not grotesque ' +
  'character design, high contrast, strong readable silhouette, dark humor.';

const PORTRAITS = [
  { slug: 'crypto-bro',    prompt: 'Character: a Crypto Bro. Neon finance cult energy, too-confident smirk, candlestick graph reflections in mirrored sunglasses, hoodie and gold chain, bullish in a burning room.' },
  { slug: 'prepper',       prompt: 'Character: a Prepper / bunker prophet. Canned goods and a hand radio, tactical calm, gas mask pushed up on the forehead, accidentally right about the wrong details.' },
  { slug: 'influencer',    prompt: 'Character: an Influencer. Ring-light halo aura, crisis content, perfect rehearsed expression, phone on a tripod, a collapsing background behind the perfect framing.' },
  { slug: 'bureaucrat',    prompt: 'Character: a Bureaucrat. Clipboard held like a shield, stacks of forms and rubber stamps, cold fluorescent institutional lighting, apocalypse by committee, dead-eyed composure.' },
  { slug: 'wellness-guru', prompt: 'Character: a Wellness Guru. Soft glow, serene nervous-system calm, cosmic self-help marketing aura, linen and crystals, perfect serenity surrounded by off-screen chaos.' },
  { slug: 'podcaster',     prompt: 'Character: a Podcaster. Dim studio bunker, large boom microphone, headphones, a conspiracy corkboard with red string in the background, intense three-hour-monologue face.' },
];

async function download(url, absPath) {
  await mkdir(dirname(absPath), { recursive: true });
  const res = await fetch(url);
  await writeFile(absPath, Buffer.from(await res.arrayBuffer()));
  return absPath;
}

async function generateOne({ slug, prompt }) {
  const out = resolve(OUT_DIR, `portrait-${slug}.png`);
  process.stdout.write(`\n→ ${slug} ... `);
  const jobSet = await higgsfield.subscribe('flux-pro/kontext/max/text-to-image', {
    input: { prompt: `${FORMULA} ${prompt}`, aspect_ratio: '1:1' },
    withPolling: true,
  });
  if (!jobSet.isCompleted) {
    throw new Error(`job did not complete: ${JSON.stringify(jobSet)}`);
  }
  const url = jobSet.jobs[0]?.results?.raw?.url;
  if (!url) throw new Error('no result url');
  await download(url, out);
  console.log(`saved ${out}`);
}

const only = process.argv[2];
const targets = only ? PORTRAITS.filter((p) => p.slug === only) : PORTRAITS;
if (only && targets.length === 0) {
  console.error(`Unknown portrait slug "${only}". Known: ${PORTRAITS.map((p) => p.slug).join(', ')}`);
  process.exit(1);
}

let failed = 0;
for (const portrait of targets) {
  try {
    await generateOne(portrait);
  } catch (err) {
    failed++;
    console.error(`failed: ${err?.message || err}`);
  }
}
console.log(`\nDone. ${targets.length - failed}/${targets.length} generated.`);
process.exit(failed ? 1 : 0);
