import React,{useState,useEffect} from 'react';
import {tabs,groups,labels,types,fields,draft,payload,nameOf} from './catalog';
import {loadAdmin,saveItem,readKey} from './data';
import {supabase} from '../services/supabase';
import './admin.css';
import Pathway from './Pathway';

const icons=['▦','☷','Aa','G','◉','?','◎','↗','⚙'];
const date=value=>new Date(value).toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'});
const msg=e=>e.code==='23505'?'Urutan atau ID sudah dipakai. Pilih nilai lain.':e.message || 'Tidak dapat memproses permintaan.';
const short=id=>id?.slice(0,8);
function Overview({data,go}){
  const tasks=[
    ['chapters','Susun kurikulum','Atur bab, unit, lalu pelajaran.','curriculum'],
    ['themes','Bangun koleksi kata','Buat tema sebelum mengisi kosakata.','words'],
    ['activities','Rancang aktivitas','Hubungkan percakapan dan materi ke pelajaran.','activities'],
    ['questions','Siapkan soal','Tambahkan jawaban dan pembahasannya.','questions']
  ];
  const metrics=[['lessons','Pelajaran','curriculum'],['vocabulary','Kosakata','words'],['questions','Soal','questions'],['profiles','Akun','profiles']];
  const finished=data.lesson_attempts.filter(a=>a.passed).length;
  return <>
    <div className="metrics">{metrics.map(([table,label,key])=><button key={table} onClick={()=>go(key,table)}>
      <span>{label} ↗</span><b>{data[table].length.toLocaleString('id-ID')}</b>
    </button>)}</div>
    <div className="admin-columns">
      <section className="panel"><h2>Persiapan materi</h2>
        {tasks.map(([table,title,copy,key],i)=><button key={table} className="task" onClick={()=>go(key,key==='curriculum'?'pathway':table)}>
          <i>{data[table].length?'✓':i+1}</i><span><b>{title}</b><small>{copy}</small></span>→
        </button>)}
      </section>
      <section className="panel"><h2>Hasil belajar</h2>
        <p>{data.lesson_attempts.length?finished+' dari '+data.lesson_attempts.length+' percobaan lulus.':'Belum ada percobaan yang dikirim ke database.'}</p>
        <button className="link-btn" onClick={()=>go('lesson_attempts')}>Lihat laporan →</button>
        <hr/><h2>Materi draf</h2>
        {['chapters','lessons','grammar_topics','vocabulary'].map(t=><div className="line" key={t}>{labels[t]}<b>{data[t].filter(r=>!r.published).length}</b></div>)}
      </section>
    </div>
  </>;
}

function Editor({table,row,data,close,saved}){
  const [form,set]=useState(()=>draft(table,row));
  const [error,fail]=useState('');
  const [busy,wait]=useState(false);
  async function submit(e){
    e.preventDefault();wait(true);fail('');
    try {await saveItem(table,payload(table,form),!!row.id);saved();}
    catch(err){fail(msg(err));wait(false);}
  }
  return <form className="panel editor" onSubmit={submit}>
    <h2>{row.id?'Ubah':'Tambah'} {labels[table]}</h2>
    {['activities','questions'].includes(table) && <p>Aktivitas dan soal mengikuti status terbit pelajaran, unit, dan bab. Gunakan pelajaran draf selama menyusun materi.</p>}
    {fields[table].map(([key,label,type,optional])=>{
      if(key==='spelling' && form.kind!=='audio') return null;
      const input={id:'field-'+key,required:!optional,value:form[key]??'',onChange:e=>set({...form,[key]:e.target.value})};
      if(key==='body'&&form.kind==='dialogue') label='Percakapan · Nama | Kalimat Inggris | Arti (satu dialog per baris)';
      const opts=Array.isArray(type)?type.map(k=>[k,types[k]]):data[type]?.map(r=>[r.id,nameOf(r)+' · '+(r.level_id||short(r.id))]);
      if(type==='check') return <label key={key} className="check"><input type="checkbox" checked={!!form[key]} onChange={e=>set({...form,[key]:e.target.checked})}/>{label}</label>;
      return <label key={key}>{label}{optional?' (opsional)':''}
        {opts?<select {...input}><option value="">{opts.length?'Pilih…':'Belum ada '+labels[type]}</option>
          {opts.map(([id,text])=><option key={id} value={id}>{text}</option>)}</select>
          :type==='area'?<textarea {...input} rows={3} placeholder={key==='body'&&form.kind==='dialogue'?'Kiki | Hello! | Halo!':''}/>
          :<input {...input} type={type||'text'} min={type==='number'?1:undefined} max={key==='pass_percent'?100:undefined}/>}
      </label>;
    })}
    {error && <p role="alert">{error}</p>}
    <div className="line"><button type="button" className="link-btn" disabled={busy} onClick={close}>Batal</button>
    <button className="save" disabled={busy}>{busy?'Menyimpan…':'Simpan'}</button></div>
  </form>;
}

