import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { themes as localThemes } from './data/vocabulary';
import { levels, totalTarget } from './data/levels';
import { themeCatalog } from './data/catalog';
import { recoveryCallback, supabase, fetchVocabulary, getCurrentUser, signIn, signOut, signUp, saveVocabulary, removeVocabulary, searchWikimediaImages } from './services/supabase';
import './styles.css';
import { Landing, Site, Dictionary, routes, titles } from './Explore';
import './explore.css';

const STORAGE_KEY = 'katakita-progress-v1';
const Dashboard = React.lazy(()=>import('./admin/Dashboard'));
const EMPTY_PROGRESS = { learned: {}, scores: {} };
let themes = localThemes;

const sanitizeBreakdown = (value, fallback = []) => {
  if (!Array.isArray(value)) return fallback;
  const clean = value
    .filter(item => Array.isArray(item) && item.length >= 2)
    .map(([english, indonesian]) => [String(english || '').trim(), String(indonesian || '').trim()])
    .filter(([english, indonesian]) => english && indonesian);
  return clean.length ? clean : fallback;
};

const normalizeThemes = rows => rows?.map(row => {
  const localTheme = localThemes.find(t => t.id === row.id);
  return { ...localTheme, ...row, title: row.title || localTheme?.title, subtitle: row.category || localTheme?.subtitle, level: row.level_id || localTheme?.level, words: (row.vocabulary || []).filter(word => word.published !== false).map(word => {
    const en = word.english || '';
    const localWord = localTheme?.words.find(item => item.id === word.id || `${row.id}-${item.id}` === word.id);
    // Supabase is the source of truth. Local content is only a fallback for incomplete rows.
    const idn = word.indonesian || localWord?.idn || '';
    const example = word.example || localWord?.example || '';
    const translation = word.translation || localWord?.translation || '';
    const breakdown = sanitizeBreakdown(word.breakdown, localWord?.breakdown || []);
    return { ...localWord, ...word, id: word.id || localWord?.id, en: en || localWord?.en || '', idn, example, translation,
      definition: word.definition || localWord?.definition || '', definitionId: word.definition_id || localWord?.definitionId || '',
      image_url: word.image_url || localWord?.image_url || '', breakdown };
  }) };
}) || [];
const isUsableWord = word => Boolean(word?.id && word?.en?.trim() && word?.idn?.trim() && word?.definition?.trim() && word?.definitionId?.trim() && word?.example?.trim() && word?.translation?.trim() && Array.isArray(word?.breakdown) && word.breakdown.length);
const themePath = theme => `/tema/${encodeURIComponent(theme.id)}`;
const levelWordTotal = level => level.themeIds.reduce((sum, id) => sum + (themes.find(theme => theme.id === id)?.words.length || 0), 0);
const normalizeQuizAnswer = value => String(value ?? '').trim().toLocaleLowerCase().replace(/\s+/g, ' ').replace(/[.!?]+$/g, '');

