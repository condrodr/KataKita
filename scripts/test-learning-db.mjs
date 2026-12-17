import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '../node_modules/.db-test/node_modules/@electric-sql/pglite/dist/index.js';

const db = new PGlite();
const sql = path => db.exec(readFileSync(new URL('../supabase/'+path,import.meta.url),'utf8'));
const user = '00000000-0000-4000-8000-000000000001';
const other = '00000000-0000-4000-8000-000000000002';
const row = async query => (await db.query(query)).rows[0];
const count = async table => (await row('select count(*) as n from '+table)).n;
try {
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);
    insert into auth.users values ('${user}'),('${other}');
    create function auth.uid() returns uuid language sql as $$
      select current_setting('app.uid',true)::uuid $$;
    grant usage on schema auth to anon,authenticated;`);
  await sql('schema.sql');
  await sql('seed-levels.sql');
  await db.exec(`insert into themes(id,level_id,title) values ('greet','A1','Greetings');
    insert into vocabulary(id,theme_id,english,indonesian,definition,definition_id,example,translation)
    values ('friend','greet','friend','teman','A person you like','Teman','My friend','Temanku');`);
  await sql('migrations/20261217000100_learning.sql');
  await sql('migrations/20261217000200_admin.sql');
  assert.equal(await count('vocabulary'),1);
  await db.exec(`insert into chapters values ('c','A0','Halo','Berkenalan',1,false);
    insert into units values ('u','c','Teman',1,true);
    insert into lessons values ('l','u','Menyapa','Memperkenalkan teman',1,80,true);
    insert into grammar_topics(id,level_id,title,pattern,explanation,published)
      values ('g','A0','To be','She is','Gunakan is untuk she.',true);
    insert into activities(id,lesson_id,position,kind,title) values ('a','l',1,'quiz','Latihan');
    insert into questions(id,activity_id,position,kind,prompt,grammar_id,vocabulary_id)
      values ('q','a',1,'blank','She ... my friend.','g',null),
             ('v','a',2,'letters','Teman',null,'friend');
    insert into katakita_private.answer_keys values ('q',array['is'],'She memakai is.'),
      ('v',array['friend'],'Friend berarti teman.');
    set role anon;`);
  assert.equal(await count('questions'),0);
  await assert.rejects(count('katakita_private.answer_keys'), /permission denied/);
  await db.exec(`reset role; update chapters set published=true; set role anon;`);
  assert.equal(await count('questions'),2);
  const submit = (id,answers) => row(`select * from submit_lesson('l','${id}','${JSON.stringify(answers)}')`);
  await assert.rejects(submit(user,{}), /permission denied/);
  await db.exec(`set role authenticated; set app.uid='${user}';
    insert into lesson_bookmarks(activity_id) values ('a');`);
  await assert.rejects(db.exec('delete from lesson_attempts'), /permission denied/);
  await assert.rejects(count('katakita_private.answer_keys'), /permission denied/);
  await assert.rejects(submit(user,{q:'is'}), /complete set/);
  assert.equal(await count('lesson_attempts'),0);
  assert.equal((await submit(user,{q:'am',v:'friend'})).passed,false);
  assert.equal((await submit(user,{q:'is',v:'friend'})).passed,false);
  assert.equal(await count('question_results'),2);
  assert.equal((await submit(other,{q:' IS ',v:'friend'})).passed,true);
  assert.equal((await row('select * from lesson_progress')).best_percent,100);
  assert.equal(await count('skill_progress'),2);
  await db.exec(`set app.uid='${other}'`);
  for (const t of ['lesson_attempts','question_results','lesson_progress','skill_progress','lesson_bookmarks'])
    assert.equal(await count(t),0,t);
  await assert.rejects(db.exec("update profiles set access_level='admin'"),/permission denied/);
  await assert.rejects(db.exec("select admin_question_key('q')"),/insufficient_privilege|permission denied/);
  await assert.rejects(db.exec("insert into chapters values ('new','A1','Test','Test',1,false)"),/row-level security/);
  await db.exec(`reset role;
    insert into katakita_private.admin_invites(email) values ('test@example.com');
    update auth.users set email='test@example.com',raw_user_meta_data='{"access_level":"admin"}' where id='${other}';
    set role authenticated;`);
  assert.equal((await row('select is_kilinggo_admin() as allowed')).allowed,false);
  await db.exec(`reset role; update auth.users set email_confirmed_at=now() where id='${other}';
    set role authenticated;`);
  assert.equal((await row('select is_kilinggo_admin() as allowed')).allowed,true);
  await db.exec(`insert into chapters values ('new','A1','Test','Test',1,false);
    select admin_save_question('{"id":"new","activity_id":"a","position":3,"kind":"choice","prompt":"Hello","options":["Halo","Hai"],"accepted":["Halo"],"explanation":"Sapaan"}');`);
  assert.deepEqual((await row("select admin_question_key('new') as key")).key.accepted,['Halo']);
  assert.equal(await count('lesson_attempts'),2);
  await db.exec("reset role; update chapters set position=100 where id in ('c','new')");
  await sql('drafts/curriculum.sql');
  await sql('drafts/a0-c01.sql');
  const totals=(await db.query(`select a.lesson_id,count(*) as n from activities a
    join questions q on q.activity_id=a.id join katakita_private.answer_keys k on k.question_id=q.id
    where a.lesson_id like 'a0-c01-%' and (q.kind <> 'choice' or q.options ? k.accepted[1])
    group by a.lesson_id`)).rows;
  assert.deepEqual(totals.map(t=>t.n),[5,5,5,5]);
  await db.exec('set role anon');
  for(const t of ['questions','activities','vocabulary','grammar_topics'])
    assert.equal(await count(t+" where id like 'a0-%'"),0);
  // Simulate publication only inside this disposable database.
  await db.exec('reset role');
  for(const t of ['chapters','units','lessons','themes','vocabulary','grammar_topics'])
    await db.exec("update "+t+" set published=true where id like 'a0-%'");
  await db.exec(`set role authenticated; set app.uid='${user}'`);
  const answers=[
    ['name','letter','spell','repeat','please'],
    ['How','do','spell','R-A-N-I.','Rani'],
    ['Mia','Ben','Lina','Dani','Nina'],
    ['How do you spell your name?','Sari','repeat','please','How do you spell Bali?']
  ];
  for(const [i,id] of ['u1-l1','u1-l2','u2-l1','u2-l2'].entries()){
    const values=Object.fromEntries(answers[i].map((a,j)=>['a0-spell-q'+(5*i+j+1),a]));
    const attempt=await row(`select * from submit_lesson('a0-c01-${id}',gen_random_uuid(),'${JSON.stringify(values)}')`);
    assert.equal(attempt.correct_count,5);
  }
  console.log('PASS: A0 chapter 1 draft isolation and grading for 20 questions');
  console.log('PASS: migration, visibility, grading, retries, progress, isolation, admin verification & question keys');
} catch(e) { console.error(e.message,e.where,e.position); process.exitCode=1; }
finally { await db.close(); }
