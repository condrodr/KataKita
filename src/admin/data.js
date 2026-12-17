import {supabase} from '../services/supabase';
import {labels} from './catalog';

async function result(request){
  const {data,error}=await request;
  if(error) throw error;
  return data;
}

async function fetchTable(table){
  const rows=[];
  const order={levels:'sort_order',themes:'sort_order',profiles:'created_at',lesson_attempts:'submitted_at',
    chapters:'position',units:'position',lessons:'position',activities:'position',questions:'position',vocabulary:'english'};
  for(;;){
    let query=supabase.from(table).select(table==='profiles'?'id,display_name,access_level,created_at':'*');
    if(order[table]) query=query.order(order[table],{ascending:!['profiles','lesson_attempts'].includes(table)});
    query=query.order('id');
    if(table==='lesson_attempts') query=query.order('user_id');
    const page=await result(query.range(rows.length,rows.length+499));
    rows.push(...page);
    if(page.length<500) return [table,rows];
  }
}

export async function loadAdmin(){
  if(!supabase || !await result(supabase.rpc('is_kilinggo_admin'))) throw Error('Akses admin belum aktif.');
  return Object.fromEntries(await Promise.all([...Object.keys(labels),'profiles','lesson_attempts'].map(fetchTable)));
}
export const readKey=qid=>result(supabase.rpc('admin_question_key',{qid}));
export function saveItem(table,item,editing){
  if(table==='questions') return result(supabase.rpc('admin_save_question',{item}));
  const query=supabase.from(table);
  return result((editing?query.update(item).eq('id',item.id):query.insert(item)).select('id').single());
}