const Icon = ({ name, size = 22 }) => {
  const paths = {
    home: <><path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10M9 20v-6h6v6"/></>,
    grid: <><rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/></>,
    chart: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></>,
    user: <><circle cx="12" cy="8" r="4"/><path d="M4 21c.7-4 3.4-6 8-6s7.3 2 8 6"/></>,
    info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></>,
    volume: <><path d="M5 10H2v4h3l5 4V6l-5 4Z"/><path d="M14 9c1.6 1.6 1.6 4.4 0 6M17 6c3.3 3.3 3.3 8.7 0 12"/></>,
    arrow: <><path d="m9 18 6-6-6-6"/></>,
    back: <><path d="m15 18-6-6 6-6"/></>,
    check: <path d="m5 12 4 4L19 6"/>,
    flame: <path d="M12 22c4.4 0 8-3.1 8-7.5 0-3.2-1.9-6.2-5.7-9.2.2 2.8-1.2 4.3-2.2 5.1.1-3.7-2-6.4-4.8-8.4.2 4.2-3.3 6.9-3.3 11.8C4 18.4 7.6 22 12 22Z"/>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
};

function loadProgress(id) {
  try {
    const current = localStorage.getItem(STORAGE_KEY + ':' + id);
    if (current) return JSON.parse(current);
    const legacy = JSON.parse(localStorage.getItem('katakita-user-v1'));
    if (legacy?.id === id) return JSON.parse(localStorage.getItem(STORAGE_KEY)) || EMPTY_PROGRESS;
  } catch { return EMPTY_PROGRESS; }
  return EMPTY_PROGRESS;
}

function App() {
  const [contentVersion, setContentVersion] = useState(0);
  const [page, setPage] = useState('landing');
  const [progress, setProgress] = useState(EMPTY_PROGRESS);
  const [guestProgress, setGuestProgress] = useState(EMPTY_PROGRESS);
  const [activeTheme, setActiveTheme] = useState(null);
  const [wordIndex, setWordIndex] = useState(0);
  const [quiz, setQuiz] = useState(null);
  const [user,setAccount]=useState(null);
  function setUser(account) {
    setProgress(account ? loadProgress(account.id) : EMPTY_PROGRESS);
    setAccount(account);
  }
  const [checking,setChecking]=useState(true);
  const [recover,setRecover]=useState(recoveryCallback);
  useEffect(() => {

    fetchVocabulary().then(rows => {
      const remote = normalizeThemes(rows).filter(theme => theme.words.length);
      if (remote.length) {
        // Once Supabase responds, every lesson and exercise uses the same database rows.
        themes = remote;
        setContentVersion(v => v + 1);
      }
    }).catch(error => console.warn('Materi Supabase tidak dapat dimuat; memakai data lokal.', error));

  }, []);
  useEffect(()=>{
    let alive=true;
    const listener=supabase?.auth.onAuthStateChange(event=>{
      if(event==='SIGNED_OUT') {setUser(null);setRecover(false);}
      if(event==='PASSWORD_RECOVERY') setRecover(true);
    });
    getCurrentUser().then(account=>{if(alive)setUser(account)}).catch(()=>{}).finally(()=>{if(alive)setChecking(false)});
    return ()=>{alive=false;listener?.data.subscription.unsubscribe()};
  },[]);
  const [authOpen, setAuthOpen] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [practiceTheme, setPracticeTheme] = useState(null);
  const [selectedLevel, setSelectedLevel] = useState(levels[0]);

  const storage = user ? localStorage : sessionStorage;
  const resumeKey = 'kilinggo:last:' + (user?.id || 'guest');
  useEffect(() => {
    if (page !== 'learn' || !activeTheme) return;
    storage.setItem(resumeKey, JSON.stringify({theme:activeTheme.id,index:wordIndex}));
    const path = themePath(activeTheme);
    if (location.pathname === path) {
      history.replaceState(history.state,'',path+(wordIndex ? '?kata='+(wordIndex+1) : '')+location.hash);
    }
  }, [page,activeTheme,wordIndex,resumeKey,storage]);

  useEffect(() => {
    function readRoute() {
      setAuthOpen(false); setPracticeTheme(null); setFinishOpen(false);
      const path = location.pathname.replace(/\/$/, '') || '/';
      const parts = path.split('/').filter(Boolean);
      const levelId = parts[0]==='level' ? parts[1] : parts[0]==='app' && parts[1]==='belajar' ? parts[2] : null;
      const level = levels.find(l=>l.id.toLowerCase()===levelId?.toLowerCase());
      if (level) {setSelectedLevel(level); setPage('level'); return;}
      if(parts[0]==='tema') {
        const theme=themes.find(t=>encodeURIComponent(t.id)===parts[1]);
        if(theme){
          const index=Number(new URLSearchParams(location.search).get('kata'))-1;
          setActiveTheme(theme);setWordIndex(theme.words[index]?index:0);setPage('learn');return;
        }
      }
      const legacy={'/app':'home','/kurikulum':'levels','/latihan':'practice','/profil':'profile',
        '/progres':'progress','/tentang':'about','/belajar-bahasa-inggris':'landing'};
      const target=Object.keys(routes).find(key=>routes[key]===path) || legacy[path] || 'landing';
      setPage(target==='progress' && !user ? 'profile' : target);
    }
    readRoute();
    window.addEventListener('popstate',readRoute);
    return ()=>window.removeEventListener('popstate',readRoute);
  }, [contentVersion,user?.id,user?.access_level]);

  useEffect(()=>{
    const title=page==='learn'?activeTheme.title:page==='level'?selectedLevel.label:titles[page];
    document.title=title+' | Kilinggo';
    const descriptions={
      landing:'Belajar bahasa Inggris gratis bersama Kiki lewat kosakata, contoh kalimat dan latihan interaktif.',
      beginner:'Mulai belajar dari sapaan, angka, dan warna. Dengarkan pelafalan lalu coba latihan bahasa Inggris tingkat A1.',
      catalog:'Jelajahi kosakata bahasa Inggris berdasarkan tema dan tingkat A1 hingga C2.',
      dictionary:'Cari kosakata bahasa Inggris atau Indonesia, dengarkan pelafalan dan baca contoh kalimat beserta artinya.',
      exercises:'Coba pilihan ganda, susun huruf, listening, dan susun kalimat berdasarkan tema pilihanmu.',
      about:'Kenali Kiki dan cerita di balik Kilinggo, ruang belajar bahasa Inggris gratis.'
    };
    document.querySelector('meta[name="description"]').content=descriptions[page] || 'Ruang belajar bahasa Inggris Kilinggo.';
  },[page,activeTheme,selectedLevel]);

  useEffect(() => { if (user) localStorage.setItem(STORAGE_KEY+':'+user.id, JSON.stringify(progress)); }, [progress, user]);

  // Guests can see checks and scores during this browser session; only signed-in progress is persisted.
  const effectiveProgress = user ? progress : guestProgress;
  const stats = useMemo(() => {
    const learned = Object.values(effectiveProgress.learned).reduce((sum, words) => sum + words.length, 0);
    const completed = themes.filter(t => effectiveProgress.learned[t.id]?.length === t.words.length).length;
    return { learned, completed, total: themes.reduce((s, t) => s + t.words.length, 0) };
  }, [effectiveProgress,contentVersion]);

  function openTheme(theme,index=0) {
    setActiveTheme(theme);setWordIndex(index);setPage('learn');
    window.history.pushState({},'',themePath(theme)+(index ? '?kata='+(index+1) : ''));window.scrollTo(0,0);
  }

  function openLevel(level) {
    setSelectedLevel(level);setPage('level');
    window.history.pushState({},'','/app/belajar/'+level.id.toLowerCase());window.scrollTo(0,0);
  }

  function openPractice(theme) {
    setPracticeTheme(theme);
  }

  function markLearned(theme, word) {
    const update = prev => {
      const current = prev.learned[theme.id] || [];
      if (current.includes(word.id)) return prev;
      return { ...prev, learned: { ...prev.learned, [theme.id]: [...current, word.id] } };
    };
    (user ? setProgress : setGuestProgress)(update);
  }

  function speak(text) {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US'; utterance.rate = 0.82;
    window.speechSynthesis.speak(utterance);
  }

  function startQuiz(theme, type = 'choice') {
    const materialWords = theme.words.filter(isUsableWord);
    const questions = materialWords.map(word => {
      const others = materialWords.filter(w => w.id !== word.id && w.en.toLowerCase() !== word.en.toLowerCase()).sort(() => Math.random() - .5).slice(0, 3);
      const options = [word, ...others].sort(() => Math.random() - .5);
      return { word, options, type };
    });
    if (!questions.length) return;
    setQuiz({ theme, questions, index: 0, correct: 0, answer: '', checked: false });
    window.history.pushState({},'',routes.practice);
    setPage('quiz'); window.scrollTo(0, 0);
  }

  function finishQuiz(correct) {
    const score = Math.round((correct / quiz.questions.length) * 100);
    const saveScore = prev => ({ ...prev, scores: { ...prev.scores, [quiz.theme.id]: Math.max(score, prev.scores[quiz.theme.id] || 0) } });
    (user ? setProgress : setGuestProgress)(saveScore);
    setQuiz(q => ({ ...q, finished: true, finalScore: score, correct }));
  }

  function answerQuiz(value) {
    if (quiz.checked) return;
    const question = quiz.questions[quiz.index];
    const expected = question.type === 'sentence' ? question.word.example : question.word.en;
    const isCorrect = normalizeQuizAnswer(value) === normalizeQuizAnswer(expected);
    setQuiz(q => ({ ...q, answer: value, checked: true, wasCorrect: isCorrect }));
  }

  function nextQuestion() {
    const nextCorrect = quiz.correct + (quiz.wasCorrect ? 1 : 0);
    if (quiz.index === quiz.questions.length - 1) return finishQuiz(nextCorrect);
    setQuiz(q => ({ ...q, index: q.index + 1, correct: nextCorrect, answer: '', checked: false, wasCorrect: false }));
  }

  const navigate = target => {
    if (target === 'progress' && !user) { setAuthOpen(true); return; }
    if (target === 'admin' && user?.access_level !== 'admin') return;
    setPage(target);setActiveTheme(null);window.history.pushState({},'',routes[target]);window.scrollTo(0,0);
  };

  function returnToThemeList(theme = activeTheme) {
    setFinishOpen(false);setActiveTheme(null);
    const level=theme && levels.find(l=>l.themeIds.includes(theme.id));
    if(level) openLevel(level); else navigate('levels');
  }

  const publicPage=['landing','beginner','catalog','dictionary','exercises','about'].includes(page);
  const stage=import.meta.env.KATAKITA.stage;
  const banner=stage!=='production' && <div role="status" className="stage">{stage==='preview'?'Preview':'Development'} · {import.meta.env.KATAKITA.url?'Supabase Dev':'Data lokal'}</div>;
  if(recover && checking) return <p className="page" role="status">Memeriksa tautan…</p>;
  if(recover && user) return <PasswordHelp account={user} close={()=>setRecover(false)}/>;
  if(page==='admin'){
    const back=()=>navigate('home');
    const logout=async()=>{await signOut();setUser(null);back()};
    if(checking) return <p className="page" role="status">Memeriksa akun…</p>;
    if(user?.access_level==='admin') return <React.Suspense fallback={<p className="page">Memuat panel…</p>}>
      <Dashboard user={user} Vocabulary={AdminVocabulary} back={back} logout={logout}/>
    </React.Suspense>;
    return <main className="page">{banner}
      <section className="profile-card">
        <Brand onHome={back}/>
        <h1>Dashboard admin</h1>
        <p>{user?'Akun ini belum memiliki akses admin.':'Masuk dengan akun admin Kilinggo yang sudah terverifikasi.'}</p>
        <button className="primary" onClick={user?logout:()=>setAuthOpen(true)}>{user?'Keluar':'Masuk sebagai admin'}</button>
        <button className="text-button" onClick={back}>Ruang belajar</button>
      </section>
      {authOpen && <AuthModal onClose={()=>setAuthOpen(false)} onSuccess={account=>{setUser(account);setAuthOpen(false)}}/>}
    </main>;
  }
  return <>
    {publicPage ? <Site page={page} go={navigate} brand={<Brand onHome={()=>navigate('landing')}/>}>
      {banner}
      {['landing','beginner'].includes(page) && <Landing beginner={page==='beginner'} themes={themes} go={navigate} open={openTheme} play={speak}/>}
      {page==='dictionary' && <Dictionary themes={themes} open={openTheme} play={speak}/>}
      {page==='catalog' && <Levels onOpen={openTheme} user={user}/>}
      {page==='exercises' && <PracticeHub progress={effectiveProgress} onPractice={openPractice} user={user}/>}
      {page==='about' && <About/>}
    </Site> : <div className="app-shell">
    <aside className="sidebar">
      <Brand onHome={() => navigate("landing")} />
      <Nav page={page} onNavigate={navigate} user={user} />
      <div className="side-note"><span>💡</span><p><strong>Belajar sedikit,<br/>setiap hari.</strong></p></div>
    </aside>
    <main className="main">
      <div className="mobile-brand"><Brand onHome={() => navigate("landing")} /></div>
      {banner}
      {page === 'home' && <Home open={openTheme} practice={openPractice} resume={storage.getItem(resumeKey)} stats={stats} progress={effectiveProgress} onOpenLevel={openLevel} onNavigate={navigate} user={user} onAuth={()=>setAuthOpen(true)} />}
      {page === 'levels' && <Levels onOpen={openTheme} user={user} />}
      {page === 'level' && <LevelThemes level={selectedLevel} progress={effectiveProgress} onOpen={openTheme} onPractice={openPractice} user={user} onBack={()=>navigate('levels')} />}
      {page === 'practice' && <PracticeHub progress={effectiveProgress} onPractice={openPractice} user={user} onOpenLevel={openLevel} />}
      {page === 'progress' && user && <Progress stats={stats} progress={effectiveProgress} onOpen={openTheme} user={user} />}
      {page === 'profile' && <Profile user={user} onAuth={()=>setAuthOpen(true)} onAdmin={()=>navigate('admin')} onLogout={async()=>{await signOut();setUser(null);navigate('home')}} />}
      {page === 'learn' && activeTheme && <Learn theme={activeTheme} index={wordIndex} progress={effectiveProgress} onBack={() => returnToThemeList(activeTheme)} onSpeak={speak} onSelect={setWordIndex} onNext={() => {
        markLearned(activeTheme, activeTheme.words[wordIndex]);
        if (wordIndex < activeTheme.words.length - 1) setWordIndex(i => i + 1); else setFinishOpen(true);
      }} />}
      {page === 'quiz' && quiz && <Quiz quiz={quiz} onAnswer={answerQuiz} onNext={nextQuestion} onSpeak={speak} onDone={() => navigate('home')} />}
    </main>
    <nav className="bottom-nav"><Nav page={page} onNavigate={navigate} user={user} /></nav>
  </div>}
    {authOpen && <AuthModal onClose={()=>setAuthOpen(false)} onSuccess={newUser=>{setUser(newUser);setAuthOpen(false)}} />}
    {finishOpen && <FinishModal user={user} theme={activeTheme} onClose={()=>returnToThemeList(activeTheme)} onAuth={()=>{setFinishOpen(false);setAuthOpen(true)}} onQuiz={type=>{setFinishOpen(false);startQuiz(activeTheme,type)}} />}
    {practiceTheme && <PracticeModal theme={practiceTheme} onClose={()=>setPracticeTheme(null)} onStart={type=>{const selected=practiceTheme;setPracticeTheme(null);startQuiz(selected,type)}} />}
  </>;
}

function Brand({ onHome }) {
  return <button className="brand brand-button" onClick={onHome} aria-label="Beranda Kilinggo">
    <img src="/kiki-face.webp" width="48" height="48" alt="" />
    <strong>Kilinggo</strong>
  </button>;
}

function Nav({ page, onNavigate, user }) {
  const items = [['home','home','Beranda'],['levels','grid','Belajar'],['practice','check','Latihan'],['progress','chart','Progres'],['profile','user','Profil'],['dictionary','info','Kamus'], ...(user?.access_level === 'admin' ? [['admin','grid','Admin']] : [])];
  return <div className="nav-list">{items.map(([id, icon, label]) => <button key={id} className={(page === id || (id === 'levels' && ['level','learn'].includes(page))) ? 'active' : ''} onClick={() => onNavigate(id)}><span className="nav-icon"><Icon name={icon}/>{id==='progress'&&!user&&<i>🔒</i>}</span><span>{label}</span></button>)}</div>;
}

function Header({ eyebrow, title, copy, user }) { return <header className="page-header"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{copy}</p></div>{user?.name && <div className="header-avatar">{user.name[0]?.toUpperCase()}</div>}</header>; }

function Home({stats,open,practice,resume,progress,onOpenLevel,onNavigate,user,onAuth}) {
  let last;
  try {last=JSON.parse(resume)} catch {}
  const recent=themes.find(t=>t.id===last?.theme);
  const topic=recent || themes.find(t=>t.id==='greetings') || themes[0];
  const index=recent?.words[last.index] ? last.index : 0;
  const seen=progress.learned[topic.id]?.length || 0;
  const complete=seen>=topic.words.length;
  return <div className="page fade-in">
    <Header eyebrow="RUANG BELAJAR" title={user ? 'Halo, '+user.name+'!' : 'Belajar bersama Kiki'} copy="Pelajari satu tema, lalu coba latihan singkat." user={user}/>
    <section className="hero-card kiki-hero">
      <div className="hero-copy">
        <span className="pill-light">{recent?'TEMA TERAKHIR':'MULAI DARI SINI'}</span>
        <h2>{topic.subtitle || topic.title}</h2>
        <p>{seen} dari {topic.words.length} kata dipelajari</p>
        <button className="primary white" onClick={()=>complete?practice(topic):open(topic,index)}>
          {complete?'Mulai latihan':recent?'Lanjut belajar':'Mulai belajar'} <Icon name="arrow" size={18}/>
        </button>
      </div>
      <img src="/kiki-wave.webp" alt="Kiki melambaikan tangan"/>
    </section>
    <section className="stats-row">
      <Stat icon="✓" value={stats.learned+' kata'} label="Sudah dipelajari" tone="green"/>
      <Stat icon="★" value={stats.completed+' tema'} label="Selesai" tone="orange"/>
      <button className="stat shortcut" onClick={()=>practice(topic)}>Latihan tema ini <Icon name="arrow" size={18}/></button>
    </section>
    {!user && <aside className="guest-note">
      <p><Icon name="info" size={19}/>Progres tamu hanya berlaku selama sesi ini.</p>
      <button onClick={onAuth}>Masuk atau daftar</button>
    </aside>}
    <section className="section-head learning-path-head">
      <span className="eyebrow">JALUR BELAJAR</span>
      <h2>Pilih level bahasa Inggrismu</h2>
      <button className="text-button" onClick={() => onNavigate('levels')}>Lihat kurikulum <Icon name="arrow" size={17}/></button>
    </section>
    <div className="level-grid">{levels.map(level=><LevelCard key={level.id} level={level} onOpen={onOpenLevel}/>)}</div>
  </div>;
}

function Stat({icon,value,label,tone}) { return <div className="stat"><span className={`stat-icon ${tone}`}>{icon}</span><div><b>{value}</b><small>{label}</small></div></div>; }

function ThemeCard({ theme, progress, onOpen, onPractice, user }) {
  const learned = progress.learned[theme.id]?.length || 0;
  const pct = Math.round((learned / theme.words.length) * 100);
  const levelId = levels.find(level => level.themeIds.includes(theme.id))?.id || theme.level;
  return <article className="theme-card">
    <div className="theme-visual" style={{background: theme.color}}><span>{theme.emoji}</span><em style={{color: theme.accent}}>{levelId}</em></div>
    <div className="theme-info"><div><h3>{theme.title}</h3><p>{theme.subtitle} · {theme.words.length} kata</p></div></div>
    <div className="theme-actions"><button onClick={()=>onOpen(theme)}>Belajar</button><button className="practice-button" onClick={()=>onPractice(theme)}>Latihan</button></div>
    <div className="mini-progress"><i style={{width: `${pct}%`, background: theme.accent}}/></div>
  </article>;
}

function LevelCard({level,onOpen}) { const total = levelWordTotal(level); return <button className="level-card" onClick={()=>onOpen(level)} style={{'--level':level.color,'--soft':level.soft}}><span className="level-code">{level.id}</span><div><b>{level.name}</b><small>{level.label} · {total.toLocaleString('id-ID')} kata tersedia</small></div><Icon name="arrow"/></button>; }

function Levels({onOpen,user}) { return <div className="page fade-in"><Header eyebrow="KURIKULUM PER TEMA" title="Kosakata Bahasa Inggris" copy="Pilih tema sesuai minat dan tingkat kemampuanmu." user={user}/><section className="curriculum-summary"><div><b>Materi yang tersedia</b><p>Setiap level menampilkan tema aktif dan jumlah kata aktual. Tema yang belum memiliki data akan muncul sebagai materi berikutnya.</p></div></section>{levels.map(level=>{const actual=level.themeIds.map(id=>themes.find(t=>t.id===id)).filter(Boolean);const total=actual.reduce((sum,t)=>sum+t.words.length,0);const planned=themeCatalog.filter(item=>item.level===level.id&&!actual.some(t=>t.title.toLowerCase()===item.title.toLowerCase()));return <section className="curriculum-level" key={level.id}><div className="curriculum-level-head"><span className="level-code">{level.id}</span><div><h2>{level.name}</h2><p>{level.outcome}</p></div><strong>{total} kata</strong></div><div className="catalog-grid">{[...actual.map(theme=>({theme})),...planned.map(item=>({item}))].map((entry,i)=>entry.theme?<article className="catalog-card ready" key={entry.theme.id}><span className="level-code">{level.id}</span><div><h3>{entry.theme.title}</h3><small>{entry.theme.subtitle} · {entry.theme.words.length} kata</small></div><button onClick={()=>onOpen(entry.theme)}>Buka tema <Icon name="arrow" size={17}/></button></article>:<article className="catalog-card" key={`${level.id}-${i}`}><span className="level-code">{level.id}</span><div><h3>{entry.item.title}</h3><small>Target {entry.item.target} entri · Materi berikutnya</small></div><span className="planned-label">Segera hadir</span></article>)}</div></section>})}</div>; }

function LevelThemes({level,progress,onOpen,onPractice,user,onBack}) { const available=level.themeIds.map(id=>themes.find(t=>t.id===id)).filter(Boolean); const total=available.reduce((sum,t)=>sum+t.words.length,0); return <div className="page fade-in"><button className="back-link" onClick={onBack}><Icon name="back" size={18}/> Semua level</button><section className="level-banner" style={{'--level':level.color,'--soft':level.soft}}><span className="level-code big">{level.id}</span><div><span className="eyebrow">{level.name.toUpperCase()}</span><h1>{level.label}</h1><p>{level.focus}</p><small>{total.toLocaleString('id-ID')} kata tersedia · {level.outcome}</small></div></section><section className="section-head"><div><span className="eyebrow">TEMA LEVEL {level.id}</span><h2>Pilih tema untuk dipelajari</h2></div></section>{available.length>0&&<div className="theme-grid all">{available.map(t=><ThemeCard key={t.id} theme={t} progress={progress} onOpen={onOpen} onPractice={onPractice} user={user}/>)}</div>}<div className="planned-section"><h3>{available.length?'Tema berikutnya':'Materi sedang disiapkan'}</h3><div className="planned-grid">{level.planned.map(name=><div key={name}><span>📖</span><p><b>{name}</b><small>Segera hadir · tetap gratis</small></p></div>)}</div></div></div>; }

function PracticeHub({progress,onPractice,user}) { return <div className="page fade-in"><Header eyebrow="RUANG LATIHAN" title="Latihan Bahasa Inggris" copy="Pilih tema mana pun yang sudah tersedia. Semua jenis latihan gratis." user={user}/><div className="practice-intro"><span>🎯</span><div><b>Empat cara berlatih</b><p>Pilihan Ganda, Susun Huruf, Listening, dan Susun Kalimat. Nilai terbaik disimpan ke Progres.</p></div></div>{levels.filter(l=>l.themeIds.length).map(level=><section className="practice-level" key={level.id}><h2><span style={{background:level.color}}>{level.id}</span>{level.name}</h2><div className="practice-theme-grid">{level.themeIds.map(id=>themes.find(t=>t.id===id)).filter(Boolean).map(t=><button key={t.id} onClick={()=>onPractice(t)}><span className="list-emoji" style={{background:t.color}}>{t.emoji}</span><div><b>{t.title}</b><small>{t.words.length} soal · Nilai terbaik {progress.scores[t.id]||0}</small></div><Icon name="arrow"/></button>)}</div></section>)}</div>; }

function Progress({stats,progress,onOpen,user}) { return <div className="page fade-in"><Header eyebrow="PERJALANANMU" title={`Progres ${user.name}`} copy="Setiap kata baru adalah satu langkah maju." user={user}/><section className="progress-banner"><div className="ring" style={{'--pct': `${Math.round(stats.learned/stats.total*100)}%`}}><span>{Math.round(stats.learned/stats.total*100)}%</span></div><div><h2>Hebat, teruskan!</h2><p>Kamu sudah mempelajari <b>{stats.learned} dari {stats.total} kata</b>.</p></div></section><div className="progress-list">{themes.map(t=>{const n=progress.learned[t.id]?.length||0;return <button key={t.id} onClick={()=>onOpen(t)}><span className="list-emoji" style={{background:t.color}}>{t.emoji}</span><div><b>{t.title}</b><small>{n}/{t.words.length} kata · Nilai terbaik {progress.scores[t.id]||0}</small><div className="bar dark"><i style={{width:`${n/t.words.length*100}%`,background:t.accent}}/></div></div><Icon name="arrow"/></button>})}</div></div>; }

function Profile({user,onAuth,onLogout,onAdmin}) { return <div className="page fade-in"><Header eyebrow="AKUN SAYA" title={user?'Profil Belajar':'Masuk ke Kilinggo'} copy={user?'Kelola identitas dan perjalanan belajarmu.':'Masuk untuk menyimpan progres dan nilai latihan.'} user={user}/><section className="profile-card"><div className="big-avatar">{user?.name?.[0]?.toUpperCase()||'?'}</div><h2>{user?.name||'Belum masuk'}</h2><p>{user?.email||'Mode pengunjung'}</p><div className="notice"><span>{user?'✅':'☁️'}</span><div><b>{user?'Progres belajar aktif':'Latihan mode pengunjung'}</b><p>{user?'Progres dan nilai latihan kini tersimpan di akunmu.':'Latihan tetap gratis tanpa login. Daftar hanya jika ingin menyimpan progres dan nilai.'}</p></div></div>{user?<>{user.access_level==='admin'&&<button className="primary full" onClick={onAdmin}>Dashboard admin</button>}<button className="secondary full" onClick={onLogout}>Keluar dari akun</button></>:<button className="primary full" onClick={onAuth}>Masuk atau daftar</button>}</section></div>; }

function SearchableSelect({label,options,value,onChange,placeholder}) {
  const selected=options.find(option=>option.value===value);
  const [query,setQuery]=useState(selected?.label||'');
  const [open,setOpen]=useState(false);
  useEffect(()=>setQuery(selected?.label||''),[value,selected?.label]);
  const filtered=options.filter(option=>option.label.toLowerCase().includes(query.toLowerCase()));
  const clearSelection=()=>{onChange(null);setQuery('');setOpen(true);};
  return <label className="search-select-field"><span>{label}</span><div className="search-select" onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))setOpen(false)}}><input value={query} placeholder={placeholder} onFocus={()=>setOpen(true)} onChange={event=>{setQuery(event.target.value);setOpen(true)}}/>{(value||query)&&<button type="button" className="search-select-clear" aria-label={`Hapus pilihan ${label}`} title="Hapus pilihan" onMouseDown={event=>event.preventDefault()} onClick={clearSelection}>×</button>}<span className="search-select-arrow">⌄</span>{open&&<div className="search-select-menu">{filtered.length?filtered.map(option=><button type="button" key={option.value} className={option.value===value?'active':''} onMouseDown={event=>event.preventDefault()} onClick={()=>{onChange(option);setQuery(option.label);setOpen(false)}}>{option.label}</button>):<small>Tidak ada hasil</small>}</div>}</div></label>;
}
function SweetAlertPanel({alert,onClose}) {
  if(!alert)return null;
  return <div className="sweet-overlay" role="alertdialog" aria-modal="true"><div className="sweet-card"><div className={`sweet-icon ${alert.type}`}>{alert.type==='success'?'✓':'!'}</div><h2>{alert.title}</h2><p>{alert.text}</p><button type="button" className="primary" onClick={onClose}>OK</button></div></div>;
}
function AdminVocabulary({data,saved}) {
  const levels=data.levels;
  const themes=normalizeThemes(data.themes.map(theme=>({...theme,vocabulary:data.vocabulary.filter(w=>w.theme_id===theme.id)})));
  const themeLevelId=theme=>theme?.level_id||theme?.level||levels.find(level=>level.themeIds.includes(theme?.id))?.id||'';
  const firstTheme=themes[0];
  const firstLevelId=themeLevelId(firstTheme)||levels[0]?.id||'';
  const fresh=(activeThemeId=firstTheme?.id||'')=>({id:'',theme_id:activeThemeId,english:'',indonesian:'',definition:'',definition_id:'',example:'',translation:'',breakdown:[],image_url:'',image_provider:'',image_page_url:'',image_author:'',image_license:'',image_alt:'',sort_order:0,published:false});
  const [levelId,setLevelId]=useState(firstLevelId);
  const themesForLevel=themes.filter(theme=>themeLevelId(theme)===levelId);
  const [themeId,setThemeId]=useState(themesForLevel[0]?.id||firstTheme?.id||'');
  const [form,setForm]=useState(()=>fresh(themeId));
  const [message,setMessage]=useState(''); const [busy,setBusy]=useState(false); const [alert,setAlert]=useState(null);
  const [imageQuery,setImageQuery]=useState(''); const [imageResults,setImageResults]=useState([]); const [imageBusy,setImageBusy]=useState(false); const [imageError,setImageError]=useState('');
  const levelOptions=levels.map(level=>({value:level.id,label:`${level.id} · ${level.name}`}));
  const themeOptions=themesForLevel.map(theme=>({value:theme.id,label:theme.title}));
  const selected=themes.find(theme=>theme.id===themeId);
  const resetForm=activeThemeId=>{setForm(fresh(activeThemeId));setImageQuery('');setImageResults([]);setImageError('');setMessage('');};
  const selectLevel=option=>{const nextLevelId=option?.value||'';const nextThemes=themes.filter(theme=>themeLevelId(theme)===nextLevelId);const nextThemeId=nextThemes[0]?.id||'';setLevelId(nextLevelId);setThemeId(nextThemeId);resetForm(nextThemeId);};
  const selectTheme=option=>{const nextThemeId=option?.value||'';setThemeId(nextThemeId);resetForm(nextThemeId);};
  const edit=word=>{setForm({id:word.id,theme_id:themeId,english:word.en,indonesian:word.idn,definition:word.definition,definition_id:word.definitionId,example:word.example,translation:word.translation,breakdown:word.breakdown,image_url:word.image_url||'',image_provider:word.image_provider||'',image_page_url:word.image_page_url||'',image_author:word.image_author||'',image_license:word.image_license||'',image_alt:word.image_alt||word.en,sort_order:word.sort_order||0,published:word.published!==false});setImageQuery(word.en);setImageResults([]);};
  const change=(key,value)=>setForm(current=>({...current,[key]:value}));
  const save=async event=>{event.preventDefault();setBusy(true);setMessage('');try{const record={...form,id:form.id.trim()||themeId+'-'+form.english.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,''),theme_id:themeId};await saveVocabulary(record);saved();resetForm(themeId);setAlert({type:'success',title:'Berhasil disimpan',text:`Kosakata “${record.english}” berhasil disimpan ke Supabase. Form telah dikosongkan.`});}catch(error){const reason=error?.message||'Supabase tidak mengembalikan detail kesalahan.';setMessage('Gagal: '+reason);setAlert({type:'error',title:'Gagal menyimpan',text:reason});}finally{setBusy(false);}};
  const remove=async word=>{if(!window.confirm('Hapus kosakata “'+word.en+'”?'))return;try{await removeVocabulary(word.id);saved();setMessage('Kosakata dihapus.');}catch(error){const reason=error?.message||'Kosakata gagal dihapus.';setMessage('Gagal: '+reason);setAlert({type:'error',title:'Gagal menghapus',text:reason});}};
  const findImages=async()=>{const query=(imageQuery||form.english).trim();if(!query)return setImageError('Isi kosakata atau kata pencarian terlebih dahulu.');setImageBusy(true);setImageError('');try{setImageResults(await searchWikimediaImages(query));}catch(error){setImageError(error.message||'Pencarian gambar gagal.');}finally{setImageBusy(false);}};
  const chooseImage=image=>{setForm(value=>({...value,image_url:image.url,image_provider:'Wikimedia Commons',image_page_url:image.pageUrl,image_author:image.author,image_license:image.license,image_alt:image.alt||value.english}));setMessage('Gambar dipilih. Klik Simpan ke Supabase untuk menyimpannya.');};
  const breakdownText=form.breakdown.map(pair=>pair.join(' = ')).join('\n');
  return <div className="page fade-in"><style>{`.admin-filters{display:grid;gap:14px;margin-bottom:18px}.search-select-field>span{display:block;font-weight:700;margin-bottom:7px}.search-select{position:relative}.search-select input{width:100%;height:46px;padding:0 76px 0 14px;border:1px solid #dedbd6;border-radius:12px;background:#fff;font:inherit;color:#20304a;outline:none}.search-select input:focus{border-color:#ff6b16;box-shadow:0 0 0 3px rgba(255,107,22,.12)}.search-select-clear{position:absolute;z-index:2;right:38px;top:9px;display:grid;place-items:center;width:28px;height:28px;padding:0;border:0;border-radius:50%;background:transparent;color:#8791a1;font-size:22px;line-height:1}.search-select-clear:hover{background:#fff0e7;color:#e85b08}.search-select-arrow{position:absolute;right:15px;top:10px;font-size:22px;color:#7d8798;pointer-events:none}.search-select-menu{position:absolute;z-index:50;top:52px;left:0;right:0;max-height:260px;overflow:auto;padding:7px;background:#fff;border:1px solid #e5e0da;border-radius:13px;box-shadow:0 14px 36px rgba(32,48,74,.16)}.search-select-menu button{display:block;width:100%;padding:10px 12px;border:0;border-radius:8px;background:#fff;text-align:left;color:#20304a}.search-select-menu button:hover,.search-select-menu button.active{background:#fff0e7;color:#e85b08}.search-select-menu small{display:block;padding:12px;color:#7d8798}.sweet-overlay{position:fixed;z-index:9999;inset:0;display:grid;place-items:center;padding:20px;background:rgba(22,32,48,.48);backdrop-filter:blur(3px)}.sweet-card{width:min(430px,100%);padding:32px;text-align:center;background:#fff;border-radius:24px;box-shadow:0 24px 80px rgba(0,0,0,.25);animation:fadeIn .2s ease}.sweet-card h2{margin:14px 0 8px}.sweet-card p{margin:0 0 24px;color:#68758a;line-height:1.55;white-space:pre-wrap}.sweet-icon{display:grid;place-items:center;width:72px;height:72px;margin:auto;border:4px solid;border-radius:50%;font-size:38px;font-weight:800}.sweet-icon.success{color:#2eaa69;border-color:#8ad7ad}.sweet-icon.error{color:#e14d4d;border-color:#f0a5a5}`}</style><Header eyebrow="PANEL ADMIN" title="Kelola Kosakata" copy="Pilih level dan tema, lalu tambah atau perbarui materi di Supabase."/><div className="admin-layout"><section className="admin-list"><div className="admin-filters"><SearchableSelect label="Level" options={levelOptions} value={levelId} onChange={selectLevel} placeholder="Cari level..."/><SearchableSelect label="Tema" options={themeOptions} value={themeId} onChange={selectTheme} placeholder="Cari tema..."/></div><div className="admin-words">{selected?.words.map(word=><div key={word.id}><button onClick={()=>edit(word)}><b>{word.en}</b><small>{word.idn}</small></button><button className="danger-button" onClick={()=>remove(word)}>Hapus</button></div>)}</div></section><form className="admin-form" onSubmit={save}><h2>{form.id?'Ubah kosakata':'Tambah kosakata'}</h2><div className="form-grid"><label>ID<input value={form.id} onChange={event=>change('id',event.target.value)} placeholder="Otomatis jika kosong"/></label><label>Urutan<input type="number" value={form.sort_order} onChange={event=>change('sort_order',Number(event.target.value))}/></label><label>Kosakata Inggris<input required value={form.english} onChange={event=>{change('english',event.target.value);setImageQuery(event.target.value)}}/></label><label>Arti Indonesia<input required value={form.indonesian} onChange={event=>change('indonesian',event.target.value)}/></label><label className="wide">Definition (English)<textarea required value={form.definition} onChange={event=>change('definition',event.target.value)}/></label><label className="wide">Definisi Indonesia<textarea required value={form.definition_id} onChange={event=>change('definition_id',event.target.value)}/></label><label className="wide">Contoh kalimat Inggris<textarea required value={form.example} onChange={event=>change('example',event.target.value)}/></label><label className="wide">Arti keseluruhan Indonesia<textarea required value={form.translation} onChange={event=>change('translation',event.target.value)}/></label><label className="wide">Arti per kata<textarea required rows="6" value={breakdownText} onChange={event=>change('breakdown',event.target.value.split('\n').filter(Boolean).map(line=>{const [english,...indonesian]=line.split('=');return [english?.trim(),indonesian.join('=').trim()]}).filter(pair=>pair[0]&&pair[1]))} placeholder={"Good = Selamat\nmorning = pagi"}/><small>Satu pasangan per baris: English = Indonesia. Frasa boleh dijadikan satu.</small></label><section className="wide admin-image-picker"><div className="image-search-head"><div><b>Gambar kosakata</b><small>Cari foto gratis dari Wikimedia Commons, lalu pilih satu.</small></div></div><div className="image-search-row"><input value={imageQuery} onChange={event=>setImageQuery(event.target.value)} placeholder={form.english||'Contoh: red apple'}/><button type="button" className="secondary" onClick={findImages} disabled={imageBusy}>{imageBusy?'Mencari...':'Cari gambar'}</button></div>{imageError&&<div className="form-error">{imageError}</div>}{form.image_url&&<div className="selected-image"><img src={form.image_url} alt={form.image_alt||form.english}/><div><b>Gambar terpilih</b><small>{form.image_author||'URL manual'}{form.image_license?` · ${form.image_license}`:''}</small>{form.image_page_url&&<a href={form.image_page_url} target="_blank" rel="noreferrer">Lihat sumber</a>}</div></div>}<div className="image-result-grid">{imageResults.map(image=><button type="button" key={image.id} onClick={()=>chooseImage(image)} className={form.image_url===image.url?'selected':''}><img src={image.url} alt={image.alt||image.title} loading="lazy"/><span>{image.title}</span><small>{image.author}</small></button>)}</div><label>URL gambar<input value={form.image_url} onChange={event=>change('image_url',event.target.value)} placeholder="Boleh ditempel manual"/></label></section><label className="check-field"><input type="checkbox" checked={form.published} onChange={event=>change('published',event.target.checked)}/> Tampilkan ke pengguna</label></div>{message&&<div className="admin-message">{message}</div>}<div className="admin-actions"><button type="button" className="secondary" onClick={()=>resetForm(themeId)}>Kosongkan</button><button className="primary" disabled={busy||!themeId}>{busy?'Menyimpan...':'Simpan ke Supabase'}</button></div></form></div><SweetAlertPanel alert={alert} onClose={()=>setAlert(null)}/></div>;
}

