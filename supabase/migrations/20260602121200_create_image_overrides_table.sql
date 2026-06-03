-- Create a table for storing image override metadata.
-- This table tracks which override image is currently linked to each editable image id.

CREATE TABLE IF NOT EXISTS image_overrides (
  id text PRIMARY KEY,
  path text NOT NULL,
  url text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE image_overrides ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can select image overrides"
  ON image_overrides
  FOR SELECT
  TO anon
  USING (true);

CREATE POLICY "Anyone can upsert image overrides"
  ON image_overrides
  FOR INSERT
  TO anon
  WITH CHECK (true);

CREATE POLICY "Anyone can update image overrides"
  ON image_overrides
  FOR UPDATE
  TO anon
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Anyone can delete image overrides"
  ON image_overrides
  FOR DELETE
  TO anon
  USING (true);

-- Optional: update timestamp when row changes.
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_updated_at ON image_overrides;
CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON image_overrides
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();
