(function(){
'use strict';
const $=id=>document.getElementById(id), n=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const filter=$('history-filter');
const filterKey=window.VZ2.cachePrefix+'matrix:filters:v1:'+window.VZ2.userId;
// null follows the entire catalogue, including new items. An empty set shows none.
const selection={songs:null,rehearsals:null};
function restoreFilters(){
 try{
  const saved=JSON.parse(localStorage.getItem(filterKey));
  for(const key of Object.keys(selection)){
   if(Array.isArray(saved?.[key])&&saved[key].every(id=>Number.isSafeInteger(id)&&id>0))
    selection[key]=new Set(saved[key]);
  }
  $('history-audio-filter').checked=saved?.audio===true;
 }catch(_){ /* Storage may be disabled. */ }
}
function saveFilters(){
 const saved={audio:$('history-audio-filter').checked};
 for(const [key,ids] of Object.entries(selection))saved[key]=ids?[...ids]:null;
 try{localStorage.setItem(filterKey,JSON.stringify(saved));}catch(_){ /* Keep in memory. */ }
}
let data=null, writeGeneration=0, transposed=false, scroll={x:0,y:0}, cell=null, listCell=null, playsByCell=new Map();
const host=window.VZ2_HISTORY_HOST;
const share=window.Vz2Share, embedded=location.pathname.endsWith('/index.php') || location.pathname.endsWith('/');
let sharedCell = null;
const sharedTarget=(song,rehearsal,play)=>({target:'cell',workspace:embedded?'history':undefined,
 song_id:song.id,rehearsal_id:rehearsal.id,play_id:play?.id});
function closeList(){
 if(sharedCell){sharedCell=null;render();}
 host.closeCell();
 $('history-list').close();
}
async function request(body){
 const url='php/ajax/vz2_history.php?view=matrix';
 const r=await fetch(url,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',
  headers:body?{'Content-Type':'application/json','X-CSRF-Token':window.VZ2.csrf}:{},
  body:body?JSON.stringify(body):undefined});
 window.Vz2PlaySource.checkSession(null,r.status);
 if(!body&&r.status===403)document.dispatchEvent(new Event('vz2:session-revoked'));
 const j=await r.json();
 if(r.ok)window.Vz2PlaySource.checkSession(j);
 if(!r.ok||!j.ok)throw Error(j.error||'Historii nelze načíst.');
 if(body){
  const rid=body.source_recording_id||data?.plays.find(p=>Number(p.id)===Number(body.id))?.source_recording_id;
  if(rid)host.refreshRecording?.(rid);
 }
 return j;
}
function replaceHistory(next, written=false){
 if(written)writeGeneration++;
 if(data)host.invalidatePlays?.();
 if(!data)restoreFilters();
 data=next;
 for(const [key,ids] of Object.entries(selection)){
  if(!ids)continue;
  const valid=new Set(data[key].map(item=>item.id));
  for(const id of ids)if(!valid.has(id))ids.delete(id);
 }
 render();
 if($('history-list').open){
  const song=data.songs.find(s=>s.id===listCell.song.id),rehearsal=data.rehearsals.find(h=>h.id===listCell.rehearsal.id);
  if(song&&rehearsal){listCell={song,rehearsal};renderList();}
  else closeList();
 }
 if($('history-unassigned').open)renderUnassigned();
}
function playable(p){return [p.clip,p.source].some(r=>r?.files?.some(f=>f.url));}
function clock(ms){return host.clock(ms);}
function recordingName(r){return (r?.files||[]).map(f=>f.display_name||f.original_name||f.title).filter(Boolean).join(', ')||r?.title||'';}
function contextTitle(song,rehearsal){return 'skladba: '+song+' × zkouška: '+rehearsal;}
function title(p){return recordingName(p.clip)||p.clip_title||(recordingName(p.source)?recordingName(p.source)+' · ':'')+clock(p.start_ms||0);}
function option(value,text){const o=n('option',text);o.value=value;return o;}
function refreshFilter(kind,key){
 const host=$('history-'+kind+'-filter'),all=$(host.id+'-all');
 const items=data[key],selected=selection[key],scrollTop=host.scrollTop;
 const visible=selected?items.filter(item=>selected.has(item.id)):items;
 all.checked=items.length>0&&visible.length===items.length;
 all.indeterminate=visible.length>0&&!all.checked;
 all.disabled=!items.length;
 all.onchange=()=>{
  selection[key]=all.checked?null:new Set();
  saveFilters();render();
 };
 host.replaceChildren();
 items.forEach(item=>{
  const label=n('label'),input=n('input');
  input.type='checkbox';input.value=item.id;
  input.checked=!selected||selected.has(item.id);
  input.onchange=()=>{
   const ids=selected||new Set(items.map(row=>row.id));
   if(input.checked)ids.add(item.id);else ids.delete(item.id);
   selection[key]=ids.size===items.length?null:ids;
   saveFilters();render();
   host.querySelector('input[value="'+item.id+'"]')?.focus({preventScroll:true});
  };
  label.append(input,n('span',item.title));host.append(label);
 });
 host.scrollTop=scrollTop;
 return visible;
}
function cellKey(songId,rehearsalId){return String(songId)+':'+String(rehearsalId);}
function indexPlays(){
 const onlyAudio=$('history-audio-filter').checked;
 playsByCell=new Map();
 data.plays.forEach(p=>{
  if(onlyAudio&&!playable(p)&&p.id!==sharedCell?.playId)return;
  const key=cellKey(p.song_collection_id,p.rehearsal_collection_id);
  if(!playsByCell.has(key))playsByCell.set(key,[]);
  playsByCell.get(key).push(p);
 });
}
function cellPlays(song,rehearsal){return playsByCell.get(cellKey(song.id,rehearsal.id))||[];}
function render(){
 if(!data)return;
 indexPlays();
 const songs=refreshFilter('song','songs').slice(),rehearsals=refreshFilter('rehearsal','rehearsals').slice();
 const selected=syncControls(songs,rehearsals);
 if(sharedCell){
  if(!songs.some(row=>row.id===sharedCell.song.id)) songs.push(sharedCell.song);
  if(!rehearsals.some(row=>row.id===sharedCell.rehearsal.id)) rehearsals.push(sharedCell.rehearsal);
 }
 const rows=transposed?songs:rehearsals, cols=transposed?rehearsals:songs;
 const matrix=$('history-matrix');
 if(!songs.length||!rehearsals.length){const empty=n('div',undefined,'history-empty'),icon=n('i');icon.className='ti ti-calendar-off';icon.setAttribute('aria-hidden','true');empty.append(icon,n('h3',selected?'Pro výběr nejsou žádná data':'Historie je zatím prázdná'),n('p',selected?'Změňte výběr skladeb nebo zkoušek.':'Až propojíte úsek zkoušky se skladbou, objeví se tady.'));matrix.replaceChildren(empty);return;}
 const table=n('table');table.className='history-table';table.style.minWidth=(160+cols.length*84)+'px';
 const head=n('thead'),hr=n('tr'),corner=n('th',transposed?'Skladba':'Zkouška','history-axis');corner.scope='col';hr.append(corner);
 cols.forEach(c=>{const th=n('th',c.title);th.title=c.title;th.scope='col';hr.append(th);});head.append(hr);table.append(head);const body=n('tbody');
 rows.forEach(row=>{
  const tr=n('tr'),rh=n('th',row.title);rh.title=row.title;rh.scope='row';tr.append(rh);
  cols.forEach(col=>{
   const song=transposed?row:col,rehearsal=transposed?col:row,td=n('td'),plays=cellPlays(song,rehearsal);
   td.dataset.songId=song.id;td.dataset.rehearsalId=rehearsal.id;
   if(plays.length || data.can_edit){
    const badge=n('button',String(plays.length),'history-count'+(plays.length?'':' is-empty'));
    badge.type='button';badge.setAttribute('aria-haspopup','dialog');badge.setAttribute('aria-controls','history-list');
    badge.title='Nahrávky a výstřižky: '+song.title+' × '+rehearsal.title+' ('+plays.length+')';badge.setAttribute('aria-label',badge.title);
    badge.onclick=()=>openList(song,rehearsal);td.append(badge);
   }else{const blank=n('span','—','history-blank');blank.setAttribute('aria-hidden','true');td.append(blank);}
   tr.append(td);
  });body.append(tr);
 });table.append(body);matrix.replaceChildren(table);matrix.scrollTo(scroll.x,scroll.y);
}
function renderList(){
 if(!listCell)return;
 const {song,rehearsal}=listCell,items=$('history-list').querySelector('.history-attempts'),plays=cellPlays(song,rehearsal);
 $('history-list-title').textContent=contextTitle(song.title,rehearsal.title);
 items.replaceChildren();
 $('history-cell-share')?.remove();
 if(share?.available){
  const button=share.button(()=>share.present([{label:'Buňka matice',target:sharedTarget(song,rehearsal)}]));
  button.id='history-cell-share';
  $('history-list-title').after(button);
 }
 $('history-list-add').hidden=false; window.Vz2Controls.permit($('history-list-add'),data.can_edit);
 host.renderCell({song,rehearsal,plays,items,onEdit:p=>{closeList();detail(p);}});
}
function openList(song,rehearsal){
 listCell={song,rehearsal};
 renderList();
 if(!$('history-list').open)$('history-list').showModal();
}
function focusCell(){
 if(!listCell||!host.active())return;
 const {song,rehearsal}=listCell;
 const badge=$('history-matrix').querySelector('[data-song-id="'+Number(song.id)+'"][data-rehearsal-id="'+Number(rehearsal.id)+'"] button');
 (badge||$('history-matrix')).focus({preventScroll:true});
}
function renderUnassigned(){
 const content=$('history-unassigned-content');content.replaceChildren();
 const sections=[
  {heading:'Úseky',items:data.unassigned_intervals,empty:'Žádné nezařazené úseky.',row:i=>[i.recording_title,'Zkouška: '+i.rehearsal_title+' · '+clock(i.start_ms)+'–'+clock(i.end_ms),i.start_body]},
  {heading:'Výstřižky',items:data.unassigned_clips,empty:'Žádné nezařazené výstřižky.',row:c=>[c.title,'Skladba: '+c.collection_title+(c.audio_state==='available'?'':' · Audio není dostupné')]}
 ];
 sections.forEach(({heading,items,empty,row})=>{
  const section=n('section',undefined,'history-unassigned-section'),title=n('h3',heading+' ('+items.length+')');section.append(title);
  if(!items.length)section.append(n('p',empty,'history-list-empty'));
  else{
   const list=n('ul',undefined,'history-unassigned-items');
   items.forEach(item=>{const [name,context,note]=row(item),li=n('li');li.append(n('strong',name),n('small',context));if(note?.trim())li.append(n('p',note,'history-candidate-note'));list.append(li);});
   section.append(list);
  }
  content.append(section);
 });
}
$('history-unassigned-open').onclick=()=>{
 const dialog=$('history-unassigned'),content=$('history-unassigned-content');
 if(data)renderUnassigned();else content.replaceChildren(n('p','Načítám nezařazené položky…'));
 dialog.showModal();
 if(!data)void loadHistory();
};
function returnToList(){if(!document.body.classList.contains('mix-workspace') && listCell && !$('history-workspace').hidden)openList(listCell.song,listCell.rehearsal);}
$('history-list-add').onclick=()=>{const {song,rehearsal}=listCell;closeList();openAdd(song,rehearsal);};
$('history-detail').addEventListener('close',()=>{if(!$('history-detail').open)returnToList();});
$('history-list').addEventListener('cancel',e=>{e.preventDefault();closeList();});
$('history-list').addEventListener('close',()=>{
 if($('history-list').open)return;
 host.closeCell();
 if(!$('history-detail').open&&!$('history-add').open&&!document.body.classList.contains('mix-workspace'))focusCell();
});
$('history-add').addEventListener('close',()=>{if(!$('history-list').open&&!$('history-add').open)focusCell();});
document.querySelectorAll('[data-history-back]').forEach(b=>b.onclick=()=>{$('history-add').close();returnToList();});
let editBusy=false;
async function saveEdit(button,error,body){
 if(editBusy)return;
 editBusy=true;button.disabled=true;error.textContent='';
 try{replaceHistory(await request(body),true);$('history-detail').close();}
 catch(e){error.textContent=e.message;}
 finally{editBusy=false;button.disabled=false;}
}
function clipEditor(p,error){
  const clips=data.unassigned_clips.filter(c=>c.collection_id==p.song_collection_id && c.rehearsal_collection_id==null),sel=n('select'),label=n('label','Připojený výstřižek');
  sel.append(option('','Bez připojeného výstřižku'));
  if(p.clip_recording_id)sel.append(option(p.clip_recording_id,recordingName(p.clip)||p.clip_title));
  clips.forEach(c=>sel.append(option(c.id,c.title)));sel.value=p.clip_recording_id||'';sel.id='history-clip-select';label.htmlFor=sel.id;
  const save=n('button');
  const updateAction=()=>{
   const next=sel.value?Number(sel.value):null;
   save.textContent=next?(p.clip_recording_id?'Změnit připojený výstřižek':'Připojit výstřižek'):(p.clip_recording_id?'Odpojit výstřižek':'Připojit výstřižek');
   save.disabled=next===(p.clip_recording_id??null);
  };
  sel.onchange=updateAction;updateAction();
  save.type='button';
  save.onclick=()=>saveEdit(save,error,{
   action:'update',id:p.id,revision:p.revision,song_collection_id:p.song_collection_id,
   rehearsal_collection_id:p.rehearsal_collection_id,clip_recording_id:sel.value?Number(sel.value):null
  });
 return [label,sel,save];
}
function removalControls(p,error){
  const del=n('button','Odebrat úsek z historie');del.className='danger';
  del.type='button';
  del.onclick=()=>{if(!confirm('Odebrat pouze historický úsek? Audio ani značky se nesmažou.'))return;
   saveEdit(del,error,{action:'delete',id:p.id,revision:p.revision});
  };
 return [n('p','Nahrávky, výstřižky a časové značky zůstanou zachované.','history-removal-help'),del];
}
function detail(p){
 const dialog=$('history-detail'),body=dialog.querySelector('.history-detail-body'),context=dialog.querySelector('.history-detail-context');
 context.replaceChildren(n('span','zkouška: ','history-context-label'),n('strong',p.rehearsal_title),n('span',' × ','history-context-cross'),n('span','skladba: ','history-context-label'),n('strong',p.song_title));
 $('history-detail-title').textContent=p.start_body?.trim()||title(p);
 body.replaceChildren();
 const editError=n('p','','error');
 editError.setAttribute('role','alert');
 if(p.can_edit)body.append(...clipEditor(p,editError),...removalControls(p,editError),editError);
 dialog.showModal();
}
let addBusy=false;
function renderCandidates(){
 const {song,rehearsal}=cell,box=$('history-add').querySelector('.history-candidates');box.replaceChildren();
 $('history-add').querySelector('.history-context').textContent=contextTitle(song.title,rehearsal.title);
 function candidate(key,name,description,startBody,fields){
  const row=n('div',undefined,'history-candidate'),text=n('div',undefined,'history-candidate-text'),add=n('button','Přidat');
  row.dataset.candidate=key;text.append(n('strong',name),n('small',description));
  if(startBody)text.append(n('p',startBody,'history-candidate-note'));
  add.type='button';add.disabled=addBusy;add.onclick=()=>addCandidate(fields,row);row.append(text,add);box.append(row);
 }
 data.unassigned_intervals.filter(i=>i.rehearsal_collection_id==rehearsal.id && i.can_assign!==false).forEach(i=>candidate(
  'i:'+i.recording_id+':'+i.start_timestamp_id+':'+i.end_timestamp_id,i.recording_title,
  'úsek: '+clock(i.start_ms)+' - '+clock(i.end_ms),i.start_body,
  {source_recording_id:Number(i.recording_id),start_timestamp_id:Number(i.start_timestamp_id),end_timestamp_id:Number(i.end_timestamp_id)}
 ));
 data.unassigned_clips.filter(c=>c.collection_id==song.id && (c.rehearsal_collection_id==null || c.rehearsal_collection_id==rehearsal.id)).forEach(c=>candidate(
  'c:'+c.id,c.title,'Výstřižek'+(c.audio_state==='available'?'':' · Audio není dostupné'),null,{clip_recording_id:Number(c.id)}
 ));
 if(!box.children.length)box.append(n('p','Pro tuto buňku není žádný dokončený nezařazený úsek ani volný výstřižek.'));
}
function openAdd(song,rehearsal){
 cell={song,rehearsal};renderCandidates();$('history-add').querySelector('.error').textContent='';$('history-add').querySelector('.history-add-status').textContent='';$('history-add').showModal();
}
async function addCandidate(fields,row){
 if(addBusy)return;
 const context=cell,dialog=$('history-add'),next=row.nextElementSibling?.querySelector('button')?.closest('[data-candidate]')?.dataset.candidate;
 addBusy=true;dialog.querySelectorAll('.history-candidate button').forEach(button=>button.disabled=true);dialog.querySelector('.error').textContent='';dialog.querySelector('.history-add-status').textContent='';
 try{
  replaceHistory(await request({action:'create',song_collection_id:Number(context.song.id),rehearsal_collection_id:Number(context.rehearsal.id),source_recording_id:null,start_timestamp_id:null,end_timestamp_id:null,clip_recording_id:null,...fields}),true);
  if(dialog.open && context===cell){
   addBusy=false;renderCandidates();dialog.querySelector('.history-add-status').textContent='Úsek přidán.';
   const remaining=[...dialog.querySelectorAll('.history-candidate')];
   (remaining.find(candidate=>candidate.dataset.candidate===next)?.querySelector('button')||remaining[0]?.querySelector('button')||dialog.querySelector('[data-history-close]')).focus({preventScroll:true});
  }
 }catch(error){if(dialog.open && context===cell)dialog.querySelector('.error').textContent=error.message;}
 finally{addBusy=false;dialog.querySelectorAll('.history-candidate button').forEach(button=>button.disabled=false);}
}
share?.register(['cell'],{
 async resolve(link,signal){
  const result=await share.read('php/ajax/vz2_history.php?view=matrix',signal);
  const song=result.songs.find(row=>row.id===link.song_id);
  const rehearsal=result.rehearsals.find(row=>row.id===link.rehearsal_id);
  if(!song||!rehearsal)throw share.unavailable();
  if(link.play_id&&!result.plays.some(row=>row.id===link.play_id&&row.song_collection_id===song.id&&row.rehearsal_collection_id===rehearsal.id))
   throw Object.assign(share.unavailable(),{fallback:sharedTarget(song,rehearsal),warning:'Můžete otevřít buňku bez konkrétního zahrání.'});
  return {result,song,rehearsal,playId:link.play_id};
 },
 async apply(link,plan,job){
  if(['history-detail','history-add'].some(id=>$(id).open)) throw Error('Nejdřív dokončete úpravu v Matici.');
  if(embedded&&!await window.Vz2App.activateShared({workspace:'history'},job.live))return false;
  if(!job.live()) return false;
  // The link has its own verified snapshot. An older background GET must
  // not replace it and abort the projection being awaited by revealPlay.
  ++writeGeneration;
  sharedCell=plan;
  replaceHistory(plan.result);
  openList(plan.song,plan.rehearsal);
  if(link.play_id)await host.revealPlay(link.play_id,job.live);
  else $('history-cell-share')?.focus();
  return job.live();
 }
});
document.querySelectorAll('[data-history-close]').forEach(b=>b.onclick=()=>b.closest('dialog')===$('history-list')?closeList():b.closest('dialog').close());
const reload = $('history-reload');
let loading = false;
async function loadHistory(){
 if(loading)return;
 loading=true;if(reload)reload.disabled=true;window.Vz2Notices.show($('history-status'),'Načítám historii…','info');
 const generation=writeGeneration;
 try{
  const result=await request();
  if(generation===writeGeneration)replaceHistory(result);
  window.Vz2Notices.show($('history-status'),'','info');
 }
 catch(e){
  if(!data&&$('history-unassigned').open){
   window.Vz2Notices.show($('history-status'),'');
   const content=$('history-unassigned-content');
   content.replaceChildren();
   window.Vz2Notices.retry(n('p'),e.message,content,loadHistory);
  }else window.Vz2Notices.show($('history-status'),e.message,'error');
 }
 finally{loading=false;if(reload)reload.disabled=false;}
};
if(reload)reload.onclick=loadHistory;
function syncControls(songs,rehearsals){
 const counts=[];
 if(songs.length!==data.songs.length)counts.push('Skladby: '+songs.length);
 if(rehearsals.length!==data.rehearsals.length)counts.push('Zkoušky: '+rehearsals.length);
 filter.classList.toggle('is-active',counts.length>0);
 $('history-filter-label').textContent=counts.join(' · ')||'Všechny skladby a zkoušky';
 $('history-audio-filter').closest('label').classList.toggle('is-active',$('history-audio-filter').checked);
 return counts.length>0;
}
$('history-song-filter-close').onclick=()=>{filter.open=false;filter.querySelector('summary').focus();};
$('history-orientation').onclick=e=>{transposed=!transposed;e.currentTarget.setAttribute('aria-pressed',String(transposed));render();};
$('history-audio-filter').onchange=()=>{saveFilters();render();};
$('history-matrix').onscroll=e=>{scroll={x:e.currentTarget.scrollLeft,y:e.currentTarget.scrollTop};};
const popupOpen=()=>filter.open&&!filter.closest('#history-sidebar-slot');
document.addEventListener('click',e=>{if(popupOpen()&&!filter.contains(e.target))filter.open=false;});
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||e.defaultPrevented||!popupOpen()||document.querySelector('dialog[open]'))return;
 filter.open=false;filter.querySelector('summary').focus();e.preventDefault();
});
document.addEventListener('vz2:workspace-changed',e=>{if(e.detail.workspace==='history')loadHistory();else {if($('history-list').open)closeList();if(popupOpen())filter.open=false;}});
document.addEventListener('vz2:timestamps-updated',()=>{if(host.active())loadHistory();});
if(host.active())loadHistory();
})();