function About() {
  return <div className="page fade-in about-page">
    <style>{`.about-page{text-align:left}.about-poster{margin:0 0 28px;overflow:hidden;border:1px solid #eee3d8;border-radius:28px;background:#fff;box-shadow:0 20px 50px rgba(32,48,74,.10)}.about-poster img{display:block;width:100%;max-height:480px;aspect-ratio:16/9;object-fit:cover}.about-page .about-card{text-align:left}.about-page .about-icon{margin-left:0}.about-story-lead{font-size:1.12rem;line-height:1.8;color:#33425b}.about-values{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin:28px 0}.about-values article{padding:20px;border:1px solid #eee5dc;border-radius:18px;background:#fffaf6}.about-values span{display:block;margin-bottom:9px;font-size:28px}.about-values b{display:block;margin-bottom:6px;color:#20304a}.about-values p{margin:0;font-size:.93rem;line-height:1.55;color:#68758a}@media(max-width:720px){.about-poster{border-radius:18px}.about-values{grid-template-columns:1fr}.about-story-lead{font-size:1rem}}`}</style>
    <Header eyebrow="TENTANG KILINGGO" title="Dari Kata, Jadi Bisa." copy="Sebuah ruang belajar kosakata bahasa Inggris yang sederhana, gratis, dan terus berkembang."/> <section className="about-card">
      <img src="/kilinggo.webp" width="84" height="84" alt="Kilinggo" className="about-logo" />
      <span className="eyebrow">ALASAN WEBSITE INI DIBUAT</span>
      <h2>Berawal dari keinginan membantu keluarga belajar</h2>
      <p className="about-story-lead">Kilinggo lahir dari sebuah kebutuhan yang dekat dan sederhana: membantu keponakan pembuat mengenal serta memahami kosakata baru dalam bahasa Inggris. Dari pengalaman belajar bersama itu muncul gagasan untuk menghadirkan media yang lebih menarik, terarah, dan mudah digunakan setiap hari.</p>
      <p>Website ini tidak hanya menampilkan daftar kata. Setiap materi disusun berdasarkan tema dan dilengkapi arti, definisi, contoh kalimat yang sesuai konteks, pelafalan, gambar pendukung, serta latihan yang berkaitan langsung dengan materi. Dengan begitu, pengguna dapat memahami bagaimana sebuah kata digunakan, bukan sekadar menghafalnya.</p>
      <p>Seluruh materi dan latihan dapat diakses secara gratis tanpa login. Akun hanya diperlukan jika pengguna ingin menyimpan progres belajar dan nilai latihan. Kosakata, tema, contoh penggunaan, dan variasi latihan akan terus diperbarui agar website ini semakin lengkap dan tetap relevan bagi pembelajar.</p>
      <div className="about-values">
        <article><span>🧩</span><b>Belajar dalam konteks</b><p>Kata dipelajari melalui tema, definisi, gambar, dan contoh kalimat yang alami.</p></article>
        <article><span>🎯</span><b>Materi dan latihan selaras</b><p>Latihan dibuat dari kosakata yang benar-benar tersedia pada setiap tema.</p></article>
        <article><span>🌱</span><b>Terus dikembangkan</b><p>Koleksi kosakata dan fitur pembelajaran diperbarui secara bertahap.</p></article>
      </div>
      <div className="about-links"><a href="https://github.com/condrodr/KataKita" target="_blank" rel="noreferrer">GitHub proyek <Icon name="arrow" size={18}/></a><a href="https://dcondro.carrd.co/" target="_blank" rel="noreferrer">Kartu Nama Pembuat <Icon name="arrow" size={18}/></a></div>
    </section>
  </div>;
}

