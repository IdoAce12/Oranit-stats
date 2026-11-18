-- =============================================================
-- מיגרציה v15 — איום למסגרת/מחוץ למסגרת + הצלות שוער (רגילה/קשה/פנדל)
-- הרץ ב-Supabase SQL Editor אחרי migration_v14.sql
-- לא ממיר אירועים ישנים: shot ו-gk_save נשארים ב-CHECK ומנוקדים בקוד.
-- =============================================================

alter table public.events drop constraint if exists events_action_type_check;

alter table public.events
  add constraint events_action_type_check
  check (action_type in (
    'key_pass','tackle','ball_loss','shot','shot_on','shot_off','goal','assist',
    'corner_for','corner_against',
    'aerial_won','aerial_lost','ground_won','ground_lost',
    'gk_save','gk_save_regular','gk_save_hard','gk_save_penalty',
    'gk_pass_ok','gk_pass_miss',
    'gk_exit_ok','gk_exit_bad',
    'gk_aerial_ok','gk_aerial_miss',
    'gk_accurate_pass','gk_aerial','gk_exit'
  ));
