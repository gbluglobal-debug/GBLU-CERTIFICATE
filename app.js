const db=supabase.createClient(CONFIG.url,CONFIG.anonKey),$=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const ok=r=>{if(r.error){alert(r.error.message);throw r.error}return r.data};
let rows=[];
const on=(id,fn,ev='submit')=>$(id).addEventListener(ev,async e=>{e.preventDefault();const b=e.submitter;if(b)b.disabled=true;try{await fn(e)}finally{if(b)b.disabled=false}});

async function verify(code){
  const r=ok(await db.rpc('verify_certificate',{p_code:code}))[0];
  const head=!r?'INVALID CERTIFICATE':{valid:'VALID CERTIFICATE',revoked:'REVOKED CERTIFICATE',pending:'PENDING – NOT YET VALID',reissued:'REISSUED – NO LONGER CURRENT'}[r.status];
  $('vr').innerHTML=`<h3>${head}</h3>`+(r?[r.code,r.recipient,r.title,r.achievement,r.program,r.issue_date||'Issue date not recorded','Global Business & Leadership Union'].map(v=>`<div>${esc(v)}</div>`).join(''):'');
}
on('vf',()=>verify($('vc').value));
const q=new URLSearchParams(location.search).get('verify');
if(q){$('vc').value=q;$('login').hidden=true;verify(q)}

async function load(){
  const s=(await db.auth.getSession()).data.session;
  $('admin').hidden=!s;$('login').hidden=!!s||!!q;if(!s)return;
  const ps=ok(await db.from('programs').select().order('year'));
  $('prog').innerHTML=ps.map(p=>`<option value="${p.id}">${esc(p.name)} (${p.year})</option>`).join('');
  rows=ok(await db.from('certificates').select('*,members(full_name,member_no),programs(name)').order('created_at'));
  const m=await db.from('members').select('id',{count:'exact',head:true});
  $('stats').textContent=`${m.count} members, ${rows.length} certificates, ${ps.length} programs`;
  draw();
}
function draw(){
  const t=$('q').value.toLowerCase();
  $('tb').innerHTML='<tr><th>Code<th>Recipient<th>Achievement<th>Status<th>Actions</tr>'+rows.map((c,i)=>[c.code,c.members.full_name,c.members.member_no,c.programs.name,c.achievement].join(' ').toLowerCase().includes(t)?`<tr><td>${esc(c.code)}<td>${esc(c.members.full_name)}<br><small>${esc(c.members.member_no)}</small><td>${esc(c.achievement)}<td>${esc(c.status)}<td><button data-i="${i}" data-a="png">PNG</button> <button data-i="${i}" data-a="pdf">PDF</button> <button data-i="${i}" data-a="revoke">Revoke</button>`:'').join('');
}
$('q').oninput=draw;
on('lf',async()=>{ok(await db.auth.signInWithPassword({email:$('em').value,password:$('pw').value}));await load()});
on('reset',async()=>{ok(await db.auth.resetPasswordForEmail($('em').value,{redirectTo:location.origin+location.pathname}));alert('Check your email.')},'click');
db.auth.onAuthStateChange(async ev=>{if(ev==='PASSWORD_RECOVERY'){const p=prompt('New password');if(p)ok(await db.auth.updateUser({password:p}))}});
on('out',async()=>{await db.auth.signOut();location.reload()},'click');
on('pf',async()=>{ok(await db.from('programs').insert({name:$('pn').value,code:$('pc').value.toUpperCase(),year:+$('py').value}));$('pf').reset();await load()});
on('cf',async()=>{
  const names=$('names').value.split('\n').map(s=>s.trim()).filter(Boolean),done=[];
  try{for(const n of names)done.push(ok(await db.rpc('issue_certificate',{p_program:$('prog').value,p_name:n,p_title:$('title').value,p_achievement:$('ach').value,p_description:$('desc').value,p_date:$('date').value||null})))}
  finally{$('names').value=names.slice(done.length).join('\n');await load()}
  alert('Issued: '+done.join(', '));
});
on('af',async()=>{ok(await db.storage.from('assets').upload($('an').value,$('afile').files[0],{upsert:true}));alert('Asset saved.')});