function Learn({theme,index,progress,onBack,onSpeak,onNext,onSelect}) {
  const word=theme.words[index]; const learned=progress.learned[theme.id]?.includes(word.id);
  const done=progress.learned[theme.id]||[];
  const [showDefinition,setShowDefinition]=useState(false);
  useEffect(()=>setShowDefinition(false),[word.id]);
  return <div className="lesson-layout fade-in"><div className="lesson-page"><div className="lesson-top"><button className="icon-button" onClick={onBack}><Icon name="back"/></button><div><small>{theme.title}</small><div className="step-bar"><i style={{width:`${((index+1)/theme.words.length)*100}%`,background:theme.accent}}/></div></div><span>{index+1}/{theme.words.length}</span></div><div className="flashcard"><span className="learned-badge">{learned ? '✓ SUDAH DIPELAJARI' : 'KATA BARU'}</span><div className="word-art" style={{background:theme.color}}>{word.image_url?<img src={word.image_url} alt={word.image_alt||word.en} loading="lazy"/>:word.emoji}</div>{word.image_page_url&&<a className="image-credit" href={word.image_page_url} target="_blank" rel="noreferrer">Gambar: {word.image_author||word.image_provider||'Wikimedia Commons'}{word.image_license?` · ${word.image_license}`:''}</a>}<button className="sound-button" onClick={()=>onSpeak(word.en)} style={{color:theme.accent}}><Icon name="volume"/> Dengarkan</button><h1>{word.en}</h1><h2>{word.idn}</h2><button className="definition-toggle" onClick={()=>setShowDefinition(v=>!v)}>{showDefinition?'Sembunyikan arti definisi':'Lihat definisi bahasa Indonesia'} <span>{showDefinition?'⌃':'⌄'}</span></button>{showDefinition&&<div className="definition-box"><b>Definition</b><p>{word.definition}</p><hr/><b>Arti Indonesia</b><p>{word.definitionId}</p></div>}<div className="example"><small>CONTOH KALIMAT</small><p>“{word.example}”</p><div className="full-meaning"><b>Arti keseluruhan</b><span>{word.translation}</span></div><div className="word-breakdown">{word.breakdown.map(([en,idn],i)=><span key={i}><b>{en}</b><em>{idn}</em></span>)}</div></div></div><button className="primary next" onClick={onNext}>{index === theme.words.length-1 ? 'Selesaikan materi' : 'Kata berikutnya'} <Icon name="arrow" size={19}/></button></div><aside className="word-index-panel"><span className="eyebrow">DAFTAR KATA</span><h3>Progres materi</h3><p>Pilih nomor untuk mengulang kata.</p><div className="word-number-grid">{theme.words.map((item,i)=><button key={item.id} className={`${i===index?'current':''} ${done.includes(item.id)?'done':''}`} onClick={()=>onSelect(i)} aria-label={`Kata ${i+1}: ${item.en}`}>{done.includes(item.id)?'✓':i+1}</button>)}</div><small>{done.length} dari {theme.words.length} sudah dipelajari</small></aside></div>;
}

