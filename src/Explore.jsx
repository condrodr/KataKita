import React, {useState} from 'react';

export const routes = {
  landing: '/', beginner: '/belajar-bahasa-inggris-dari-nol',
  dictionary: '/kamus-bahasa-inggris', catalog: '/kosakata-bahasa-inggris',
  exercises: '/latihan-bahasa-inggris', about: '/tentang-kilinggo',
  home: '/app/beranda', levels: '/app/belajar', practice: '/app/latihan',
  progress: '/app/progres', profile: '/app/profil', admin: '/admin'
};
export const titles = {
  landing:'Belajar Bahasa Inggris Gratis dari Nol', beginner:'Bahasa Inggris untuk Pemula',
  dictionary:'Kamus Bahasa Inggris dan Indonesia', catalog:'Kosakata Bahasa Inggris per Tema',
  exercises:'Latihan Bahasa Inggris Gratis', about:'Tentang Kilinggo', home:'Beranda Belajar',
  levels:'Jalur Belajar', practice:'Ruang Latihan', progress:'Progres Belajar',
  profile:'Profil', admin:'Kelola Kosakata', quiz:'Kuis'
};

export function Link({to, go, children, ...props}) {
  return <a {...props} href={routes[to]} onClick={e=>{
    if(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    e.preventDefault(); go(to);
  }}>{children}</a>;
}

const links = {beginner:'Pemula', catalog:'Kosakata', exercises:'Latihan', dictionary:'Kamus', about:'Tentang'};
export function Site({page,go,brand,children}) {
  return <div className="site">
    <header className="site-nav">
      {brand}
      <Link go={go} to="home" className="go">Ruang belajar ↗</Link>
      <nav aria-label="Jelajahi Kilinggo">
        {Object.entries(links).map(([key,label])=><Link key={key} go={go} to={key} aria-current={page===key?'page':undefined}>{label}</Link>)}
      </nav>
    </header>
    <main>{children}</main>
  </div>;
}

export function Landing({go,beginner,themes,open,play}) {
  const starter=['greetings','numbers','colors'].map(id=>themes.find(t=>t.id===id)).filter(Boolean);
  const examples=starter.length ? starter : themes.slice(0,3);
  return <div className="welcome">
    <section className="welcome-intro">
      <div>
        <span className="overline">{beginner?'LANGKAH PERTAMA · A1':'BELAJAR BAHASA INGGRIS DARI NOL'}</span>
        <h1>{beginner?<>Mulai dari<br/><em>sapaan.</em></>:<>Dari Kata,<br/><em>Jadi Bisa.</em></>}</h1>
        <p>{beginner?'Dengarkan sapaan, tirukan pengucapannya, lalu coba perkenalkan dirimu.':'Belajar bareng Kiki lewat kosakata sehari-hari, contoh kalimat, dan latihan singkat. Gratis, tanpa perlu daftar.'}</p>
        <div className="actions">
          {beginner?<button className="go" onClick={()=>open(examples[0])}>Mulai tema pertama →</button>:<Link go={go} to="home" className="go">Mulai belajar gratis →</Link>}
          <Link go={go} to={beginner?'dictionary':'catalog'}>{beginner?'Buka kamus':'Lihat semua tema'}</Link>
        </div>
      </div>
      <div className="welcome-art">
        <img src="/kiki-wave.webp" alt="Kiki menyapa sambil membawa buku"/>
        <button onClick={()=>play('Hello!')} aria-label="Dengarkan Hello">Hello! <span>▶</span></button>
      </div>
    </section>
    <section className="starter">
      <h2>{beginner?'Tiga tema untuk memulai':'Coba satu tema'}</h2>
      <div>{examples.map(t=><button key={t.id} onClick={()=>open(t)}>
        <span style={{background:t.color}}>{t.emoji}</span>
        <div><b>{t.subtitle || t.title}</b><small>{t.words.length} kata · {t.level || 'A1'}</small></div>→
      </button>)}</div>
    </section>
  </div>;
}

export function Dictionary({themes,open,play}) {
  const [query,setQuery]=useState('');
  const [limit,setLimit]=useState(12);
  const q=query.trim().toLowerCase();
  const found=themes.flatMap(theme=>theme.words.map((word,index)=>({theme,word,index})))
    .filter(({word})=>[word.en,word.idn].some(v=>v.toLowerCase().includes(q)))
    .sort((a,b)=>Number(b.word.en.toLowerCase()===q)-Number(a.word.en.toLowerCase()===q));
  return <section className="page dictionary">
    <h1>Kamus Bahasa Inggris</h1>
    <input type="search" aria-label="Cari kata Inggris atau Indonesia" placeholder="Cari kata, misalnya apple atau apel" value={query} onChange={e=>{setQuery(e.target.value);setLimit(12)}}/>
    <p role="status">{found.length?found.length+' hasil':'Kata belum tersedia. Coba ejaan atau kata lain.'}</p>
    {found.slice(0,limit).map(({word,theme,index})=><article key={theme.id+'-'+word.id}>
      <button className="listen-word" aria-label={'Dengarkan '+word.en} onClick={()=>play(word.en)}>▶</button>
      <div><b>{word.en}</b> · {word.idn}<p>{word.example}</p><small>{word.translation}</small></div>
      <button className="text-button" onClick={()=>open(theme,index)}>Pelajari →</button>
    </article>)}
    {found.length>limit && <button className="go" onClick={()=>setLimit(limit+12)}>Tampilkan lainnya</button>}
  </section>;
}
