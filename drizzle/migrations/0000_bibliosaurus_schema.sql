
-- ========== REWARD RULES (central config) ==========
CREATE TABLE public.reward_rules (
  key text PRIMARY KEY,
  value integer NOT NULL,
  description text NOT NULL
);
GRANT SELECT ON public.reward_rules TO anon, authenticated;
GRANT ALL ON public.reward_rules TO service_role;
ALTER TABLE public.reward_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Rules are readable" ON public.reward_rules FOR SELECT USING (true);

INSERT INTO public.reward_rules (key, value, description) VALUES
 ('session_min_seconds', 120, 'Minimum active reading time (seconds) for a verified session'),
 ('session_min_pages', 2, 'Minimum pages turned for a verified session'),
 ('session_base_eggs', 3, 'Dino Eggs for a verified reading session'),
 ('eggs_per_extra_5_min', 1, 'Extra Dino Eggs for every 5 more minutes of active reading'),
 ('session_max_eggs', 10, 'Most Dino Eggs one session can earn'),
 ('daily_session_egg_cap', 40, 'Most Dino Eggs reading sessions can earn per day'),
 ('book_complete_eggs', 50, 'Dino Eggs for finishing a book'),
 ('book_complete_min_seconds', 600, 'Verified reading time (seconds) needed on a book before it can be marked finished'),
 ('book_complete_min_percent', 95, 'How far through the book (percent) you must be to finish it'),
 ('streak_3_bonus', 10, 'Bonus Dino Eggs for a 3-day streak'),
 ('streak_7_bonus', 25, 'Bonus Dino Eggs for a 7-day streak'),
 ('streak_14_bonus', 50, 'Bonus Dino Eggs for a 14-day streak'),
 ('streak_30_bonus', 100, 'Bonus Dino Eggs for a 30-day streak'),
 ('quiz_eggs', 5, 'Dino Eggs for passing a Lex quiz challenge'),
 ('quiz_daily_cap', 3, 'Most quiz challenges that pay out per day'),
 ('quiz_min_percent', 67, 'Score (percent) needed to pass a quiz'),
 ('energy_per_egg', 3, 'Fossil Energy you get for each Dino Egg converted'),
 ('xp_per_minute', 2, 'Reader XP per minute of verified reading'),
 ('level_xp', 100, 'Reader XP needed per level'),
 ('dino_xp_per_minute', 1, 'Dinosaur growth XP per minute of verified reading'),
 ('dino_xp_per_energy', 1, 'Dinosaur growth XP per Fossil Energy fed'),
 ('stage_1_xp', 30, 'Growth XP to hatch (Hatchling)'),
 ('stage_2_xp', 120, 'Growth XP to become a Juvenile'),
 ('stage_3_xp', 300, 'Growth XP to become an Adult'),
 ('stage_4_xp', 600, 'Growth XP to become an Elder');

-- ========== CATALOGS ==========
CREATE TABLE public.collectibles (
  id text PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('species','skin')),
  name text NOT NULL,
  description text NOT NULL,
  cost_energy integer NOT NULL DEFAULT 0,
  sort integer NOT NULL DEFAULT 0
);
GRANT SELECT ON public.collectibles TO authenticated;
GRANT ALL ON public.collectibles TO service_role;
ALTER TABLE public.collectibles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Collectibles readable" ON public.collectibles FOR SELECT TO authenticated USING (true);

INSERT INTO public.collectibles (id, kind, name, description, cost_energy, sort) VALUES
 ('sproutling','species','Sproutling','A gentle leaf-crested triceratops who naps in fern beds and loves picture books.',0,1),
 ('emberwing','species','Emberwing','A warm-hearted pterosaur who glides over volcano valleys hunting for adventure stories.',60,2),
 ('pebblesnout','species','Pebblesnout','A sturdy armored ankylosaur who collects shiny fossils and mystery novels.',90,3),
 ('tidefin','species','Tidefin','A curious plesiosaur from the lagoon who dives deep into ocean tales and poems.',150,4),
 ('skin_sunset','skin','Sunset Scales','Warm orange-gold tones, like reading by a campfire.',25,10),
 ('skin_midnight','skin','Midnight Scales','Deep night-sky colors for late-chapter readers.',40,11),
 ('skin_glacier','skin','Glacier Scales','Icy blue tones from the Frozen Library.',40,12),
 ('skin_golden','skin','Golden Fossil','A legendary shimmering finish for dedicated readers.',100,13);