function PasswordHelp({account,initialEmail='',close}) {
  const [busy,setBusy]=useState(false);
  const [done,setDone]=useState(false);
  const [error,setError]=useState('');
  async function submit(event){
    event.preventDefault();
    const form=event.currentTarget;
    const values=new FormData(form);
    setError('');
    if(account && values.get('password')!==values.get('repeat')){
      setError('Kedua kata sandi harus sama.');return;
    }
    setBusy(true);
    try {
      if(!supabase) throw Error('Supabase belum terhubung.');
      const redirectTo=location.origin+(location.pathname==='/admin'?'/admin':'/');
      const result=account
        ? await supabase.auth.updateUser({password:values.get('password')})
        : await supabase.auth.resetPasswordForEmail(values.get('email').trim(),{redirectTo});
      if(result.error) throw result.error;
      form.reset();setDone(true);
    } catch(e) {
      setError(e.status===429?'Terlalu banyak permintaan. Tunggu beberapa saat sebelum mencoba lagi.':e.message);
    } finally {setBusy(false);}
  }
  return <div className="modal-backdrop">
    <section className="modal-card fade-in" role="dialog" aria-modal="true" aria-labelledby="recovery-title">
      <img src="/kiki-face.webp" alt="" width="64" height="64"/>
      <h2 id="recovery-title">{account?(done?'Kata sandi tersimpan':'Buat kata sandi baru'):(done?'Periksa email':'Lupa kata sandi?')}</h2>
      <p>{account?account.email:done?'Jika email terdaftar, tautan pemulihan akan dikirim. Periksa juga folder spam.':'Masukkan email akun Kilinggo untuk menerima tautan pemulihan.'}</p>
      {!done && <form onSubmit={submit}>
        {account?<><label>Kata sandi baru (minimal 10 karakter)<input required type="password" name="password" minLength={10} autoComplete="new-password"/></label>
          <label>Ulangi kata sandi<input required type="password" name="repeat" minLength={10} autoComplete="new-password"/></label></>
          :<label>Email<input required type="email" name="email" defaultValue={initialEmail} autoComplete="email"/></label>}
        {error && <div className="form-error" role="alert">{error}</div>}
        <button disabled={busy} className="primary full">{busy?'Memproses…':account?'Simpan kata sandi':'Kirim tautan pemulihan'}</button>
      </form>}
      {(!account || done) && <button className="secondary full" disabled={busy} onClick={close}>{account?'Lanjutkan':'Kembali ke login'}</button>}
    </section>
  </div>;
}

