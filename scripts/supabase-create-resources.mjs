import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const envFile = resolve(__dirname, "../.env.local");

try {
  const raw = await readFile(envFile, "utf8");
  raw.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) return;
    const [key, ...rest] = trimmed.split("=");
    const value = rest.join("=");
    if (key && value && process.env[key] === undefined) {
      process.env[key] = value;
    }
  });
} catch (error) {
  console.error("Failed to load .env.local", error);
}

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("Missing Supabase env vars");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

console.log("Attempting to create bucket 'images'...");
const { data, error } = await supabase.storage.createBucket("images", { public: true });
if (error) {
  console.error("Bucket creation failed:", error.message || error);
} else {
  console.log("Bucket created:", data);
}

console.log("Checking existing buckets...");
const { data: buckets, error: listError } = await supabase.storage.listBuckets();
if (listError) {
  console.error("Bucket list failed:", listError.message || listError);
} else {
  console.log("Buckets:", buckets.map((b) => b.name).join(", ") || "(none)");
}

console.log("Attempting to create image_overrides table via REST may not be allowed with anon key.");
console.log("If this fails, you will need to create the table manually in Supabase SQL editor.");
try {
  const sql = `create table if not exists image_overrides (
    id text primary key,
    path text not null,
    url text not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  );`;
  const response = await fetch(`${supabaseUrl}/rest/v1/rpc`, {
    method: "POST",
    headers: {
      apikey: supabaseKey,
      Authorization: `Bearer ${supabaseKey}`,
      "Content-Type": "application/sql",
    },
    body: sql,
  });
  const text = await response.text();
  console.log("SQL execution response status:", response.status);
  console.log(text);
} catch (err) {
  console.error("SQL execution attempt failed:", err);
}