CREATE TABLE public.achievements (
  id text PRIMARY KEY,
  name text NOT NULL,
  description text NOT NULL,
  icon text NOT NULL,
  category text NOT NULL,
  metric text NOT NULL CHECK (metric IN ('books','streak','genres','minutes','quizzes','sessions')),
  threshold integer NOT NULL,
  reward_eggs integer NOT NULL DEFAULT 0,
  sort integer NOT NULL DEFAULT 0
);
GRANT SELECT ON public.achievements TO authenticated;
GRANT ALL ON public.achievements TO service_role;
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Achievements readable" ON public.achievements FOR SELECT TO authenticated USING (true);

INSERT INTO public.achievements (id,name,description,icon,category,metric,threshold,reward_eggs,sort) VALUES
 ('first_session','First Footprints','Finish your first verified reading session.','footprints','Milestones','sessions',1,5,1),
 ('sessions_10','Trail Walker','Finish 10 verified reading sessions.','map','Milestones','sessions',10,20,2),
 ('minutes_30','Half-Hour Hatchling','Read for 30 verified minutes in total.','clock','Milestones','minutes',30,10,3),
 ('minutes_120','Two-Hour Explorer','Read for 2 verified hours in total.','hourglass','Milestones','minutes',120,25,4),
 ('minutes_600','Ten-Hour Titan','Read for 10 verified hours in total.','mountain','Milestones','minutes',600,60,5),
 ('first_book','First Fossil Found','Finish your very first book.','book-check','Books','books',1,20,6),
 ('books_3','Bookworm Bronto','Finish 3 books.','library','Books','books',3,40,7),
 ('books_10','Library Legend','Finish 10 books.','crown','Books','books',10,100,8),
 ('streak_3','Three-Day Stomp','Read 3 days in a row.','flame','Streaks','streak',3,10,9),
 ('streak_7','Week-Long Roar','Read 7 days in a row.','flame','Streaks','streak',7,25,10),
 ('genres_3','Genre Explorer','Read books from 3 different topics.','compass','Exploring','genres',3,15,11),
 ('genres_5','Wide-Range Wanderer','Read books from 5 different topics.','globe','Exploring','genres',5,30,12),
 ('quiz_1','Quiz Cracker','Pass your first Lex quiz challenge.','brain','Challenges','quizzes',1,5,13),
 ('quiz_10','Puzzle Paleontologist','Pass 10 Lex quiz challenges.','trophy','Challenges','quizzes',10,30,14);

-- ========== PROFILES ==========
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT 'Reader' CHECK (char_length(display_name) BETWEEN 1 AND 30),
  preferred_language text NOT NULL DEFAULT 'en' CHECK (char_length(preferred_language) BETWEEN 2 AND 5),
  onboarded boolean NOT NULL DEFAULT false,
  eggs integer NOT NULL DEFAULT 0 CHECK (eggs >= 0),
  energy integer NOT NULL DEFAULT 0 CHECK (energy >= 0),
  xp integer NOT NULL DEFAULT 0 CHECK (xp >= 0),
  total_eggs_earned integer NOT NULL DEFAULT 0,
  active_dinosaur_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (display_name, preferred_language, onboarded) ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own profile read" ON public.profiles FOR SELECT TO authenticated USING (auth.uid() = id);
