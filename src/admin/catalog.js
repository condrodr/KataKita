export const tabs = {
  overview:'Ringkasan', curriculum:'Kurikulum', words:'Kosakata', grammar_topics:'Grammar',
  activities:'Aktivitas', questions:'Bank soal', profiles:'Peserta', lesson_attempts:'Laporan', settings:'Pengaturan'
};
export const labels = {levels:'Level', chapters:'Bab',units:'Unit', lessons:'Pelajaran',themes:'Tema',
  vocabulary:'Kosakata',grammar_topics:'Grammar', activities:'Aktivitas', questions:'Soal'};
export const groups={curriculum:['pathway','levels','chapters','units','lessons'],words:['themes','vocabulary']};
export const types={
  vocabulary:'Kosakata',grammar:'Grammar',dialogue:'Percakapan',story:'Cerita',audio:'Audio',quiz:'Kuis',challenge:'Tantangan',
  choice:'Pilihan ganda',letters:'Susun huruf',listening:'Listening',sentence:'Susun kalimat',blank:'Isian',
  dictation:'Dikte',correction:'Koreksi kalimat'
};
const title=['title','Judul'], objective=['objective','Tujuan belajar','area'], position=['position','Urutan','number'];
const level=['level_id','Level','levels'], published=['published','Terbitkan','check'];
const refs=[['vocabulary_id','Kosakata terkait','vocabulary',true],['grammar_id','Grammar terkait','grammar_topics',true]];
export const fields={
  themes:[level,title,['category','Nama Indonesia'],['emoji','Emoji','text',true],['sort_order','Urutan','number'],published],
  chapters:[level,title,objective,position,published],
  units:[['chapter_id','Bab','chapters'],title,position,published],
  lessons:[['unit_id','Unit','units'],title,objective,position,['pass_percent','Nilai lulus (%)','number'],published],
  grammar_topics:[level,title,['pattern','Pola kalimat'],['explanation','Penjelasan','area'],
    ['examples','Contoh bahasa Inggris | Arti (satu pasangan per baris)','area',true],published],
  activities:[['lesson_id','Pelajaran','lessons'],title,position,
    ['kind','Jenis aktivitas',['vocabulary','grammar','dialogue','story','audio','quiz','challenge']],
    ...refs,['body','Isi aktivitas','area',true],['spelling','Nama untuk dieja dengan suara (contoh MIA)','text',true]],
  questions:[['activity_id','Aktivitas','activities'],position,
    ['kind','Jenis soal',['choice','letters','listening','sentence','blank','dictation','dialogue','correction']],
    ['prompt','Pertanyaan','area'],['options','Pilihan (satu per baris)','area',true],
    ['accepted','Jawaban benar (satu alternatif per baris)','area'],['explanation','Pembahasan','area'],
    ...refs,['audio_url','URL audio','url',true],['image_url','URL gambar','url',true]]
};
export const nameOf=r=>r?.title || r?.english || r?.prompt || r?.display_name || (r?.name ? r.id+' · '+r.name : r?.id);
export const lines=s=>String(s || '').split('\n').map(x=>x.trim()).filter(Boolean);
function pairs(text,keys){
  return lines(text).map(line=>{
    const values=line.split('|').map(x=>x.trim());
    if(values.length!==keys.length || values.some(x=>!x)) throw Error('Pisahkan setiap bagian dengan tanda | sesuai contoh.');
    return Object.fromEntries(keys.map((k,i)=>[k,values[i]]));
  });
}
export function draft(table,row={}){
  const content=row.content||{};
  return {published:false,position:1,pass_percent:80,sort_order:1,kind:table==='questions'?'choice':'dialogue',...row,
    spelling:content.spelling||'',
    examples:row.examples?.map(x=>[x.en,x.id].join(' | ')).join('\n'),
    body:content.lines?.map(x=>[x.speaker,x.en,x.id].join(' | ')).join('\n') || content.text || '',
    options:row.options?.join('\n'),accepted:row.accepted?.join('\n')};
}
export function payload(table,form){
  const item={id:form.id||crypto.randomUUID()};
  for(const [key,label,type,optional] of fields[table]){
    const value=typeof form[key]==='string'?form[key].trim():form[key];
    if(!optional && (value==null || value==='')) throw Error('Lengkapi '+label+'.');
    item[key]=type==='number'?Number(value):value===''||value===undefined?null:value;
  }
  if(table==='grammar_topics') item.examples=pairs(item.examples,['en','id']);
  if(table==='activities'){
    if(item.kind==='vocabulary'&&!item.vocabulary_id || item.kind==='grammar'&&!item.grammar_id)
      throw Error('Pilih materi terkait untuk aktivitas ini.');
    if(item.kind==='dialogue'&&!item.body) throw Error('Isi setidaknya satu baris percakapan.');
    item.content={...form.content};
    delete item.content.spelling;
    if(item.kind==='audio' && item.spelling){
      if(!/^[a-z]+$/i.test(item.spelling)) throw Error('Gunakan huruf A sampai Z tanpa tanda hubung.');
      item.content.spelling=item.spelling.toUpperCase();
    }
    delete item.spelling;
    delete item.content.lines; delete item.content.text;
    if(item.kind==='dialogue') item.content.lines=pairs(item.body,['speaker','en','id']);
    else if(item.body) item.content.text=item.body;
    delete item.body;
  }
  if(table==='questions'){
    item.options=lines(item.options); item.accepted=lines(item.accepted);
    if(item.kind==='choice' && (new Set(item.options).size<2 || !item.accepted.every(x=>item.options.includes(x))))
      throw Error('Masukkan dua pilihan berbeda atau lebih dan salin jawaban benar dari pilihan.');
  }
  return item;
}
