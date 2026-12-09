ALTER TABLE public.locations ADD COLUMN IF NOT EXISTS accuracy double precision;
CREATE TABLE public.friend_notes (
  owner uuid NOT NULL DEFAULT auth.uid(),
  friend_id uuid NOT NULL,
  note text NOT NULL CHECK (char_length(note) <= 60),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner, friend_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.friend_notes TO authenticated;
GRANT ALL ON public.friend_notes TO service_role;
ALTER TABLE public.friend_notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own notes only" ON public.friend_notes FOR ALL TO authenticated USING (owner = auth.uid()) WITH CHECK (owner = auth.uid());