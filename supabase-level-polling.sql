-- ============================================================
-- DLOB Community: Player Level Polling (Card Deck & Collectible Tier Cards)
-- Optional native table migration (app works immediately via app_settings fallback
-- and auto-migrates votes into this table once created)
-- ============================================================

CREATE TABLE IF NOT EXISTS public.player_level_votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  voter_key TEXT NOT NULL,
  voter_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  voter_name TEXT,
  target_member_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_member_name TEXT NOT NULL,
  branch_id TEXT DEFAULT 'dlob-pusat',
  tier TEXT NOT NULL CHECK (tier IN ('S', 'A', 'B', 'C', 'FUN')),
  badge TEXT CHECK (badge IN ('smash', 'defense', 'netting', 'carry', 'hype') OR badge IS NULL),
  badges TEXT[] DEFAULT '{}',
  is_self_vote BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  CONSTRAINT player_level_votes_unique_voter_target UNIQUE (voter_key, target_member_id)
);

CREATE INDEX IF NOT EXISTS idx_player_level_votes_target
  ON public.player_level_votes(target_member_id);

CREATE INDEX IF NOT EXISTS idx_player_level_votes_branch
  ON public.player_level_votes(branch_id);

ALTER TABLE public.player_level_votes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read player level votes" ON public.player_level_votes;
CREATE POLICY "Public read player level votes"
  ON public.player_level_votes FOR SELECT
  USING (true);

NOTIFY pgrst, 'reload schema';