async function asset(n){const i=new Image();i.src=URL.createObjectURL(ok(await db.storage.from('assets').download(n)));await i.decode();return i}
async function render(c){
  const [logo,sig,seal]=await Promise.all(['logo','signature','seal'].map(asset));
  const cv=document.createElement('canvas'),W=cv.width=3508,H=cv.height=2480,x=cv.getContext('2d');
  const N='#081830',G='#b08930',I='#282c38';
  x.fillStyle='#fdfbf6';x.fillRect(0,0,W,H);
  const box=(m,w,col)=>{x.strokeStyle=col;x.lineWidth=w;x.strokeRect(m,m,W-2*m,H-2*m)};
  box(78,36,N);box(132,14,G);box(160,4,G);
  const T=(s,y,size,col=I,style='',cx=W/2,max=2900)=>{x.font=`${style} ${size}px "Palatino Linotype","TeX Gyre Pagella",Palatino,serif`;x.fillStyle=col;x.textAlign='center';x.fillText(s,cx,y,max)};
  const line=(a,b,y,col)=>{x.fillStyle=col;x.fillRect(a,y,b-a,5)};
  x.drawImage(logo,W/2-260,200,520,520);x.strokeStyle=G;x.lineWidth=8;x.strokeRect(W/2-264,196,528,528);
  T('GLOBAL BUSINESS & LEADERSHIP UNION',825,70,N,'bold');
  T(c.title.toUpperCase(),985,132,G,'bold');
  T('This certificate is proudly presented to',1085,58,I,'italic');
  T(c.members.full_name,1260,170,N,'bold');line(1104,2404,1303,G);
  const words=c.description.split(/\s+/),ls=[''];
  x.font='49px Palatino,serif';
  for(const w of words){const t=(ls.at(-1)+' '+w).trim();x.measureText(t).width>2100?ls.push(w):ls[ls.length-1]=t}
  ls.slice(0,2).forEach((s,i)=>T(s,1390+i*68,49));
  T(c.programs.name.toUpperCase(),1555,66,N,'bold');T(c.achievement,1635,52,G,'bold');
  T('Your contribution, creativity, and commitment to teamwork and entrepreneurship are highly appreciated.',1718,45);
  T('Congratulations on this remarkable achievement!',1783,45);
  T('Authorized by:',1845,44,I,'italic',900);
  const k=Math.min(640/sig.width,300/sig.height);x.drawImage(sig,900-sig.width*k/2,1855,sig.width*k,sig.height*k);
  line(470,1330,2142,N);T('Dagmawi Tadesse',2200,56,N,'bold',900);T('Founder & Chief Executive Officer',2248,37,I,'',900);T('Global Business & Leadership Union',2290,37,I,'',900);
  x.drawImage(seal,2370,1790,500,500);
  const qr=new Image();qr.src='gblu-qr.png';await qr.decode();x.drawImage(qr,1625,1805,300,300);
  T('Connect. Lead. Build. Grow.',2160,54,G,'italic',1775);
  T('Certificate ID: '+c.code,2260,37,I,'',1775);
  if(c.issue_date)T('Issued: '+c.issue_date,2310,37,I,'',1775);
  return cv;
}
$('tb').onclick=async e=>{
  const {i,a}=e.target.dataset;if(!a)return;const c=rows[i];
  if(a==='revoke'){if(!confirm('Revoke '+c.code+'?'))return;ok(await db.from('certificates').update({status:'revoked'}).eq('code',c.code));return load()}
  if(c.status!=='valid')return alert('Only valid certificates can be downloaded.');
  const cv=await render(c);
  if(a==='png'){const l=document.createElement('a');l.href=cv.toDataURL('image/png');l.download=c.code+'.png';l.click()}
  else{const p=new jspdf.jsPDF({orientation:'landscape',unit:'mm',format:'a4'});p.addImage(cv.toDataURL('image/jpeg',.95),'JPEG',0,0,297,210);p.save(c.code+'.pdf')}
};
$('csv').onclick=()=>{
  const f=v=>'"'+String(v??'').replace(/^[=+\-@]/,"'$&").replace(/"/g,'""')+'"';
  const t=[['code','member_id','recipient','title','achievement','program','issue_date','status'],...rows.map(c=>[c.code,c.members.member_no,c.members.full_name,c.title,c.achievement,c.programs.name,c.issue_date,c.status])].map(r=>r.map(f).join(',')).join('\n');
  const l=document.createElement('a');l.href=URL.createObjectURL(new Blob(['\ufeff'+t],{type:'text/csv'}));l.download='gblu-certificates.csv';l.click();
};
load();