function Records({table,data,saved}){
  const [query,search]=useState('');
  const [limit,more]=useState(20);
  const [row,edit]=useState(null);
  const [error,fail]=useState('');
  const [loading,setLoading]=useState(false);
  const users=Object.fromEntries(data.profiles.map(u=>[u.id,u.display_name+' · '+short(u.id)]));
  const lessons=Object.fromEntries(data.lessons.map(l=>[l.id,l.title]));
  const parents={chapter_id:'chapters',unit_id:'units',lesson_id:'lessons',activity_id:'activities'};
  function describe(r){
    if(table==='profiles') return [users[r.id],date(r.created_at),r.access_level];
    if(table==='lesson_attempts') return [users[r.user_id] || short(r.user_id),lessons[r.lesson_id]+' · '+date(r.submitted_at),r.correct_count+'/'+r.total+(r.passed?' · Lulus':' · Ulang')];
    const parent=Object.keys(parents).find(k=>r[k]);
    const context=parent?nameOf(data[parents[parent]].find(p=>p.id===r[parent])):r.level_id || r.label;
    return [nameOf(r),[context,types[r.kind],r.position && 'Urutan '+r.position].filter(Boolean).join(' · '),
      'published' in r?(r.published?'Terbit':'Draf'):r.outcome || ''];
  }
  async function start(r){
    setLoading(true);fail('');
    try {edit(table==='questions'?{...r,...await readKey(r.id)}:r);}
    catch(e){fail(msg(e));} finally {setLoading(false);}
  }
  if(row) return <Editor table={table} row={row} data={data} close={()=>edit(null)} saved={saved}/>;
  const rows=data[table].map(r=>[r,...describe(r)]).filter(([, ...values])=>values.join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  return <div className="panel">
    <div className="line"><h2>{labels[table]||tabs[table]} ({rows.length})</h2>
    {fields[table] && <button className="save" onClick={()=>edit({})} disabled={loading}>+ Tambah</button>}</div>
    <input type="search" aria-label="Cari data" placeholder="Cari data…" value={query} onChange={e=>{search(e.target.value);more(20)}}/>
    {error && <p role="alert">{error}</p>}
    {table==='lesson_attempts' && <p>Hasil dari pengiriman pelajaran ke Supabase. Nilai latihan lokal tidak disertakan.</p>}
    {!rows.length && <p>{query?'Tidak ada hasil.':'Belum ada data.'}</p>}
    {rows.slice(0,limit).map(([r,title,detail,status])=><div className="record" key={(r.user_id||'')+r.id}>
      <div><b>{title}</b><small>{detail}</small></div><span>{status}</span>
      {fields[table] && <button disabled={loading} className="link-btn" onClick={()=>start(r)}>Ubah</button>}
    </div>)}
    {limit<rows.length && <button className="link-btn" onClick={()=>more(limit+20)}>Muat lainnya</button>}
  </div>;
}

function Settings({user}){
  const [message,set]=useState('');
  return <form className="panel editor" onSubmit={async e=>{
    e.preventDefault(); const form=e.currentTarget;
    const {error}=await supabase.auth.updateUser({password:form.elements.password.value});
    set(error?error.message:'Kata sandi disimpan.'); if(!error) form.reset();
  }}>
    <h2>Akun admin</h2>
    <p>{user.email}</p>
    <label>Kata sandi baru<input type="password" name="password" autoComplete="new-password" minLength={10} required/></label>
    <small>Gunakan minimal 10 karakter. Setelah menerima undangan, buat kata sandi untuk login berikutnya.</small>
    <button className="save">Simpan kata sandi</button>
    <p role="status">{message}</p>
  </form>;
}

export default function Dashboard({user,back,logout,Vocabulary}){
  const [tab,select]=useState('overview');
  const [level,choose]=useState('A0');
  const [table,show]=useState(null);
  const [data,setData]=useState(null);
  const [version,refresh]=useState(0);
  const [error,fail]=useState('');
  const [notice,notify]=useState('');
  useEffect(()=>{
    let active=true;
    setData(null);fail('');
    loadAdmin().then(rows=>{if(active)setData(rows)}).catch(e=>{if(active)fail(msg(e))});
    return ()=>{active=false};
  },[version]);
  function go(key,sub){
    select(key);show(sub||groups[key]?.[0]||key);notify('');window.scrollTo(0,0);
  }
  const saved=()=>{notify('Perubahan tersimpan.');refresh(v=>v+1)};
  return <div className="studio">
    <aside>
      <button className="brand brand-button" onClick={back}><img src="/kiki-face.webp" alt="" width="44" height="44"/><strong>Kilinggo</strong></button>
      <select className="admin-mobile-menu" aria-label="Pilih menu admin" value={tab} onChange={e=>go(e.target.value)}>
        {Object.entries(tabs).map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select>
      <nav aria-label="Menu admin">{Object.entries(tabs).map(([key,label],i)=>
        <button key={key} aria-current={key===tab?'page':undefined} onClick={()=>go(key)}><i>{icons[i]}</i>{label}</button>)}</nav>
      <button className="link-btn" onClick={back}>← Ruang belajar</button>
    </aside>
    <main>
      <header><div><small>ADMIN KILINGGO · {import.meta.env.KATAKITA.stage.toUpperCase()}</small>
        <h1>{tabs[tab]}</h1></div><button className="link-btn" onClick={logout}>Keluar</button></header>
      {notice && <p role="status">{notice}</p>}
      {error?<div className="panel"><p role="alert">{error}</p><button className="save" onClick={()=>refresh(v=>v+1)}>Coba lagi</button></div>
      :!data?<p role="status">Memuat dashboard…</p>
      :tab==='overview'?<Overview data={data} go={go}/>
      :tab==='settings'?<Settings user={user}/>
      :<>
        {groups[tab] && <div className="switches">{groups[tab].map(t=>
          <button key={t} aria-current={table===t?'page':undefined} onClick={()=>go(tab,t)}>{t==='pathway'?'Peta belajar':labels[t]}</button>)}</div>}
        {table==='pathway'?<Pathway data={data} level={level} choose={choose} Editor={Editor} saved={saved}/>:
        table==='vocabulary' ? data.themes.length?<Vocabulary data={data} saved={saved}/>:
          <section className="panel"><p>Buat tema terlebih dahulu untuk menampung kosakata.</p>
          <button className="save" onClick={()=>go('words','themes')}>Kelola tema</button></section>
          :<Records key={table} table={table} data={data} saved={saved}/>}
      </>}
    </main>
  </div>;
}
