import fs from 'node:fs';
import path from 'node:path';
const env = Object.fromEntries(
  fs
    .readFileSync(path.resolve(process.cwd(), '.env.local'), 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      const [key, ...rest] = line.split('=');
      return [key, rest.join('=')];
    })
);
const url = env.VITE_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
const key = env.SUPABASE_SERVICE_ROLE_KEY || env.VITE_SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const response = await fetch(`${url}/rest/v1/image_overrides`, {
  method: 'POST',
  headers: {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    Prefer: 'return=minimal',
  },
  body: JSON.stringify({
    id: 'test-123',
    path: 'debug/test-123.jpg',
    url: 'https://example.com/image.jpg',
  }),
});
console.log('status', response.status);
console.log(await response.text());
