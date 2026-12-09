\set ON_ERROR_STOP on
grant select, insert, update, delete on all tables in schema public to authenticated;
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
insert into statements (name_hash, payload) values ('h1', 'v1.secret');
insert into user_data (overrides) values ('v1.secret');
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ begin
  if (select count(*) from statements) + (select count(*) from user_data) <> 0 then raise exception 'B can see A''s rows'; end if;
  begin
    insert into statements (user_id, name_hash, payload) values ('00000000-0000-0000-0000-00000000000a', 'h2', 'planted');
    raise exception 'B wrote a row as A';
  exception when insufficient_privilege then null; end;
  update statements set payload = 'hacked'; delete from statements; delete from user_data;
end $$;
insert into statements (name_hash, payload) values ('h1', 'B own'); -- same file name as A is fine
reset role; set role anon; reset request.jwt.claim.sub;
do $$ begin
  begin perform 1 from statements; raise exception 'anon can read'; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
  if (select payload from statements where user_id = '00000000-0000-0000-0000-00000000000a') <> 'v1.secret'
     or (select count(*) from user_data) <> 1 then raise exception 'B changed A''s data'; end if;
end $$;
select 'RLS OK';
