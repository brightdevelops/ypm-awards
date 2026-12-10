-- ============================================================
-- YPM Youth Awards — Migration 010: voter list for the inventor key only
--
-- The admin dashboard used to send every voter's name, phone number (and,
-- with 009, IP address) to anyone signed in with any admin key. After 010
-- only the 'inventor' key receives the voter list. Every other key still
-- gets the results, counts, codes summary and switches, unchanged.
--
-- How:
--   * The current ypm_private.dashboard_json (001's, or 009's if installed)
--     is renamed ypm_private.dashboard_json_all and left exactly as it is.
--   * A new ypm_private.dashboard_json calls it, then removes 'voters'
--     unless the signed-in key's label is 'inventor', and adds
--     'voter_list': true or false so the page can explain.
--   * admin_dashboard and the older get_tally both go through
--     dashboard_json, so both are covered. Neither is changed.
--
-- Not covered, on purpose: the Voting codes tab still shows the phone
-- number and name on codes a leader issued or that were redeemed, because
-- leaders need that to hand out and check codes.
--
-- DOES NOT modify or delete any ballot, vote, code or key.
-- Run after 001 (009 optional). Re-running 009 or its undo is refused while
-- 010 is installed: undo 010 first. Safe to run more than once.
-- Undo with 010_inventor_voter_list.down.sql.
-- ============================================================

begin;

do $$
begin
  if to_regprocedure('ypm_private.dashboard_json(text)') is null then
    raise exception 'Migration 001 is not installed. Run 001 first.';
  end if;
  -- First run: keep the existing dashboard under a new name.
  if to_regprocedure('ypm_private.dashboard_json_all(text)') is null then
    alter function ypm_private.dashboard_json(text) rename to dashboard_json_all;
  end if;
end;
$$;

revoke all on function ypm_private.dashboard_json_all(text) from public;

create or replace function ypm_private.dashboard_json(p_label text)
returns json language plpgsql stable as $$
declare
  v_all jsonb := ypm_private.dashboard_json_all(p_label)::jsonb;
begin
  if p_label = 'inventor' then
    return (v_all || jsonb_build_object('voter_list', true))::json;
  end if;
  return ((v_all - 'voters') || jsonb_build_object('voter_list', false))::json;
end;
$$;
revoke all on function ypm_private.dashboard_json(text) from public;

commit;

-- ---------- Handy queries ----------
-- Which labels can sign in (only 'inventor' sees the voter list):
--   select label, revoked_at from public.admin_users;
-- Is 010 installed?
--   select to_regprocedure('ypm_private.dashboard_json_all(text)') is not null as installed;
