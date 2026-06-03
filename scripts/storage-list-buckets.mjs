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
console.log('url', url);
console.log('key present', Boolean(key));
const r = await fetch(`${url.replace(/^https?:\/\//, 'https://')}/storage/v1/bucket`, {
  headers: {
    apikey: key,
    Authorization: `Bearer ${key}`,
  },
});
console.log('status', r.status);
console.log(await r.text());