CREATE POLICY "Own profile update" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- ========== DINOSAURS ==========
CREATE TABLE public.user_dinosaurs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  species_id text NOT NULL REFERENCES public.collectibles(id),
  nickname text NOT NULL DEFAULT 'Buddy' CHECK (char_length(nickname) BETWEEN 1 AND 20),
  xp integer NOT NULL DEFAULT 0 CHECK (xp >= 0),
  skin_id text REFERENCES public.collectibles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, species_id)
);
CREATE INDEX ON public.user_dinosaurs (user_id);
GRANT SELECT ON public.user_dinosaurs TO authenticated;
GRANT UPDATE (nickname) ON public.user_dinosaurs TO authenticated;
GRANT ALL ON public.user_dinosaurs TO service_role;
ALTER TABLE public.user_dinosaurs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own dinos read" ON public.user_dinosaurs FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Own dinos rename" ON public.user_dinosaurs FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.dinosaur_inventory (
  user_id uuid NOT NULL,
  collectible_id text NOT NULL REFERENCES public.collectibles(id),
  acquired_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, collectible_id)
);
GRANT SELECT ON public.dinosaur_inventory TO authenticated;
GRANT ALL ON public.dinosaur_inventory TO service_role;
ALTER TABLE public.dinosaur_inventory ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own inventory read" ON public.dinosaur_inventory FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- ========== BOOKS ==========
CREATE TABLE public.user_books (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  book_id integer NOT NULL,
  title text NOT NULL,
  authors text,
  cover_url text,
  subjects text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'want' CHECK (status IN ('reading','want','completed','saved')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, book_id)
);
CREATE INDEX ON public.user_books (user_id, status);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_books TO authenticated;
GRANT ALL ON public.user_books TO service_role;
ALTER TABLE public.user_books ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own books all" ON public.user_books FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.reading_progress (
  user_id uuid NOT NULL,
  book_id integer NOT NULL,
  title text NOT NULL,
  authors text,
  cover_url text,
  page integer NOT NULL DEFAULT 0 CHECK (page >= 0),
  total_pages integer NOT NULL DEFAULT 1 CHECK (total_pages >= 1),
  percent numeric(5,2) NOT NULL DEFAULT 0 CHECK (percent BETWEEN 0 AND 100),
  last_read_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  PRIMARY KEY (user_id, book_id)
);
CREATE INDEX ON public.reading_progress (user_id, last_read_at DESC);
GRANT SELECT, DELETE ON public.reading_progress TO authenticated;
GRANT INSERT (user_id, book_id, title, authors, cover_url, page, total_pages, percent, last_read_at) ON public.reading_progress TO authenticated;
GRANT UPDATE (title, authors, cover_url, page, total_pages, percent, last_read_at) ON public.reading_progress TO authenticated;
GRANT ALL ON public.reading_progress TO service_role;
ALTER TABLE public.reading_progress ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own progress all" ON public.reading_progress FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.reading_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  book_id integer NOT NULL,
  genre text,
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  active_seconds integer NOT NULL DEFAULT 0,
  pages_read integer NOT NULL DEFAULT 0,
  verified boolean NOT NULL DEFAULT false,
  eggs_awarded integer NOT NULL DEFAULT 0
);
CREATE INDEX ON public.reading_sessions (user_id, started_at DESC);
GRANT SELECT ON public.reading_sessions TO authenticated;
GRANT ALL ON public.reading_sessions TO service_role;
ALTER TABLE public.reading_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own sessions read" ON public.reading_sessions FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE TABLE public.bookmarks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  book_id integer NOT NULL,
  title text NOT NULL,
  page integer NOT NULL CHECK (page >= 0),
  label text CHECK (char_length(label) <= 80),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.bookmarks (user_id, book_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.bookmarks TO authenticated;
GRANT ALL ON public.bookmarks TO service_role;
ALTER TABLE public.bookmarks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own bookmarks all" ON public.bookmarks FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ========== REWARDS ==========
CREATE TABLE public.reward_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  currency text NOT NULL CHECK (currency IN ('eggs','energy','xp')),
  amount integer NOT NULL,
  reason text NOT NULL,
  ref text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, ref)
);
CREATE INDEX ON public.reward_transactions (user_id, created_at DESC);
GRANT SELECT ON public.reward_transactions TO authenticated;
GRANT ALL ON public.reward_transactions TO service_role;
ALTER TABLE public.reward_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own transactions read" ON public.reward_transactions FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE TABLE public.reading_streaks (
  user_id uuid PRIMARY KEY,
  current_streak integer NOT NULL DEFAULT 0,
  longest_streak integer NOT NULL DEFAULT 0,
  last_read_date date,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.reading_streaks TO authenticated;
GRANT ALL ON public.reading_streaks TO service_role;
ALTER TABLE public.reading_streaks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own streak read" ON public.reading_streaks FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE TABLE public.user_achievements (
  user_id uuid NOT NULL,
  achievement_id text NOT NULL REFERENCES public.achievements(id),
  earned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, achievement_id)
);
GRANT SELECT ON public.user_achievements TO authenticated;
GRANT ALL ON public.user_achievements TO service_role;
ALTER TABLE public.user_achievements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own achievements read" ON public.user_achievements FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- ========== FUNCTIONS ==========
CREATE OR REPLACE FUNCTION public._rule(k text) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT value FROM public.reward_rules WHERE key = k), 0)
$$;

