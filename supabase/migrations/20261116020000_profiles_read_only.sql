-- Profiles are read-only to clients. Onboarding writes username and time_zone through the
-- server (service role), which validates the IANA time zone; Postgres cannot. Removing the
-- direct column grant stops a client from storing an arbitrary time_zone string.
revoke update (username, time_zone) on public.profiles from authenticated;
drop policy "own profile update" on public.profiles;
