-- Checks for db/fanly_chat.sql. Runs on a throwaway Postgres only (never on the
-- live project): it creates users and rolls everything back at the end.
\set ON_ERROR_STOP 1
begin;
insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c');
create temp table t (k text primary key, v text);
grant all on t to authenticated, anon, service_role;
\set a '''00000000-0000-0000-0000-00000000000a'''
\set b '''00000000-0000-0000-0000-00000000000b'''
\set c '''00000000-0000-0000-0000-00000000000c'''

create function pg_temp.expect_fail(p_sql text, p_like text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm not like p_like then raise exception 'wrong error for [%]: %', p_sql, sqlerrm; end if;
    return;
  end;
  raise exception 'expected failure: %', p_sql;
end $$;
create function pg_temp.check(p_ok boolean, p_what text) returns void language plpgsql as $$
begin
  if p_ok is not true then raise exception 'FAILED: %', p_what; end if;
  raise notice 'ok: %', p_what;
end $$;

-- The app's server (service_role) acts for a fan it has verified.
set local role service_role;

-- A waits, B is paired with A, A learns of the same chat.
select pg_temp.check(public.fanly_find_match(:a, array['elissa','nancy']) is null, 'first fan waits');
insert into t select 'chat', public.fanly_find_match(:b, array['nancy'])::text;
select pg_temp.check((select v from t where k = 'chat') is not null, 'second fan is matched');
select pg_temp.check(public.fanly_find_match(:a, array['elissa','nancy'])::text = (select v from t where k = 'chat'), 'first fan gets the same chat');
select pg_temp.check((select artist_id from public.fanly_my_chats(:a)) = 'nancy', 'chat is about the shared artist');

-- A sends; B reads it; both inboxes get the live push.
select pg_temp.check((public.fanly_send_message(:a, (select v from t where k='chat')::uuid, '  hi  ')).body = 'hi', 'message is trimmed and stored');
select pg_temp.check((select count(*) from public.fanly_chat_messages(:b, (select v from t where k='chat')::uuid)) = 1, 'other member reads the message');
select pg_temp.check((select sender_id from public.fanly_chat_messages(:b, (select v from t where k='chat')::uuid)) = :a, 'sender is the verified fan');
select pg_temp.check((select not last_mine from public.fanly_my_chats(:b)), 'inbox shows it as received');
select pg_temp.expect_fail($q$select public.fanly_send_message('00000000-0000-0000-0000-00000000000a', (select v from t where k='chat')::uuid, '   ')$q$, 'invalid_body');
reset role;
select pg_temp.check((select count(*) from realtime.sent where topic in ('fanly:' || :a, 'fanly:' || :b) and private) = 2, 'message pushed to both private inboxes');
set local role service_role;

-- C is a stranger: sees nothing, cannot read, write, block or report.
select pg_temp.check((select count(*) from public.fanly_my_chats(:c)) = 0, 'stranger has no chats');
select pg_temp.expect_fail($q$select * from public.fanly_chat_messages('00000000-0000-0000-0000-00000000000c', (select v from t where k='chat')::uuid)$q$, 'forbidden');
select pg_temp.expect_fail($q$select public.fanly_send_message('00000000-0000-0000-0000-00000000000c', (select v from t where k='chat')::uuid, 'x')$q$, 'forbidden');
select pg_temp.expect_fail($q$select public.fanly_block_peer('00000000-0000-0000-0000-00000000000c', (select v from t where k='chat')::uuid)$q$, 'forbidden');
select pg_temp.expect_fail($q$select public.fanly_report_peer('00000000-0000-0000-0000-00000000000c', (select v from t where k='chat')::uuid)$q$, 'forbidden');
select pg_temp.expect_fail($q$select public.fanly_find_match('00000000-0000-0000-0000-00000000000c', array['DROP TABLE'])$q$, 'invalid_artists');
select pg_temp.expect_fail($q$select public.fanly_find_match(null, array['nancy'])$q$, 'not_authenticated');

-- Report twice counts once; block stops messages both ways and future matches.
select public.fanly_report_peer(:b, (select v from t where k='chat')::uuid);
select public.fanly_report_peer(:b, (select v from t where k='chat')::uuid);
select public.fanly_block_peer(:b, (select v from t where k='chat')::uuid);
select pg_temp.check((select blocked and reported from public.fanly_my_chats(:b)), 'blocker sees chat as blocked and reported');
select pg_temp.expect_fail($q$select public.fanly_send_message('00000000-0000-0000-0000-00000000000b', (select v from t where k='chat')::uuid, 'x')$q$, 'blocked');
select pg_temp.expect_fail($q$select public.fanly_send_message('00000000-0000-0000-0000-00000000000a', (select v from t where k='chat')::uuid, 'x')$q$, 'blocked');
select pg_temp.check((select not blocked from public.fanly_my_chats(:a)), 'blocked fan is not told');
select pg_temp.check(public.fanly_find_match(:a, array['nancy']) is null, 'blocked fan waits');
select pg_temp.check(public.fanly_find_match(:b, array['nancy']) is null, 'blocked pair is never matched again');
reset role;
select pg_temp.check((select count(*) from public.reports) = 1, 'one report stored');

-- Browsers can do nothing, signed in or not.
set local role authenticated;
set local "request.jwt.claim.sub" = '00000000-0000-0000-0000-00000000000a';
select pg_temp.expect_fail($q$select public.fanly_my_chats('00000000-0000-0000-0000-00000000000a')$q$, '%permission denied%');
select pg_temp.expect_fail($q$select public.fanly_send_message('00000000-0000-0000-0000-00000000000a', (select v from t where k='chat')::uuid, 'x')$q$, '%permission denied%');
select pg_temp.expect_fail($q$select public.fanly_find_match('00000000-0000-0000-0000-00000000000a', array['nancy'])$q$, '%permission denied%');
select pg_temp.expect_fail($q$select * from public.messages$q$, '%permission denied%');
select pg_temp.expect_fail($q$select * from public.chat_members$q$, '%permission denied%');
reset role;
set local role anon;
select pg_temp.expect_fail($q$select public.fanly_my_chats('00000000-0000-0000-0000-00000000000a')$q$, '%permission denied%');
select pg_temp.expect_fail($q$select * from public.messages$q$, '%permission denied%');
reset role;
rollback;