CREATE OR REPLACE FUNCTION public._award(p_user uuid, p_currency text, p_amount integer, p_reason text, p_ref text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN RETURN false; END IF;
  INSERT INTO public.reward_transactions (user_id, currency, amount, reason, ref)
  VALUES (p_user, p_currency, p_amount, p_reason, p_ref)
  ON CONFLICT (user_id, ref) DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n = 0 THEN RETURN false; END IF;
  IF p_currency = 'eggs' THEN
    UPDATE public.profiles SET eggs = eggs + p_amount, total_eggs_earned = total_eggs_earned + p_amount, updated_at = now() WHERE id = p_user;
  ELSIF p_currency = 'energy' THEN
    UPDATE public.profiles SET energy = energy + p_amount, updated_at = now() WHERE id = p_user;
  ELSIF p_currency = 'xp' THEN
    UPDATE public.profiles SET xp = xp + p_amount, updated_at = now() WHERE id = p_user;
  END IF;
  RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public._update_streak(p_user uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE st public.reading_streaks; cur integer;
BEGIN
  INSERT INTO public.reading_streaks (user_id) VALUES (p_user) ON CONFLICT DO NOTHING;
  SELECT * INTO st FROM public.reading_streaks WHERE user_id = p_user FOR UPDATE;
  IF st.last_read_date = current_date THEN RETURN st.current_streak; END IF;
  IF st.last_read_date = current_date - 1 THEN cur := st.current_streak + 1; ELSE cur := 1; END IF;
  UPDATE public.reading_streaks SET current_streak = cur, longest_streak = GREATEST(longest_streak, cur),
    last_read_date = current_date, updated_at = now() WHERE user_id = p_user;
  IF cur IN (3, 7, 14, 30) THEN
    PERFORM public._award(p_user, 'eggs', public._rule('streak_' || cur || '_bonus'), cur || '-day streak bonus', 'streak:' || cur || ':' || current_date);
  END IF;
  RETURN cur;
END $$;

CREATE OR REPLACE FUNCTION public._check_achievements(p_user uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.achievements; v integer; earned jsonb := '[]'::jsonb;
  m_books integer; m_streak integer; m_genres integer; m_minutes integer; m_quiz integer; m_sessions integer;
BEGIN
  SELECT count(*) INTO m_books FROM public.reading_progress WHERE user_id = p_user AND completed_at IS NOT NULL;
  SELECT COALESCE(max(longest_streak),0) INTO m_streak FROM public.reading_streaks WHERE user_id = p_user;
  SELECT count(DISTINCT lower(genre)) INTO m_genres FROM public.reading_sessions WHERE user_id = p_user AND verified AND genre IS NOT NULL AND genre <> '';
  SELECT COALESCE(sum(active_seconds),0) / 60 INTO m_minutes FROM public.reading_sessions WHERE user_id = p_user AND verified;
  SELECT count(*) INTO m_quiz FROM public.reward_transactions WHERE user_id = p_user AND ref LIKE 'quiz:%';
  SELECT count(*) INTO m_sessions FROM public.reading_sessions WHERE user_id = p_user AND verified;
  FOR a IN SELECT * FROM public.achievements x WHERE NOT EXISTS (
      SELECT 1 FROM public.user_achievements ua WHERE ua.user_id = p_user AND ua.achievement_id = x.id) LOOP
    v := CASE a.metric WHEN 'books' THEN m_books WHEN 'streak' THEN m_streak WHEN 'genres' THEN m_genres
      WHEN 'minutes' THEN m_minutes WHEN 'quizzes' THEN m_quiz WHEN 'sessions' THEN m_sessions ELSE 0 END;
    IF v >= a.threshold THEN
      INSERT INTO public.user_achievements (user_id, achievement_id) VALUES (p_user, a.id) ON CONFLICT DO NOTHING;
      PERFORM public._award(p_user, 'eggs', a.reward_eggs, 'Achievement: ' || a.name, 'achievement:' || a.id);
      earned := earned || jsonb_build_object('id', a.id, 'name', a.name, 'reward_eggs', a.reward_eggs);
    END IF;
  END LOOP;
  RETURN earned;
END $$;

CREATE OR REPLACE FUNCTION public.start_reading_session(p_book_id integer, p_genre text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); sid uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  -- close abandoned open sessions for this book without reward
  UPDATE public.reading_sessions SET ended_at = now() WHERE user_id = uid AND ended_at IS NULL AND started_at < now() - interval '6 hours';
  INSERT INTO public.reading_sessions (user_id, book_id, genre) VALUES (uid, p_book_id, left(p_genre, 60)) RETURNING id INTO sid;
  RETURN sid;
END $$;

CREATE OR REPLACE FUNCTION public.finish_reading_session(p_session_id uuid, p_active_seconds integer, p_pages_read integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); s public.reading_sessions; elapsed integer; act integer; pages integer;
  ok boolean; eggs integer := 0; xp integer := 0; today_eggs integer; streak integer; ach jsonb := '[]'::jsonb; dino uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT * INTO s FROM public.reading_sessions WHERE id = p_session_id AND user_id = uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Session not found'; END IF;
  IF s.ended_at IS NOT NULL THEN
    RETURN jsonb_build_object('verified', s.verified, 'eggs', 0, 'xp', 0, 'active_seconds', s.active_seconds, 'already_finished', true, 'achievements', '[]'::jsonb);
  END IF;
  elapsed := GREATEST(0, extract(epoch FROM now() - s.started_at)::integer);
  act := GREATEST(0, LEAST(COALESCE(p_active_seconds, 0), elapsed));
  pages := GREATEST(0, LEAST(COALESCE(p_pages_read, 0), 500));
  ok := act >= public._rule('session_min_seconds') AND pages >= public._rule('session_min_pages');
  IF ok THEN
    eggs := LEAST(public._rule('session_max_eggs'),
      public._rule('session_base_eggs') + ((act - public._rule('session_min_seconds')) / 300) * public._rule('eggs_per_extra_5_min'));
    SELECT COALESCE(sum(eggs_awarded), 0) INTO today_eggs FROM public.reading_sessions
      WHERE user_id = uid AND ended_at >= date_trunc('day', now());
    eggs := GREATEST(0, LEAST(eggs, public._rule('daily_session_egg_cap') - today_eggs));
    PERFORM public._award(uid, 'eggs', eggs, 'Verified reading session', 'session:' || s.id);
    xp := (act / 60) * public._rule('xp_per_minute');
    PERFORM public._award(uid, 'xp', xp, 'Reading time', 'session-xp:' || s.id);
    SELECT active_dinosaur_id INTO dino FROM public.profiles WHERE id = uid;
    UPDATE public.user_dinosaurs SET xp = xp + (act / 60) * public._rule('dino_xp_per_minute') WHERE id = dino AND user_id = uid;
  END IF;
  UPDATE public.reading_sessions SET ended_at = now(), active_seconds = act, pages_read = pages, verified = ok, eggs_awarded = eggs WHERE id = s.id;
  IF ok THEN streak := public._update_streak(uid); END IF;
  ach := public._check_achievements(uid);
  RETURN jsonb_build_object('verified', ok, 'eggs', eggs, 'xp', xp, 'active_seconds', act, 'pages', pages, 'streak', streak, 'achievements', ach);
END $$;

CREATE OR REPLACE FUNCTION public.complete_book(p_book_id integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); p public.reading_progress; secs integer; awarded boolean; ach jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT * INTO p FROM public.reading_progress WHERE user_id = uid AND book_id = p_book_id;
  IF NOT FOUND OR p.percent < public._rule('book_complete_min_percent') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'Keep reading — you need to reach the end of the book first.');
  END IF;
  SELECT COALESCE(sum(active_seconds), 0) INTO secs FROM public.reading_sessions WHERE user_id = uid AND book_id = p_book_id AND verified;
  IF secs < public._rule('book_complete_min_seconds') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'Lex needs to see a bit more reading time on this book first.',
      'needed_minutes', CEIL((public._rule('book_complete_min_seconds') - secs) / 60.0));
  END IF;
  UPDATE public.reading_progress SET completed_at = COALESCE(completed_at, now()) WHERE user_id = uid AND book_id = p_book_id;
  INSERT INTO public.user_books (user_id, book_id, title, authors, cover_url, status)
    VALUES (uid, p_book_id, p.title, p.authors, p.cover_url, 'completed')
    ON CONFLICT (user_id, book_id) DO UPDATE SET status = 'completed', updated_at = now();
  awarded := public._award(uid, 'eggs', public._rule('book_complete_eggs'), 'Finished "' || left(p.title, 60) || '"', 'book:' || p_book_id);
  ach := public._check_achievements(uid);
  RETURN jsonb_build_object('ok', true, 'awarded', awarded, 'eggs', CASE WHEN awarded THEN public._rule('book_complete_eggs') ELSE 0 END, 'achievements', ach);
END $$;

CREATE OR REPLACE FUNCTION public.complete_quiz(p_book_id integer, p_quiz_ref text, p_correct integer, p_total integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); today integer; passed boolean; awarded boolean := false; ach jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF p_total < 1 OR p_total > 10 OR p_correct < 0 OR p_correct > p_total THEN RAISE EXCEPTION 'Invalid quiz'; END IF;
  passed := (p_correct * 100) >= (p_total * public._rule('quiz_min_percent'));
  IF NOT passed THEN RETURN jsonb_build_object('passed', false, 'eggs', 0); END IF;
  SELECT count(*) INTO today FROM public.reward_transactions WHERE user_id = uid AND ref LIKE 'quiz:%' AND created_at >= date_trunc('day', now());
  IF today >= public._rule('quiz_daily_cap') THEN
    RETURN jsonb_build_object('passed', true, 'eggs', 0, 'reason', 'Daily quiz rewards reached — great job! Come back tomorrow.');
  END IF;
  awarded := public._award(uid, 'eggs', public._rule('quiz_eggs'), 'Lex quiz challenge', 'quiz:' || p_book_id || ':' || left(p_quiz_ref, 40));
  ach := public._check_achievements(uid);
  RETURN jsonb_build_object('passed', true, 'eggs', CASE WHEN awarded THEN public._rule('quiz_eggs') ELSE 0 END,
    'reason', CASE WHEN awarded THEN NULL ELSE 'You already earned eggs for this quiz.' END, 'achievements', ach);
END $$;

CREATE OR REPLACE FUNCTION public.convert_eggs(p_eggs integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); gained integer; r text := gen_random_uuid()::text;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF p_eggs IS NULL OR p_eggs < 1 OR p_eggs > 100000 THEN RAISE EXCEPTION 'Choose at least 1 egg'; END IF;
  gained := p_eggs * public._rule('energy_per_egg');
  UPDATE public.profiles SET eggs = eggs - p_eggs, energy = energy + gained, updated_at = now() WHERE id = uid AND eggs >= p_eggs;
  IF NOT FOUND THEN RAISE EXCEPTION 'Not enough Dino Eggs'; END IF;
  INSERT INTO public.reward_transactions (user_id, currency, amount, reason, ref) VALUES
    (uid, 'eggs', -p_eggs, 'Converted to Fossil Energy', 'convert-out:' || r),
    (uid, 'energy', gained, 'Converted from Dino Eggs', 'convert-in:' || r);
  RETURN jsonb_build_object('energy_gained', gained);
END $$;

CREATE OR REPLACE FUNCTION public.feed_dinosaur(p_energy integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); dino uuid; newxp integer;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF p_energy IS NULL OR p_energy < 1 THEN RAISE EXCEPTION 'Choose at least 1 energy'; END IF;
  SELECT active_dinosaur_id INTO dino FROM public.profiles WHERE id = uid;
  IF dino IS NULL THEN RAISE EXCEPTION 'No active dinosaur'; END IF;
  UPDATE public.profiles SET energy = energy - p_energy, updated_at = now() WHERE id = uid AND energy >= p_energy;
  IF NOT FOUND THEN RAISE EXCEPTION 'Not enough Fossil Energy'; END IF;
  UPDATE public.user_dinosaurs SET xp = xp + p_energy * public._rule('dino_xp_per_energy') WHERE id = dino AND user_id = uid RETURNING xp INTO newxp;
  INSERT INTO public.reward_transactions (user_id, currency, amount, reason, ref)
    VALUES (uid, 'energy', -p_energy, 'Fed your dinosaur', 'feed:' || gen_random_uuid());
  RETURN jsonb_build_object('xp', newxp);
END $$;

CREATE OR REPLACE FUNCTION public.unlock_collectible(p_collectible_id text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); c public.collectibles;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT * INTO c FROM public.collectibles WHERE id = p_collectible_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown collectible'; END IF;
  IF EXISTS (SELECT 1 FROM public.dinosaur_inventory WHERE user_id = uid AND collectible_id = c.id) THEN
    RAISE EXCEPTION 'You already own this';
  END IF;
  IF c.cost_energy > 0 THEN
    UPDATE public.profiles SET energy = energy - c.cost_energy, updated_at = now() WHERE id = uid AND energy >= c.cost_energy;
    IF NOT FOUND THEN RAISE EXCEPTION 'Not enough Fossil Energy'; END IF;
    INSERT INTO public.reward_transactions (user_id, currency, amount, reason, ref)
      VALUES (uid, 'energy', -c.cost_energy, 'Unlocked ' || c.name, 'unlock:' || c.id);
  END IF;
  INSERT INTO public.dinosaur_inventory (user_id, collectible_id) VALUES (uid, c.id);
  IF c.kind = 'species' THEN
    INSERT INTO public.user_dinosaurs (user_id, species_id, nickname) VALUES (uid, c.id, c.name) ON CONFLICT DO NOTHING;
  END IF;
  RETURN jsonb_build_object('ok', true);
END $$;

CREATE OR REPLACE FUNCTION public.set_active_dinosaur(p_dinosaur_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.user_dinosaurs WHERE id = p_dinosaur_id AND user_id = uid) THEN RAISE EXCEPTION 'Not your dinosaur'; END IF;
  UPDATE public.profiles SET active_dinosaur_id = p_dinosaur_id, updated_at = now() WHERE id = uid;
END $$;

CREATE OR REPLACE FUNCTION public.equip_skin(p_dinosaur_id uuid, p_skin_id text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF p_skin_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.dinosaur_inventory i JOIN public.collectibles c ON c.id = i.collectible_id
    WHERE i.user_id = uid AND i.collectible_id = p_skin_id AND c.kind = 'skin') THEN
    RAISE EXCEPTION 'You do not own this skin';
  END IF;
  UPDATE public.user_dinosaurs SET skin_id = p_skin_id WHERE id = p_dinosaur_id AND user_id = uid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Not your dinosaur'; END IF;
END $$;

-- New user setup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE nm text; dino uuid;
BEGIN
  nm := left(trim(split_part(COALESCE(NEW.raw_user_meta_data->>'display_name', NEW.raw_user_meta_data->>'name', 'Reader'), ' ', 1)), 30);
  IF nm IS NULL OR nm = '' THEN nm := 'Reader'; END IF;
  INSERT INTO public.profiles (id, display_name) VALUES (NEW.id, nm);
  INSERT INTO public.reading_streaks (user_id) VALUES (NEW.id);
  INSERT INTO public.dinosaur_inventory (user_id, collectible_id) VALUES (NEW.id, 'sproutling');
  INSERT INTO public.user_dinosaurs (user_id, species_id, nickname) VALUES (NEW.id, 'sproutling', 'Sprout') RETURNING id INTO dino;
  UPDATE public.profiles SET active_dinosaur_id = dino WHERE id = NEW.id;
  RETURN NEW;
END $$;

CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Execute permissions
REVOKE EXECUTE ON FUNCTION public._rule(text), public._award(uuid,text,integer,text,text), public._update_streak(uuid),
  public._check_achievements(uuid), public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.start_reading_session(integer,text), public.finish_reading_session(uuid,integer,integer),
  public.complete_book(integer), public.complete_quiz(integer,text,integer,integer), public.convert_eggs(integer),
  public.feed_dinosaur(integer), public.unlock_collectible(text), public.set_active_dinosaur(uuid), public.equip_skin(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_reading_session(integer,text), public.finish_reading_session(uuid,integer,integer),
  public.complete_book(integer), public.complete_quiz(integer,text,integer,integer), public.convert_eggs(integer),
  public.feed_dinosaur(integer), public.unlock_collectible(text), public.set_active_dinosaur(uuid), public.equip_skin(uuid,text) TO authenticated;
