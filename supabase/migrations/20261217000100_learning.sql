-- Apply once after schema.sql. A0 is an internal foundation level.
begin;
alter table public.levels drop constraint levels_id_check;
alter table public.levels add constraint levels_id_check check (id in ('A0','A1','A2','B1','B2','C1','C2'));
insert into public.levels(id,name,label,sort_order) values ('A0','Foundation','Persiapan',-1);

create table public.chapters (
  id text primary key, level_id text not null references public.levels,
  title text not null, objective text not null, position int not null check(position>0),
  published boolean not null default false, unique(level_id,position)
);
create table public.units (
  id text primary key, chapter_id text not null references public.chapters,
  title text not null, position int not null check(position>0),
  published boolean not null default false, unique(chapter_id,position)
);
create table public.lessons (
  id text primary key, unit_id text not null references public.units,
  title text not null, objective text not null, position int not null check(position>0),
  pass_percent int not null default 80 check(pass_percent between 1 and 100),
  published boolean not null default false, unique(unit_id,position)
);
create table public.grammar_topics (
  id text primary key, level_id text not null references public.levels,
  title text not null, pattern text not null, explanation text not null,
  examples jsonb not null default '[]' check(jsonb_typeof(examples)='array'),
  published boolean not null default false
);
create table public.activities (
  id text primary key, lesson_id text not null references public.lessons,
  position int not null check(position>0), unique(lesson_id,position),
  kind text not null check(kind in ('vocabulary','grammar','dialogue','story','audio','quiz','challenge')),
  title text not null, content jsonb not null default '{}' check(jsonb_typeof(content)='object'),
  vocabulary_id text references public.vocabulary, grammar_id text references public.grammar_topics,
  check(kind <> 'vocabulary' or vocabulary_id is not null),
  check(kind <> 'grammar' or grammar_id is not null)
);
create table public.questions (
  id text primary key, activity_id text not null references public.activities,
  position int not null check(position>0), unique(activity_id,position),
  kind text not null check(kind in ('choice','letters','listening','sentence','blank','dictation','dialogue','correction')),
  prompt text not null, audio_url text, image_url text,
  options jsonb not null default '[]' check(jsonb_typeof(options)='array'),
  vocabulary_id text references public.vocabulary, grammar_id text references public.grammar_topics
);
create schema if not exists katakita_private;
revoke all on schema katakita_private from public,anon,authenticated;
create table katakita_private.answer_keys (
  question_id text primary key references public.questions on delete cascade,
  accepted text[] not null check(cardinality(accepted)>0 and array_position(accepted,null) is null),
  explanation text not null
);
revoke all on katakita_private.answer_keys from public,anon,authenticated;

-- A bookmark is editable. Assessed results are written only by submit_lesson.
create table public.lesson_bookmarks (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  activity_id text not null references public.activities on delete cascade,
  primary key(user_id,activity_id), saved_at timestamptz not null default now()
);
create table public.lesson_attempts (
  user_id uuid not null references auth.users on delete cascade,
  id uuid not null, lesson_id text not null references public.lessons,
  submitted_at timestamptz not null default now(),
  correct_count int not null, total int not null check(total>0),
  check(correct_count between 0 and total),
  pass_percent int not null check(pass_percent between 1 and 100),
  passed boolean generated always as (100*correct_count >= pass_percent*total) stored,
  primary key(user_id,id)
);
create index attempts_history on public.lesson_attempts(user_id,lesson_id,submitted_at desc);
create table public.question_results (
  user_id uuid not null, attempt_id uuid not null, question_id text not null references public.questions,
  primary key(user_id,attempt_id,question_id),
  foreign key(user_id,attempt_id) references public.lesson_attempts on delete cascade,
  answer text not null, correct boolean not null, feedback text not null
);

