# Supabase Setup for Leverify Coworking

This project is configured to connect to Supabase using the values in `.env.local`.

## Required resources

1. Storage bucket
   - Name: `images`
   - Public: yes

2. Database table
   - Name: `image_overrides`
   - Schema:
     ```sql
     create table if not exists image_overrides (
       id text primary key,
       path text not null,
       url text not null,
       created_at timestamptz not null default now(),
       updated_at timestamptz not null default now()
     );
     ```

## Environment variables

Add the following to `.env.local`:

```env
VITE_SUPABASE_URL=https://nbtotsrcbcvfwfkvcfjf.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_3cvyFIFYoPKKIgche39Prg_MlF4yl1Q
```

The app also supports the `NEXT_PUBLIC_*` names for compatibility.

## Verify the connection

Run:

```bash
npm run supabase:verify
```

This will check:
- whether your Supabase project responds
- whether the `images` bucket exists
- whether the `image_overrides` table exists

## Apply required policies

Run the SQL in `supabase/policies.sql` in the Supabase SQL editor to allow uploads and metadata writes.

## If the app still shows nothing

- Open the admin UI
- upload an image
- then check Supabase Storage and `image_overrides`

If the bucket or table is missing, create them in the Supabase dashboard first.