function AuthModal({onClose,onSuccess}) {
  const [mode,setMode]=useState('login'); const [name,setName]=useState(''); const [email,setEmail]=useState(''); const [password,setPassword]=useState(''); const [error,setError]=useState(''); const [busy,setBusy]=useState(false); const [notice,setNotice]=useState('');
  const submit=async e=>{e.preventDefault();setBusy(true);setError('');setNotice('');try{const account=mode==='register'?await signUp(name.trim()||'Teman',email,password):await signIn(email,password);if(account?.pendingVerification)setNotice('Tautan verifikasi sudah dikirim. Periksa email, lalu masuk.');else onSuccess(account);}catch(err){setError(err.message||'Autentikasi gagal.');}finally{setBusy(false);}};
  if(mode==='forgot') return <PasswordHelp initialEmail={email} close={()=>setMode('login')}/>;
  return <div className="modal-backdrop"><section className="modal-card fade-in"><button className="modal-close" onClick={onClose}>×</button><span className="modal-emoji">🌟</span><span className="eyebrow">{mode==='login'?'SELAMAT DATANG KEMBALI':'MULAI GRATIS'}</span><h2>{mode==='login'?'Masuk ke Kilinggo':'Buat akun belajar'}</h2><p>{mode==='login'?'Lanjutkan progres dan akses panel sesuai peran akun.':'Simpan progres belajar menggunakan akun Supabase.'}</p><div className="auth-tabs"><button className={mode==='login'?'active':''} onClick={()=>setMode('login')}>Masuk</button><button className={mode==='register'?'active':''} onClick={()=>setMode('register')}>Daftar</button></div><form onSubmit={submit}>{mode==='register'&&<label>Nama<input required value={name} onChange={e=>setName(e.target.value)}/></label>}<label>Email<input required type="email" value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Kata sandi<input required minLength="6" type="password" value={password} onChange={e=>setPassword(e.target.value)}/></label>{mode==='login' && <button type="button" className="text-button" style={{alignSelf:"flex-end"}} onClick={()=>{setMode("forgot");setPassword("");setError("");setNotice("")}}>Lupa kata sandi?</button>}{error&&<div className="form-error">{error}</div>}{notice&&<div className="email-note">{notice}</div>}<button className="primary full" disabled={busy}>{busy?'Memproses...':mode==='login'?'Masuk':'Daftar gratis'}</button></form></section></div>;

}
function TypeButtons({onStart}) { return <div className="quiz-type-grid"><button onClick={()=>onStart('choice')}><span>🖼️</span><b>Pilihan Ganda</b><small>Pilih jawaban yang tepat</small></button><button onClick={()=>onStart('letters')}><span>🔤</span><b>Susun Huruf</b><small>Drag huruf ke jawaban</small></button><button onClick={()=>onStart('listening')}><span>🔊</span><b>Listening</b><small>Dengarkan lalu pilih gambar</small></button><button onClick={()=>onStart('sentence')}><span>🧩</span><b>Susun Kalimat</b><small>Latihan lanjutan gratis</small></button></div>; }

