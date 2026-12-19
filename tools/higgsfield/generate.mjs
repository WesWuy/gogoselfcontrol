// Higgsfield generation wrapper for the GoGoSelfControl site.
// Usage:
//   node generate.mjs image "a prompt" [--ar 9:16] [--out ../../assets/hero.jpg]
//   node generate.mjs video "a prompt" --image https://url/in.jpg [--out ../../assets/clip.mp4]
//
// Credentials come from the repo-root .env (HF_API_KEY / HF_API_SECRET), which is gitignored.

import { higgsfield, config } from '@higgsfield/client/v2';
import { writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

// Load repo-root .env (Node 24+ has this built in — no dotenv dependency).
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

// --- tiny arg parser ---
const argv = process.argv.slice(2);
const mode = argv[0];
const prompt = argv[1];
const flag = (name, def) => {
  const i = argv.indexOf(`--${name}`);
  return i !== -1 && argv[i + 1] ? argv[i + 1] : def;
};

if (!['image', 'video'].includes(mode) || !prompt) {
  console.error('Usage: node generate.mjs <image|video> "<prompt>" [--ar 9:16] [--image <url>] [--out <path>]');
  process.exit(1);
}

async function download(url, out) {
  const abs = resolve(here, out);
  await mkdir(dirname(abs), { recursive: true });
  const res = await fetch(url);
  await writeFile(abs, Buffer.from(await res.arrayBuffer()));
  return abs;
}

try {
  let jobSet;
  if (mode === 'image') {
    jobSet = await higgsfield.subscribe('flux-pro/kontext/max/text-to-image', {
      input: { prompt, aspect_ratio: flag('ar', '16:9') },
      withPolling: true,
    });
  } else {
    const image = flag('image');
    if (!image) { console.error('video mode needs --image <url>'); process.exit(1); }
    jobSet = await higgsfield.subscribe('/v1/image2video/dop', {
      input: {
        model: 'dop-turbo',
        prompt,
        input_images: [{ type: 'image_url', image_url: image }],
      },
      withPolling: true,
    });
  }

  if (!jobSet.isCompleted) {
    console.error('Job did not complete:', JSON.stringify(jobSet, null, 2));
    process.exit(1);
  }

  const url = jobSet.jobs[0]?.results?.raw?.url;
  console.log('Result URL:', url);

  const out = flag('out');
  if (out && url) {
    const saved = await download(url, out);
    console.log('Saved to:', saved);
  }
} catch (err) {
  console.error('Generation failed:', err?.message || err);
  process.exit(1);
}
