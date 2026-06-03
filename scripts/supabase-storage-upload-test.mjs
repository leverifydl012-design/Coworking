import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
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
const anon = env.VITE_SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const supabase = createClient(url, anon);
const body = new TextEncoder().encode('test file content');
const { data, error } = await supabase.storage.from('images').upload('debug/test-upload.txt', body, { upsert: true });
console.log('data', data);
console.log('error', error);
