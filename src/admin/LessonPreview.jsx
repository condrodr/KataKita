import React,{useEffect,useState} from 'react';
import {readKey} from './data';

function Listen({text}){
  const [failed,fail]=useState(false);
  useEffect(()=>()=>window.speechSynthesis?.cancel(),[]);
  function play(){
    if(!window.speechSynthesis) return fail(true);
    window.speechSynthesis.cancel();
    const speech=new SpeechSynthesisUtterance(text);
    speech.lang='en-US';
    speech.rate=0.78;
    speech.onerror=e=>{if(!['interrupted','canceled'].includes(e.error)) fail(true)};
    window.speechSynthesis.speak(speech);
  }
  return <><button type="button" className="link-btn" onClick={play}>▶ Dengarkan</button>
    {failed && <p role="alert">Suara tidak tersedia di perangkat ini. Teks audio · {text}</p>}</>;
}

const normalize=s=>s.trim().toLowerCase();
function Exercise({q,result,record}){
  const [answer,set]=useState('');
  const [busy,wait]=useState(false);
  const [error,fail]=useState('');
  async function check(event){
    event.preventDefault();
    if(!answer.trim()||busy) return;
    wait(true);fail('');
    try{
      const key=await readKey(q.id);
      if(!key?.accepted?.length) throw Error('Kunci jawaban belum tersedia.');
      record({correct:key.accepted.some(x=>normalize(x)===normalize(answer)),answer,
        expected:key.accepted[0],why:key.explanation});
    }catch(e){fail(e.message)}finally{wait(false)}
  }
  return <form className="try-question" onSubmit={check}>
    <strong>{q.position}. {q.prompt}</strong>
    {q.image_url && <img src={q.image_url} alt="Gambar soal"/>}
    {q.audio_url && <audio controls src={q.audio_url}/>}
    {q.options?.length ? <div className="try-options">{q.options.map((x,i)=>
      <button type="button" key={i} disabled={busy||!!result} aria-pressed={(result?.answer??answer)===x}
        onClick={()=>set(x)}>{x}</button>)}</div> :
      <input aria-label="Jawaban" required autoComplete="off" placeholder="Tulis jawaban…" disabled={busy||!!result}
        value={result?.answer??answer} onChange={e=>set(e.target.value)}/>}
    {error && <p role="alert">{error}</p>}
    {result?<div className={result.correct?'try-good':'try-review'} role="status">
      <b>{result.correct?'Benar!':'Jawaban yang tepat · '+result.expected}</b><p>{result.why}</p>
    </div>:<button className="save" disabled={busy||!answer.trim()}>{busy?'Memeriksa…':'Periksa'}</button>}
  </form>;
}

export default function LessonPreview({data,lesson,close}){
  const [index,move]=useState(0);
  const [results,save]=useState({});
  const [round,restart]=useState(0);
  const activities=data.activities.filter(a=>a.lesson_id===lesson.id);
  const activity=activities[index];
  const {content,title,grammar_id,vocabulary_id}=activity;
  const word=data.vocabulary.find(w=>w.id===vocabulary_id);
  const grammar=data.grammar_topics.find(g=>g.id===grammar_id);
  const questions=data.questions.filter(q=>activities.some(a=>a.id===q.activity_id));
  const current=questions.filter(q=>q.activity_id===activity.id);
  const correct=Object.values(results).filter(r=>r.correct).length;
  const complete=questions.length>0 && questions.every(q=>results[q.id]);
  const last=index===activities.length-1;
  function go(n){move(n);window.scrollTo(0,0)}
  return <section className="panel try-lesson">
    <div className="line"><button className="link-btn" onClick={close}>← Peta belajar</button>
      <small>Pratinjau · Nilai tidak disimpan</small></div>
    <h2>{lesson.title}</h2>
    <div className="line"><b>Aktivitas {index+1} dari {activities.length}</b>
      <small>{Object.keys(results).length} dari {questions.length} soal dijawab</small></div>
    <progress value={index+1} max={activities.length}/>
    <div className="try-content" key={activity.id}>
      <h3>{title}</h3>
      {word && <><b>{word.english} · {word.indonesian}</b><Listen text={word.english}/>
        <div>{word.example}</div><small>{word.translation}</small></>}
      {grammar && <><b>{grammar.pattern}</b><p>{grammar.explanation}</p>
        {grammar.examples.map((x,i)=><p key={i}>{x.en}<small>{x.id}</small></p>)}</>}
      {content.lines?.map((x,i)=><p key={i}><b>{x.speaker}</b> · {x.en}<small>{x.id}</small></p>)}
      {content.text && <p>{content.text}</p>}
      {content.spelling && <Listen text={Array.from(content.spelling).join('. ')+'.'}/>}
    </div>
    {current.map(q=><Exercise key={round+'-'+q.id} q={q} result={results[q.id]}
      record={r=>save(prev=>({...prev,[q.id]:r}))}/>)}
    {last && complete && <div role="status" className="try-content">
      <b>{correct} dari {questions.length} benar · {correct*100>=lesson.pass_percent*questions.length?'Lulus':'Perlu latihan'}</b>
      <small>Batas lulus {lesson.pass_percent}%</small></div>}
    <div className="line">
      <button className="link-btn" disabled={!index} onClick={()=>go(index-1)}>← Sebelumnya</button>
      {last?<button className="save" onClick={()=>{save({});restart(round+1);go(0)}}>Ulangi pelajaran</button>:
        <button className="save" onClick={()=>go(index+1)}>Berikutnya →</button>}
    </div>
  </section>;
}
