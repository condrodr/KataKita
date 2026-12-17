-- Run once after curriculum.sql in Dev. Refuse existing content or published lessons.
begin;
do $$
begin
  if (select count(*) from public.lessons l join public.units u on u.id=l.unit_id
      join public.chapters c on c.id=u.chapter_id where c.id='a0-c01' and c.level_id='A0'
      and not (c.published or u.published or l.published)
      and l.id in ('a0-c01-u1-l1','a0-c01-u1-l2','a0-c01-u2-l1','a0-c01-u2-l2')
      and not exists(select from public.activities a where a.lesson_id=l.id)) <> 4
  then raise exception 'Expected four empty A0 chapter 1 drafts'; end if;
end $$;

insert into public.themes(id,level_id,title,category,emoji,sort_order,published)
values ('a0-spelling','A0','Names and spelling','Nama dan ejaan','✏️',1,false);
insert into public.vocabulary(id,theme_id,english,indonesian,definition,definition_id,example,translation,sort_order,published)
select 'a0-'||word,'a0-spelling',word,meaning,en,id,example,translation,n,false from (values
 (1,'name','nama','What people call you.','Sebutan untuk seseorang.','My name is Kiki.','Nama saya Kiki.'),
 (2,'letter','huruf','One symbol in the alphabet.','Satu tanda dalam alfabet.','K is the first letter of my name.','K adalah huruf pertama nama saya.'),
 (3,'spell','mengeja','Say or write the letters of a word in order.','Menyebutkan atau menulis huruf secara berurutan.','Can you spell your name?','Bisakah kamu mengeja namamu?'),
 (4,'repeat','mengulangi','Say something again.','Mengatakan sesuatu sekali lagi.','Can you repeat that?','Bisa ulangi itu?'),
 (5,'please','tolong','A word that makes a request polite.','Kata untuk memperhalus permintaan.','Please speak slowly.','Tolong bicara pelan-pelan.')
) v(n,word,meaning,en,id,example,translation);
insert into public.grammar_topics(id,level_id,title,pattern,explanation,examples,published) values
('a0-how-spell','A0','Menanyakan ejaan','How do you spell + kata atau nama?',
'Mulai dengan How untuk menanyakan cara. Setelah do you, gunakan spell. Ganti bagian terakhir dengan hal yang ingin kamu eja.',
'[{"en":"How do you spell your name?","id":"Bagaimana cara mengeja namamu?"},{"en":"How do you spell Bali?","id":"Bagaimana cara mengeja Bali?"}]',false);
insert into public.activities(id,lesson_id,position,kind,title,vocabulary_id)
select 'a0-card-'||english,'a0-c01-u1-l1',sort_order,'vocabulary',english,id from public.vocabulary where theme_id='a0-spelling';
insert into public.activities(id,lesson_id,position,kind,title,grammar_id,content) values
('a0-spell-pattern','a0-c01-u1-l2',1,'grammar','Tanyakan ejaannya','a0-how-spell','{}'),
('a0-spell-talk','a0-c01-u1-l2',2,'dialogue','Kiki bertemu Rani',null,
'{"lines":[{"speaker":"Kiki","en":"How do you spell your name?","id":"Bagaimana cara mengeja namamu?"},{"speaker":"Rani","en":"R-A-N-I.","id":"R-A-N-I."},{"speaker":"Kiki","en":"Can you repeat that, please?","id":"Tolong ulangi sekali lagi, ya?"},{"speaker":"Rani","en":"Sure! R-A-N-I.","id":"Tentu! R-A-N-I."}]}'),
('a0-spell-final','a0-c01-u2-l2',1,'challenge','Buat kartu nama bersama Kiki',null,
'{"text":"Ucapkan My name is … dengan namamu sendiri, lalu eja satu per satu. Sekarang bantu Kiki mencatat nama teman baru."}');
insert into public.activities(id,lesson_id,position,kind,title,content)
select 'a0-listen-'||n,'a0-c01-u2-l1',n,'audio','Dengarkan nama '||n,jsonb_build_object('spelling',word)
from (values (1,'MIA'),(2,'BEN'),(3,'LINA'),(4,'DANI'),(5,'NINA')) v(n,word);

