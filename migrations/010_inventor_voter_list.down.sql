-- ============================================================
-- Undo migration 010 (voter list for the inventor key only).
--
-- Puts back the dashboard that was there before 010 (001's, or 009's),
-- so every admin key receives the voter list again. Changes no data.
-- Safe to run more than once.
-- ============================================================

begin;

do $$
begin
  if to_regprocedure('ypm_private.dashboard_json_all(text)') is null then
    raise notice '010 is not installed; nothing to undo.';
    return;
  end if;
  drop function ypm_private.dashboard_json(text);
  alter function ypm_private.dashboard_json_all(text) rename to dashboard_json;
  revoke all on function ypm_private.dashboard_json(text) from public;
end;
$$;

commit;
