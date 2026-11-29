-- Lock down public.rls_auto_enable(), which this repo did not create.
--
-- It comes from the project's "automatic RLS" setting: an event trigger
-- function that turns RLS on for every new table in public. It is
-- security definer and, like every new function, executable by PUBLIC, so
-- the Supabase security advisor flags it as callable by anon and
-- authenticated at /rest/v1/rpc/rls_auto_enable (lints 0028 and 0029).
--
-- Calling it that way does nothing today: it returns event_trigger, and
-- Postgres refuses to run a trigger function outside a trigger. Revoking
-- EXECUTE removes it from the API surface anyway, so nothing depends on
-- that. Event triggers don't check EXECUTE when they fire, so automatic RLS
-- keeps working.
--
-- Guarded: a fresh local database (supabase start) may not have the
-- function, and this must not fail there.

do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke all on function public.rls_auto_enable()
      from public, anon, authenticated;
  end if;
end;
$$;