create temporary table practice(n int,activity text,pos int,prompt text,options jsonb,answers text[],why text,word text) on commit drop;
insert into practice values
(1,'card-name',1,'My ___ is Kiki.','["letter","name","please"]','{name}','Name berarti nama. Gunakan My name is … untuk memperkenalkan diri.','name'),
(2,'card-letter',1,'K adalah satu …','["name","spell","letter"]','{letter}','Letter berarti huruf. Kiki terdiri dari empat huruf.','letter'),
(3,'card-spell',1,'Kamu menyebut K-I-K-I. Apa kata kerja untuk kegiatan ini?','["spell","repeat","name"]','{spell}','Spell berarti mengeja huruf secara berurutan.','spell'),
(4,'card-repeat',1,'Suara temanmu terputus. Can you ___ that?','["letter","repeat","please"]','{repeat}','Gunakan repeat untuk meminta pengulangan.','repeat'),
(5,'card-please',1,'Lengkapi permintaan sopan. ___ speak slowly.','[]','{please}','Please di awal kalimat berarti tolong.','please'),
(6,'spell-pattern',1,'___ do you spell Bali?','["Who","How","Where"]','{How}','How menanyakan cara.','spell'),
(7,'spell-pattern',2,'How ___ you spell your name?','["do","is","are"]','{do}','Pakai do sebelum you dalam pertanyaan ini.','name'),
(8,'spell-pattern',3,'How do you ___ Kiki?','["spells","spelling","spell"]','{spell}','Setelah do you, gunakan bentuk dasar spell.','spell'),
(9,'spell-talk',1,'Apa jawaban yang memberi ejaan Rani?','["I am fine.","R-A-N-I.","Hello!"]','{R-A-N-I.}','Jawab dengan menyebutkan huruf satu per satu.',null),
(10,'spell-talk',2,'Ganti Bali dengan nama Rani. How do you spell ___?','[]','{Rani}','Nama yang ingin dieja diletakkan setelah spell.',null),
(16,'spell-final',1,'Kiki ingin tahu ejaan nama teman. Pilih pertanyaan yang tepat.','["Who are you?","How do you spell your name?","How are you?"]',array['How do you spell your name?'],'How do you spell …? dipakai untuk menanyakan ejaan.','spell'),
(17,'spell-final',2,'Teman menjawab S-A-R-I. Tulis namanya tanpa tanda hubung.','[]','{Sari}','Gabungkan S, A, R, dan I menjadi Sari.',null),
(18,'spell-final',3,'Huruf terakhir belum terdengar. Can you ___ that, please?','[]','{repeat}','Repeat meminta teman mengulang ucapannya.','repeat'),
(19,'spell-final',4,'Tambahkan kata sopan di akhir. Can you spell it, ___?','[]','{please}','Please juga bisa muncul di akhir permintaan.','please'),
(20,'spell-final',5,'Tanyakan cara mengeja Bali dalam bahasa Inggris.','[]',array['How do you spell Bali?','How do you spell Bali'],'Susun How do you spell lalu nama yang ingin dieja dan tanda tanya.','spell');
insert into practice
select 10+position,substr(id,4),1,'Ketik nama yang kamu dengar tanpa tanda hubung.','[]',array[content->>'spelling'],
'Ejaannya '||array_to_string(string_to_array(content->>'spelling',null),'-')||'.',null
from public.activities where lesson_id='a0-c01-u2-l1';
insert into public.questions(id,activity_id,position,kind,prompt,options,vocabulary_id,grammar_id)
select 'a0-spell-q'||n,'a0-'||activity,pos,case when n between 11 and 15 then 'listening'
 when options='[]' then 'blank' else 'choice' end,prompt,options,'a0-'||word,
case when n in (6,7,8,9,10,16,20) then 'a0-how-spell' end from practice;
insert into katakita_private.answer_keys select 'a0-spell-q'||n,answers,why from practice;
commit;
