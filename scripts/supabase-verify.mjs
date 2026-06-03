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
} catch (err) {
  // ignore missing file; env vars may be set externally
}

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("Missing Supabase environment variables.");
  console.error("Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local.");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

console.log("Supabase URL:", supabaseUrl);
console.log("Verifying project connectivity...");

async function verify() {
  const { data: buckets, error: bucketError } = await supabase.storage.listBuckets();
  if (bucketError) {
    console.error("Storage bucket check failed:", bucketError.message || bucketError);
  } else {
    const names = buckets?.map((bucket) => bucket.name).join(", ") || "(none)";
    console.log("Storage buckets:", names);
  }

  const { data: rows, error: tableError } = await supabase.from("image_overrides").select("id").limit(1);
  if (tableError) {
    console.error("Table check failed for image_overrides:", tableError.message || tableError);
  } else {
    console.log(`image_overrides table exists, row count returned: ${rows?.length ?? 0}`);
  }

  const listBucket = await supabase.storage.from("images").list("");
  if (listBucket.error) {
    console.error("Bucket 'images' list check failed:", listBucket.error.message || listBucket.error);
  } else {
    console.log("images bucket contents:", listBucket.data.map((file) => file.name).join(", ") || "(empty)");
  }
}

verify().catch((err) => {
  console.error("Unexpected verification error:", err);
  process.exit(1);
});