function FinishModal({user,theme,onClose,onAuth,onQuiz}) { return <div className="modal-backdrop"><section className="modal-card finish-modal fade-in"><button className="modal-close" onClick={onClose}>×</button><span className="modal-emoji">🎉</span><span className="eyebrow">MATERI SELESAI</span><h2>Kamu sudah mempelajari {theme.words.length} kata!</h2><p>{user?`Pilih jenis latihan untuk tema ${theme.title}.`:'Latihan tetap bisa dilanjutkan tanpa login, tetapi progres belajar dan nilai tidak akan tersimpan.'}</p><TypeButtons onStart={onQuiz}/><button className="secondary full" onClick={onClose}>Kembali ke tema</button>{!user&&<button className="text-button full" onClick={onAuth}>Masuk untuk menyimpan progres</button>}</section></div>; }

function PracticeModal({theme,onClose,onStart}) { return <div className="modal-backdrop"><section className="modal-card finish-modal fade-in"><button className="modal-close" onClick={onClose}>×</button><span className="modal-emoji">{theme.emoji}</span><span className="eyebrow">LATIHAN · {theme.subtitle.toUpperCase()}</span><h2>{theme.title}</h2><p>Pilih jenis latihan yang ingin kamu kerjakan sekarang.</p><TypeButtons onStart={onStart}/><button className="secondary full" onClick={onClose}>Batal</button></section></div>; }

