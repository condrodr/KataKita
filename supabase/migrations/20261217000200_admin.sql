begin;
-- Only a trusted database operator may add pending invitations.
create table katakita_private.admin_invites (
  email text primary key check(email=lower(email)),
  expires_at timestamptz not null default now()+interval '7 days'
);
revoke all on katakita_private.admin_invites from public,anon,authenticated;
create function katakita_private.sync_profile() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into public.profiles(id,display_name)
    values(new.id,coalesce(nullif(left(new.raw_user_meta_data->>'name',80),''),'Peserta'))
    on conflict(id) do nothing;
  if new.email_confirmed_at is not null then
    delete from katakita_private.admin_invites where email=lower(new.email) and expires_at>now();
    if found then update public.profiles set access_level='admin' where id=new.id; end if;
  end if;
  return new;
end $$;
revoke all on function katakita_private.sync_profile() from public,anon,authenticated;
create trigger kilinggo_profile after insert or update of email_confirmed_at,email on auth.users
for each row execute function katakita_private.sync_profile();
insert into public.profiles(id,display_name)
  select id,coalesce(nullif(left(raw_user_meta_data->>'name',80),''),'Peserta') from auth.users
  on conflict(id) do nothing;

drop policy "update own profile" on public.profiles;
revoke all on public.profiles from public,anon,authenticated;
grant select,update(display_name) on public.profiles to authenticated;
create policy rename_self on public.profiles for update to authenticated
  using(id=auth.uid()) with check(id=auth.uid());

create function public.is_kilinggo_admin() returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select from public.profiles p join auth.users u on u.id=p.id
    where p.id=auth.uid() and p.access_level='admin' and u.email_confirmed_at is not null)
$$;
revoke all on function public.is_kilinggo_admin() from public,anon;
grant execute on function public.is_kilinggo_admin() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['chapters','units','lessons','grammar_topics','activities','themes','vocabulary'] loop
    execute format('grant select,insert,update on public.%I to authenticated',t);
    execute format('create policy admin_edit on public.%I for all to authenticated
      using ((select public.is_kilinggo_admin())) with check ((select public.is_kilinggo_admin()))',t);
  end loop;
  foreach t in array array['profiles','lesson_attempts','questions'] loop
    execute format('create policy admin_read on public.%I for select to authenticated
      using ((select public.is_kilinggo_admin()))',t);
  end loop;
end $$;
grant select on public.levels,public.themes,public.vocabulary to anon,authenticated;
grant delete on public.vocabulary to authenticated;
revoke delete on public.chapters,public.units,public.lessons,public.activities,public.grammar_topics,public.themes from authenticated;
drop policy "published vocabulary is public" on public.vocabulary;
create policy visible_word on public.vocabulary for select using(published and exists(
  select from public.themes t where t.id=theme_id and t.published));

-- Keys never appear in public.questions. Both writes succeed or neither does.
create function public.admin_question_key(qid text) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if not public.is_kilinggo_admin() then raise insufficient_privilege; end if;
  return (select jsonb_build_object('accepted',accepted,'explanation',explanation)
    from katakita_private.answer_keys where question_id=qid);
end $$;

create function public.admin_save_question(item jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare q public.questions; answers text[];
begin
  if not public.is_kilinggo_admin() then raise insufficient_privilege; end if;
  q:=jsonb_populate_record(null::public.questions,item);
  answers:=array(select distinct trim(value) from jsonb_array_elements_text(item->'accepted')
    where length(trim(value)) between 1 and 2000);
  if cardinality(answers)=0 or nullif(trim(q.prompt),'') is null or
    nullif(trim(item->>'explanation'),'') is null then raise exception 'Soal, jawaban dan pembahasan wajib diisi'; end if;
  if q.kind='choice' and (jsonb_array_length(coalesce(q.options,'[]'))<2 or
    not (q.options ?& answers)) then raise exception 'Sediakan minimal dua pilihan dan cocokkan kunci dengan pilihan'; end if;
  if exists(select from public.question_results where question_id=q.id) then
    raise exception 'Soal sudah dijawab. Buat versi baru agar riwayat tetap akurat.'; end if;
  insert into public.questions select q.*
    on conflict (id) do update set activity_id=q.activity_id,position=q.position,kind=q.kind,
    prompt=q.prompt,options=q.options,vocabulary_id=q.vocabulary_id,grammar_id=q.grammar_id,
    image_url=q.image_url,audio_url=q.audio_url;
  insert into katakita_private.answer_keys values(q.id,answers,item->>'explanation')
    on conflict(question_id) do update set accepted=excluded.accepted,explanation=excluded.explanation;
end $$;
revoke all on function public.admin_question_key(text),public.admin_save_question(jsonb) from public,anon;
grant execute on function public.admin_question_key(text),public.admin_save_question(jsonb) to authenticated;
commit;
