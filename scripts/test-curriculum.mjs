import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '../node_modules/.db-test/node_modules/@electric-sql/pglite/dist/index.js';

const db=new PGlite();
const load=file=>db.exec(readFileSync(new URL('../supabase/'+file,import.meta.url),'utf8'));
try {
  await db.exec('create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql as $$ select null::uuid $$;');
  for(const f of ['schema.sql','seed-levels.sql','migrations/20261217000100_learning.sql','migrations/20261217000200_admin.sql','drafts/curriculum.sql']) await load(f);
  await db.exec("update chapters set title='Edited' where id='a0-c01'");
  await load('drafts/curriculum.sql');
  assert.equal((await db.query("select title from chapters where id='a0-c01'")).rows[0].title,'Edited');
  const totals=await db.query('select level_id,count(distinct c.id) as chapters,count(distinct u.id) as units,count(l.id) as lessons from chapters c join units u on c.id=u.chapter_id join lessons l on l.unit_id=u.id group by 1 order by 1');
  assert.deepEqual(totals.rows.map(r=>[r.chapters,r.units,r.lessons]),[10,13,6,6,6,6,6].map(n=>[n,n*2,n*4]));
  await db.exec('set role anon');
  for(const table of ['chapters','units','lessons']) assert.equal((await db.query('select * from '+table)).rows.length,0);
  console.log('PASS: 53 chapters, 106 units, 212 lessons, draft visibility and repeat import');
} finally {await db.close()}
