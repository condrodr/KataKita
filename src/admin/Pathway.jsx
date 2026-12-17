import React,{useState} from 'react';
import LessonPreview from './LessonPreview';

export default function Pathway({data,level,choose,Editor,saved}){
  const [editing,edit]=useState(null);
  const [preview,show]=useState(null);
  const [expanded,expand]=useState(null);
  const [query,search]=useState('');
  const chapters=data.chapters.filter(c=>c.level_id===level);
  const q=query.trim().toLowerCase();
  const matching=s=>s.toLowerCase().includes(q);
  const tree=chapters.map(c=>({...c,units:data.units.filter(u=>u.chapter_id===c.id)
    .map(u=>({...u,lessons:data.lessons.filter(l=>l.unit_id===u.id)}))}));
  const visible=tree.filter(c=>matching(c.title+' '+c.objective)||
    c.units.some(u=>matching(u.title)||u.lessons.some(l=>matching(l.title+' '+l.objective))));
  const current=data.levels.find(l=>l.id===level);
  const units=tree.flatMap(c=>c.units);
  const lessons=units.flatMap(u=>u.lessons);
  if(preview) return <LessonPreview data={data} lesson={preview} close={()=>show(null)}/>;
  if(editing) return <Editor table={editing.table} row={editing.row} data={data} saved={saved} close={()=>edit(null)}/>;
  const change=(table,id)=>edit({table,row:data[table].find(r=>r.id===id)});
  return <section className="pathway panel">
    <div className="level-pills" aria-label="Pilih level">{data.levels.map(l=>
      <button key={l.id} aria-pressed={l.id===level} onClick={()=>{choose(l.id);expand(null);search('')}}>{l.id}</button>)}</div>
    <h2>{level} · {current?.label}</h2>
    <p>{level==='A0'?'Tahap persiapan internal Kilinggo sebelum A1.':current?.outcome}</p>
    <div className="path-summary">{chapters.length} bab · {units.length} unit · {lessons.length} pelajaran</div>
    <input type="search" placeholder="Cari bab atau kata…" aria-label="Cari dalam level" value={query} onChange={e=>{search(e.target.value);expand(null)}}/>
    {!visible.length && <p>{q?'Tidak ada hasil pada level ini.':'Belum ada bab pada level ini.'}</p>}
    {visible.map((c,i)=>{
      const open=expanded===null?(!!q||i===0):expanded===c.id;
      return <article key={c.id}>
        <button className="chapter-title" aria-expanded={open} onClick={()=>expand(open?'':c.id)}>
          <span>{c.position}</span><b>{c.title}</b><small>{c.published?'Terbit':'Draf'}</small>{open?'−':'+'}
        </button>
        {open && <div className="chapter-body">
          <div className="path-entry"><p>{c.objective}</p><button className="link-btn" onClick={()=>change('chapters',c.id)}>Ubah bab</button></div>
          {c.units.map(u=><section key={u.id}>
            <div className="path-entry"><b>Unit {u.position} · {u.title}</b><button className="link-btn" onClick={()=>change('units',u.id)}>Ubah unit</button></div>
            {u.lessons.map(l=>{
              const count=data.activities.filter(a=>a.lesson_id===l.id).length;
              return <div key={l.id} className="path-lesson">
                <div><b>{u.position}.{l.position}　{l.title}</b><small>{l.objective}</small>
                  <small>{count?count+' aktivitas':'Belum ada aktivitas'} · {c.published && u.published && l.published?'Terbit':'Belum tampil'}</small>
                </div><div className="lesson-actions">
                  {!!count && <button className="save" onClick={()=>{show(l);window.scrollTo(0,0)}}>Pratinjau</button>}
                  <button className="link-btn" onClick={()=>change('lessons',l.id)}>Ubah →</button>
                </div>
              </div>;
            })}
          </section>)}
        </div>}
      </article>;
    })}
  </section>;
}