function Quiz({quiz,onAnswer,onNext,onSpeak,onDone}) {
  if(quiz.finished) return <div className="result-page fade-in"><div className="confetti">✦</div><span className="trophy">🏆</span><span className="eyebrow">TES SELESAI</span><h1>{quiz.finalScore >= 70 ? 'Kerja bagus!' : 'Ayo coba lagi!'}</h1><p>Kamu menjawab {quiz.correct} dari {quiz.questions.length} soal dengan benar.</p><div className="score-ring"><b>{quiz.finalScore}</b><small>NILAI</small></div><button className="primary next" onClick={onDone}>Kembali ke beranda <Icon name="arrow" size={19}/></button></div>;
  const q=quiz.questions[quiz.index];
  const typeLabel={choice:'PILIHAN GANDA',letters:'SUSUN HURUF',listening:'LISTENING',sentence:'SUSUN KALIMAT'}[q.type];
  return <div className="quiz-page fade-in"><div className="lesson-top"><button className="icon-button" onClick={onDone}><Icon name="back"/></button><div><small>Tes · {quiz.theme.title}</small><div className="step-bar"><i style={{width:`${((quiz.index+1)/quiz.questions.length)*100}%`}}/></div></div><span>{quiz.index+1}/{quiz.questions.length}</span></div><div className="quiz-card"><span className="eyebrow">{typeLabel}</span><h1>{q.type==='choice'?'Apa bahasa Inggrisnya?':q.type==='letters'?'Susun huruf yang benar':q.type==='listening'?'Dengarkan lalu pilih jawabannya':'Susun kalimat bahasa Inggrisnya'}</h1>{q.type==='listening'?<ListeningQuestion question={q} disabled={quiz.checked} onSpeak={onSpeak} onAnswer={onAnswer}/>:q.type==='sentence'?<SentenceQuestion word={q.word} disabled={quiz.checked} onAnswer={onAnswer}/>:<><div className="quiz-emoji">{q.word.emoji}</div><h2>{q.word.idn}</h2>{q.type==='choice'?<div className="options">{q.options.map(o=><button key={o.id} disabled={quiz.checked} className={quiz.checked?(o.id===q.word.id?'correct':quiz.answer===o.en?'wrong':''):''} onClick={()=>onAnswer(o.en)}>{o.en}</button>)}</div>:<LetterQuestion word={q.word.en} disabled={quiz.checked} answer={quiz.answer} onAnswer={onAnswer}/>}</>} {quiz.checked&&<div className={`feedback ${quiz.wasCorrect?'good':'bad'}`}><b>{quiz.wasCorrect?'Benar! 🎉':'Belum tepat'}</b><span>{quiz.wasCorrect?'Kamu hebat!':`Jawaban yang benar: ${q.type==='sentence'?q.word.example:q.word.en}`}</span><button onClick={()=>onSpeak(q.word.en)}><Icon name="volume" size={18}/></button></div>}</div>{quiz.checked&&<button className="primary next" onClick={onNext}>{quiz.index===quiz.questions.length-1?'Lihat nilai':'Soal berikutnya'} <Icon name="arrow" size={19}/></button>}</div>;
}

function ListeningQuestion({question,disabled,onSpeak,onAnswer}) { return <div className="listening-question"><button className="listen-big" onClick={()=>onSpeak(question.word.en)}><Icon name="volume" size={26}/> Putar suara bahasa Inggris</button><p>Manakah kata yang kamu dengar?</p><div className="listen-options">{question.options.map(o=><button key={o.id} disabled={disabled} onClick={()=>onAnswer(o.en)}><span>{o.emoji}</span><b>{o.en}</b></button>)}</div></div>; }

function SentenceQuestion({word,disabled,onAnswer}) { const punctuation = word.example.match(/[.!?]$/)?.[0] || '.'; const make=()=>word.example.replace(/[.!?]$/,'').split(/\s+/).map((text,i)=>({id:`${i}-${text}`,text})).sort(()=>Math.random()-.5); const [bank,setBank]=useState(make); const [answer,setAnswer]=useState([]); useEffect(()=>{setBank(make());setAnswer([])},[word.id]); const toAnswer=id=>{if(disabled)return;const x=bank.find(t=>t.id===id);if(x){setBank(v=>v.filter(t=>t.id!==id));setAnswer(v=>[...v,x])}};const toBank=id=>{if(disabled)return;const x=answer.find(t=>t.id===id);if(x){setAnswer(v=>v.filter(t=>t.id!==id));setBank(v=>[...v,x])}};const dragStart=(event,id,from)=>{event.dataTransfer.setData('text/plain',JSON.stringify({id,from}))};const dropWord=event=>{event.preventDefault();if(disabled)return;try{const {id,from}=JSON.parse(event.dataTransfer.getData('text/plain'));from==='bank'?toAnswer(id):toBank(id)}catch{}};const candidate=answer.map(t=>t.text).join(' ')+punctuation;return <div className="sentence-question"><div className="sentence-prompt">{word.translation}</div><p>Susun kata-kata ini menjadi kalimat bahasa Inggris. Seret kata atau ketuk untuk memindahkannya.</p><div className="answer-drop sentence-drop" onDragOver={e=>e.preventDefault()} onDrop={dropWord}>{answer.length?answer.map(t=><button draggable={!disabled} onDragStart={e=>dragStart(e,t.id,'answer')} key={t.id} onClick={()=>toBank(t.id)}>{t.text}</button>):<span>Taruh kata di sini</span>}</div><div className="letter-hint">{bank.map(t=><button draggable={!disabled} onDragStart={e=>dragStart(e,t.id,'bank')} key={t.id} onClick={()=>toAnswer(t.id)}>{t.text}</button>)}</div><button className="primary" disabled={answer.length!==word.example.replace(/[.!?]$/,'').split(/\s+/).length||disabled} onClick={()=>onAnswer(candidate)}>Periksa jawaban</button></div>; }

function LetterQuestion({word,disabled,onAnswer}) {
  const makeTiles=()=>word.toUpperCase().split('').map((letter,i)=>({id:`${letter}-${i}`,letter})).sort(()=>Math.random()-.5);
  const [bank,setBank]=useState(makeTiles); const [answer,setAnswer]=useState([]);
  useEffect(()=>{setBank(makeTiles());setAnswer([])},[word]);
  const moveToAnswer=id=>{if(disabled)return;const tile=bank.find(t=>t.id===id);if(tile){setBank(x=>x.filter(t=>t.id!==id));setAnswer(x=>[...x,tile])}};
  const moveToBank=id=>{if(disabled)return;const tile=answer.find(t=>t.id===id);if(tile){setAnswer(x=>x.filter(t=>t.id!==id));setBank(x=>[...x,tile])}};
  const drop=(e,target)=>{e.preventDefault();const id=e.dataTransfer.getData('text/plain');target==='answer'?moveToAnswer(id):moveToBank(id)};
  return <div className="letter-box"><p className="drag-help">Susun semua huruf, termasuk spasi antarkata. Seret atau ketuk hurufnya.</p><div className="answer-drop" onDragOver={e=>e.preventDefault()} onDrop={e=>drop(e,'answer')}>{answer.length?answer.map(t=><button aria-label={t.letter===' '?'Spasi':t.letter} draggable={!disabled} onDragStart={e=>e.dataTransfer.setData('text/plain',t.id)} onClick={()=>moveToBank(t.id)} key={t.id}>{t.letter===' '?'␣':t.letter}</button>):<span>Taruh huruf di sini</span>}</div><div className="letter-hint" onDragOver={e=>e.preventDefault()} onDrop={e=>drop(e,'bank')}>{bank.map(t=><button aria-label={t.letter===' '?'Spasi':t.letter} draggable={!disabled} onDragStart={e=>e.dataTransfer.setData('text/plain',t.id)} onClick={()=>moveToAnswer(t.id)} key={t.id}>{t.letter===' '?'␣':t.letter}</button>)}</div><button className="primary" disabled={answer.length!==word.length||disabled} onClick={()=>onAnswer(answer.map(t=>t.letter).join(''))}>Periksa jawaban</button></div>;
}

createRoot(document.getElementById('root')).render(<React.StrictMode><App/></React.StrictMode>);