-- Published descendants inherit parent visibility via RLS.
do $$
declare t text;
begin
  foreach t in array array['chapters','units','lessons','grammar_topics','activities','questions',
                           'lesson_bookmarks','lesson_attempts','question_results'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    execute format('grant select on public.%I to authenticated',t);
  end loop;
end $$;
grant select on public.chapters,public.units,public.lessons,public.grammar_topics,public.activities,public.questions to anon;
create policy visible on public.chapters for select using(published);
create policy visible on public.units for select using(published and exists(select from public.chapters c where c.id=chapter_id));
create policy visible on public.lessons for select using(published and exists(select from public.units u where u.id=unit_id));
create policy visible on public.grammar_topics for select using(published);
create policy visible on public.activities for select using(exists(select from public.lessons l where l.id=lesson_id));
create policy visible on public.questions for select using(exists(select from public.activities a where a.id=activity_id));
grant insert(activity_id),delete on public.lesson_bookmarks to authenticated;
create policy own on public.lesson_bookmarks to authenticated using(user_id=(select auth.uid()))
  with check(user_id=(select auth.uid()) and exists(select from public.activities a where a.id=activity_id));
create policy own on public.lesson_attempts for select to authenticated using(user_id=(select auth.uid()));
create policy own on public.question_results for select to authenticated using(user_id=(select auth.uid()));

create view public.lesson_progress with (security_invoker=true) as
select user_id,lesson_id,count(*) as attempts,max(submitted_at) as last_attempt,
       max(floor(100.0*correct_count/total))::int as best_percent,
       min(submitted_at) filter(where passed) as completed_at
from public.lesson_attempts group by user_id,lesson_id;

create view public.skill_progress with (security_invoker=true) as
with skills as (
  select r.user_id,s.category,s.skill_id,q.kind,a.submitted_at,r.correct
  from public.question_results r join public.lesson_attempts a on (a.user_id,a.id)=(r.user_id,r.attempt_id)
  join public.questions q on q.id=r.question_id
  cross join lateral (values ('vocabulary',q.vocabulary_id),('grammar',q.grammar_id)) s(category,skill_id)
  where s.skill_id is not null
)
select user_id,category,skill_id,kind,count(*) as answered,count(*) filter(where correct) as correct_count,
  max(submitted_at) as last_seen,
  max(submitted_at) + case when max(submitted_at) filter(where not correct)=max(submitted_at)
    then interval '1 day' else interval '3 days' end as review_at
from skills group by user_id,category,skill_id,kind;
revoke all on public.lesson_progress,public.skill_progress from public,anon,authenticated;
grant select on public.lesson_progress,public.skill_progress to authenticated;

-- One atomic submission per UUID. Retry with the same UUID after a network timeout.
create function public.submit_lesson(p_lesson text,p_attempt uuid,p_answers jsonb)
returns public.lesson_attempts language plpgsql security definer set search_path='' as $$
declare
  uid uuid := auth.uid();
  result public.lesson_attempts;
  threshold int;
  n int;
  graded jsonb;
begin
  if uid is null then raise exception 'Login required'; end if;
  if p_attempt is null or jsonb_typeof(p_answers) is distinct from 'object' then
    raise exception 'Invalid submission';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text || p_attempt::text,0));
  select * into result from public.lesson_attempts where user_id=uid and id=p_attempt;
  if found then
    if result.lesson_id is distinct from p_lesson then raise exception 'Attempt already used'; end if;
    return result;
  end if;
  select l.pass_percent into threshold from public.lessons l
  join public.units u on u.id=l.unit_id join public.chapters c on c.id=u.chapter_id
  where l.id=p_lesson and l.published and u.published and c.published;
  if not found then raise exception 'Lesson unavailable'; end if;

  select count(*),jsonb_agg(jsonb_build_object(
    'qid',q.id,'response',p_answers->>q.id,'feedback',k.explanation,
    'ok',exists(select from unnest(k.accepted) as x(v)
       where lower(btrim(v))=lower(btrim(p_answers->>q.id)))
  )) filter(where k.question_id is not null and jsonb_typeof(p_answers->q.id)='string'
            and length(btrim(p_answers->>q.id)) between 1 and 2000)
  into n,graded
  from public.activities a join public.questions q on q.activity_id=a.id
  left join katakita_private.answer_keys k on k.question_id=q.id
  where a.lesson_id=p_lesson;
  if n=0 or jsonb_array_length(graded) is distinct from n
      or n<>(select count(*) from jsonb_object_keys(p_answers)) then
    raise exception 'Expected a complete set of graded questions and answers';
  end if;
  insert into public.lesson_attempts(user_id,id,lesson_id,correct_count,total,pass_percent)
    select uid,p_attempt,p_lesson,count(*) filter(where ok),n,threshold
    from jsonb_to_recordset(graded) as g(ok boolean)
    returning * into result;
  insert into public.question_results(user_id,attempt_id,question_id,answer,correct,feedback)
    select uid,p_attempt,qid,response,ok,feedback
    from jsonb_to_recordset(graded) as g(qid text,response text,ok boolean,feedback text);
  return result;
end $$;
revoke all on function public.submit_lesson(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.submit_lesson(text,uuid,jsonb) to authenticated;
commit;
