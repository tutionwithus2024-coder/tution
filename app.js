let gasUrl=localStorage.getItem('AK_LH_GAS_URL')||'';
let authToken=localStorage.getItem('AK_LH_TOKEN')||'';
let DB={students:[],batches:[],fees:[],attendance:[],tests:[],testMarks:[]};
let curSec='dashboard',feeB=null,feeSub='unpaid',attB=null,attSub='mark',attDate='',attLoc={},attRem={},attEdit=false,testB=null,testSub='tests',dashQ='',editingSibs=[],dashAttTab='Present';
const $=i=>document.getElementById(i),fmt=n=>'₹'+Number(n||0).toLocaleString('en-IN');
function today(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function curYM(){return today().slice(0,7);}
function prevYM(){const [y,m]=curYM().split('-').map(Number);return m===1?(y-1)+'-12':y+'-'+String(m-1).padStart(2,'0');}
function openM(i){window.scrollTo(0,0);$(i).classList.remove('hidden');}
function closeM(i){$(i).classList.add('hidden');}
function load(s){$('loader').classList.toggle('hidden',!s);$('loader').classList.toggle('flex',s);}
function toast(m,err=false){$('toast-msg').innerText=m;$('toast-icon').className=err?'fa-solid fa-circle-exclamation text-rose-400':'fa-solid fa-circle-check text-emerald-400';$('toast').classList.remove('hidden');setTimeout(()=>$('toast').classList.add('hidden'),3000);}

const bThemes=[
  'bg-sky-200 border-2 border-slate-900 text-slate-900',
  'bg-emerald-200 border-2 border-slate-900 text-slate-900',
  'bg-violet-200 border-2 border-slate-900 text-slate-900',
  'bg-amber-200 border-2 border-slate-900 text-slate-900',
  'bg-rose-200 border-2 border-slate-900 text-slate-900',
  'bg-teal-200 border-2 border-slate-900 text-slate-900'
];

async function api(action,extra={}){
  if(!gasUrl){openConnectModal();throw new Error('Connect Google Sheet first');}
  let res=await fetch(gasUrl,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({action,token:authToken,...extra})});
  let j=await res.json();
  if(j.authError){
    const lr=await fetch(gasUrl,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({action:'login',username:'admin',password:'ak1234'})});
    const lj=await lr.json();
    if(lj.ok){authToken=lj.token;localStorage.setItem('AK_LH_TOKEN',authToken);res=await fetch(gasUrl,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({action,token:authToken,...extra})});j=await res.json();}
    else{openConnectModal();throw new Error(lj.error||'Auth failed');}
  }
  if(!j.ok)throw new Error(j.error||'Failed');
  return j.data;
}

function openConnectModal(){$('inp-url').value=gasUrl;openM('modal-connect');}
async function saveUrlConnect(){
  const u=$('inp-url').value.trim();if(!u.startsWith('https://script.google.com/'))return toast('Invalid /exec URL',true);
  gasUrl=u;localStorage.setItem('AK_LH_GAS_URL',u);closeM('modal-connect');initLoad();
}

async function initLoad(){
  if(!gasUrl)return openConnectModal();
  load(true);
  try{DB=await api('getAllData');attDate=today();render();}
  catch(e){toast(e.message,true);}finally{load(false);}
}
document.addEventListener('DOMContentLoaded',initLoad);

const mColors={dashboard:'text-violet-800 bg-violet-100',fees:'text-emerald-800 bg-emerald-100',attendance:'text-teal-800 bg-teal-100',batches:'text-blue-800 bg-blue-100',tests:'text-purple-800 bg-purple-100',reports:'text-rose-800 bg-rose-100'};

function navTo(sec,keepB=false){
  curSec=sec;
  if(!keepB){if(sec==='fees')feeB=null;if(sec==='attendance')attB=null;if(sec==='tests')testB=null;}
  ['dashboard','fees','attendance','batches','tests','reports'].forEach(t=>{
    $('sec-'+t).classList.toggle('hidden',t!==sec);
    const dt=$('dtab-'+t),mt=$('mtab-'+t);
    if(dt)dt.className=t===sec?'py-3 tab-on':'py-3';
    if(mt)mt.className=t===sec?`flex flex-col items-center py-1 rounded-xl text-[10px] font-extrabold ${mColors[t]}`:'flex flex-col items-center py-1 rounded-xl text-[10px] font-bold text-slate-500';
  });
  render();window.scrollTo(0,0);
}

function getDOB(s){const m=s&&s.notes?String(s.notes).match(/DOB:(\d{4}-\d{2}-\d{2})/):null;return m?m[1]:'';}
function getSibs(s){const m=s&&s.notes?String(s.notes).match(/SIB:([A-Za-z0-9,-]+)/):null;return m?m[1].split(',').filter(Boolean):[];}
function buildNotes(dob,sibs){const p=[];if(dob)p.push('DOB:'+dob);if(sibs&&sibs.length)p.push('SIB:'+sibs.join(','));return p.join(' | ');}

function getBirthdays(){
  const td=today(),[ty,tm,tday]=td.split('-').map(Number),tdMD=td.slice(5,10),base=new Date(ty,tm-1,tday);
  const mN=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const todayList=[],upList=[];
  DB.students.filter(s=>s.status==='Active').forEach(s=>{
    const dob=getDOB(s);if(!dob)return;
    if(dob.slice(5,10)===tdMD){
      todayList.push({...s,dob,age:ty-Number(dob.slice(0,4))});
    }else{
      for(let i=1;i<=7;i++){
        const fd=new Date(base.getFullYear(),base.getMonth(),base.getDate()+i);
        const fMD=String(fd.getMonth()+1).padStart(2,'0')+'-'+String(fd.getDate()).padStart(2,'0');
        if(dob.slice(5,10)===fMD){upList.push({...s,dob,label:`${fd.getDate()} ${mN[fd.getMonth()]}`});break;}
      }
    }
  });
  return{todayList,upList};
}

function feeStats(){
  const cm=curYM(),pm=prevYM();
  let tExp=0,tRec=0,tPend=0,pCnt=0,uCnt=0;
  const stus=DB.students.map(s=>{
    const jYM=s.joiningDate?s.joiningDate.slice(0,7):cm;
    const lYM=s.leavingDate?s.leavingDate.slice(0,7):'';
    const isActDue=(s.status==='Active'&&jYM<cm);
    const isPausedDue=((s.status==='Pause'||s.status==='Left')&&lYM===pm&&jYM<=pm);
    const isDue=isActDue||isPausedDue;
    const exp=isDue?s.monthlyFee:0;
    const pays=DB.fees.filter(f=>f.admNo===s.admNo&&((f.paymentDate&&f.paymentDate.startsWith(cm))||f.feeMonth===cm));
    const rec=pays.reduce((a,b)=>a+b.amount,0);
    const pend=Math.max(0,exp-rec);
    tExp+=exp;tRec+=rec;tPend+=pend;
    if(pend>0)uCnt++;else pCnt++;
    return{...s,exp,rec,pend,isDue,lastPay:pays[0]?pays[0].paymentDate:'-'};
  });
  return{cm,stus,tExp,tRec,tPend,pCnt,uCnt};
}

function render(){
  if(curSec==='dashboard')renderDash();
  else if(curSec==='fees')renderFees();
  else if(curSec==='attendance')renderAtt();
  else if(curSec==='batches')renderBatches();
  else if(curSec==='tests')renderTests();
  else if(curSec==='reports')renderReports();
}

function renderBatchCards(onClickFn,extraInfoFn){
  if(!DB.batches.length)return'<div class="card p-8 rounded-2xl text-center text-sm font-semibold text-slate-500">No batches created yet. Go to Batches tab first!</div>';
  return`<div class="grid grid-cols-2 sm:grid-cols-3 gap-3">${DB.batches.map((b,i)=>{
    const cnt=DB.students.filter(s=>s.status==='Active'&&s.batches.includes(b.name)).length;
    const enc=encodeURIComponent(b.name),th=bThemes[i%bThemes.length];
    return`<button type="button" onclick="${onClickFn}(decodeURIComponent('${enc}'))" class="p-4 rounded-2xl text-left shadow-sm active:scale-95 transition ${th}">
      <span class="text-xs font-extrabold uppercase opacity-75">${b.batchClass||'Batch'}</span>
      <h3 class="font-extrabold text-base sm:text-lg mt-0.5 truncate">${b.name}</h3>
      <p class="text-xs font-bold mt-2">${extraInfoFn?extraInfoFn(b,cnt):cnt+' Students →'}</p>
    </button>`;
  }).join('')}</div>`;
}

function onDashSearch(val){
  dashQ=val.trim().toLowerCase();
  const box=$('dash-search-res');if(!box)return;
  if(!dashQ){box.innerHTML='';return;}
  const hits=DB.students.filter(s=>s.name.toLowerCase().includes(dashQ)||s.admNo.toLowerCase().includes(dashQ)||(s.parentPhone||'').includes(dashQ)||(s.studentPhone||'').includes(dashQ));
  box.innerHTML=hits.length?hits.map(s=>`
    <div class="card p-3 rounded-2xl flex justify-between items-center gap-2 bg-white">
      <div onclick="openStudentHistory('${s.admNo}')" class="min-w-0 cursor-pointer">
        <p class="font-extrabold text-sm truncate">${s.name} <span class="text-xs font-bold ${s.status==='Active'?'text-emerald-700':'text-amber-700'}">(${s.status})</span></p>
        <p class="text-xs text-slate-600 truncate">${s.studentClass} • ${s.batches.join(', ')||'No Batch'} • ${s.parentPhone||''}</p>
      </div>
      <div class="flex gap-1.5 shrink-0">
        <button type="button" onclick="openStudentHistory('${s.admNo}')" class="bg-sky-200 text-slate-900 border-2 border-slate-900 px-2.5 py-1.5 rounded-xl text-xs font-extrabold">History</button>
        <button type="button" onclick="openStudentModal('${s.admNo}')" class="bg-violet-200 text-slate-900 border-2 border-slate-900 px-2.5 py-1.5 rounded-xl text-xs font-extrabold">Edit</button>
      </div>
    </div>`).join(''):'<p class="card p-3 rounded-xl text-center text-xs font-bold text-slate-500">No student found with that name.</p>';
}

function renderDash(){
  const fs=feeStats(),unpaid=fs.stus.filter(s=>s.pend>0),act=DB.students.filter(s=>s.status==='Active').length;
  const td=today(),bdays=getBirthdays();
  let bdayHtml='';
  if(bdays.todayList.length||bdays.upList.length){
    bdayHtml=`<div class="bg-amber-200 border-2 border-slate-900 rounded-2xl p-3.5 space-y-2 shadow-sm">
      ${bdays.todayList.length?`<div class="font-extrabold text-sm text-slate-900">🎂 Happy Birthday Today!</div>
      <div class="space-y-1.5">${bdays.todayList.map(s=>`<div class="bg-white border-2 border-slate-900 rounded-xl p-2.5 flex justify-between items-center gap-2"><div><b class="text-sm">${s.name}</b> <span class="text-xs font-bold text-violet-700">(${s.studentClass}${s.age>0?` • ${s.age} yrs`:''})</span></div><button type="button" onclick="waBday('${s.admNo}')" class="bg-green-500 text-white border-2 border-slate-900 px-3 py-1.5 rounded-xl text-xs font-extrabold shrink-0"><i class="fa-brands fa-whatsapp mr-1"></i>Wish</button></div>`).join('')}</div>`:''}
      ${bdays.upList.length?`<p class="text-xs font-bold text-slate-800">🎈 Upcoming Birthdays: ${bdays.upList.map(s=>`${s.name} (${s.label})`).join(', ')}</p>`:''}
    </div>`;
  }

  // Today's Attendance Map (deduped per student, preferring specific batch over General)
  const tAttMap={};
  DB.attendance.filter(a=>a.date===td&&a.batchName==='General').forEach(a=>{tAttMap[a.admNo]=a;});
  DB.attendance.filter(a=>a.date===td&&a.batchName!=='General').forEach(a=>{tAttMap[a.admNo]=a;});
  const tAttRows=Object.values(tAttMap);
  const tPres=tAttRows.filter(a=>a.status==='Present');
  const tAbs=tAttRows.filter(a=>a.status==='Absent');
  const tLeave=tAttRows.filter(a=>a.status==='Leave');
  const tShow=dashAttTab==='Present'?tPres:(dashAttTab==='Absent'?tAbs:tLeave);

  $('sec-dashboard').innerHTML=`
  <div class="space-y-2">
    <div class="relative">
      <i class="fa-solid fa-magnifying-glass absolute left-3.5 top-3.5 text-slate-500"></i>
      <input type="text" id="dash-search" value="${dashQ}" oninput="onDashSearch(this.value)" placeholder="Search student name or phone for full history..." class="inp pl-10">
    </div>
    <div id="dash-search-res" class="space-y-2"></div>
  </div>
  ${bdayHtml}
  <div class="grid grid-cols-2 gap-3">
    <div onclick="navTo('batches')" class="c-blue text-white p-4 rounded-2xl shadow cursor-pointer">
      <div class="flex justify-between"><span class="text-xs font-bold uppercase text-blue-100">Total Students</span><i class="fa-solid fa-users bg-white/20 p-1.5 rounded-lg text-sm"></i></div>
      <h3 class="text-3xl font-extrabold mt-1">${act}</h3><p class="text-xs font-semibold text-blue-100">${DB.batches.length} Batches →</p>
    </div>
    <div onclick="feeB='ALL';feeSub='unpaid';navTo('fees',true)" class="top-grad border-2 border-slate-900 text-white p-4 rounded-2xl shadow cursor-pointer">
      <div class="flex justify-between"><span class="text-xs font-bold uppercase text-violet-100">Total Fees (${fs.cm})</span><i class="fa-solid fa-indian-rupee-sign bg-white/20 p-1.5 rounded-lg text-sm"></i></div>
      <h3 class="text-2xl font-extrabold mt-1">${fmt(fs.tExp)}</h3><p class="text-xs font-semibold text-violet-100">This Month Target →</p>
    </div>
    <div onclick="feeB='ALL';feeSub='paid';navTo('fees',true)" class="c-green text-white p-4 rounded-2xl shadow cursor-pointer">
      <div class="flex justify-between"><span class="text-xs font-bold uppercase text-emerald-100">Fees Received</span><i class="fa-solid fa-wallet bg-white/20 p-1.5 rounded-lg text-sm"></i></div>
      <h3 class="text-2xl font-extrabold mt-1">${fmt(fs.tRec)}</h3><p class="text-xs font-semibold text-emerald-100">${fs.pCnt} Clear / Running →</p>
    </div>
    <div onclick="feeB='ALL';feeSub='unpaid';navTo('fees',true)" class="c-rose text-white p-4 rounded-2xl shadow cursor-pointer">
      <div class="flex justify-between"><span class="text-xs font-bold uppercase text-rose-100">Fees Pending</span><i class="fa-solid fa-clock bg-white/20 p-1.5 rounded-lg text-sm"></i></div>
      <h3 class="text-2xl font-extrabold mt-1">${fmt(fs.tPend)}</h3><p class="text-xs font-bold text-rose-100">${fs.uCnt} Students Unpaid →</p>
    </div>
  </div>
  <div class="grid grid-cols-4 gap-2.5">
    <button type="button" onclick="navTo('fees')" class="card p-3 rounded-2xl text-center"><i class="fa-solid fa-indian-rupee-sign text-emerald-600 text-lg block mb-1"></i><span class="text-xs font-extrabold">Fees</span></button>
    <button type="button" onclick="navTo('attendance')" class="card p-3 rounded-2xl text-center"><i class="fa-solid fa-calendar-check text-teal-600 text-lg block mb-1"></i><span class="text-xs font-extrabold">Attend</span></button>
    <button type="button" onclick="navTo('tests')" class="card p-3 rounded-2xl text-center"><i class="fa-solid fa-file-pen text-purple-600 text-lg block mb-1"></i><span class="text-xs font-extrabold">Tests</span></button>
    <button type="button" onclick="navTo('reports')" class="card p-3 rounded-2xl text-center"><i class="fa-solid fa-chart-simple text-rose-600 text-lg block mb-1"></i><span class="text-xs font-extrabold">Reports</span></button>
  </div>

  <!-- TODAY'S ATTENDANCE LIST ON DASHBOARD -->
  <div class="card rounded-2xl overflow-hidden">
    <div class="px-4 py-3 border-b-2 border-slate-800 bg-teal-100 flex justify-between items-center">
      <h3 class="font-extrabold text-sm text-teal-950">Today's Attendance (${td})</h3>
      <button type="button" onclick="navTo('attendance')" class="text-xs font-extrabold text-teal-800">Mark / Edit →</button>
    </div>
    <div class="grid grid-cols-3 gap-1.5 p-2.5 bg-slate-50 border-b-2 border-slate-200">
      <button type="button" onclick="dashAttTab='Present';renderDash()" class="py-2 rounded-xl text-xs font-extrabold border-2 border-slate-900 ${dashAttTab==='Present'?'bg-emerald-600 text-white':'bg-white text-emerald-800'}">Present (${tPres.length})</button>
      <button type="button" onclick="dashAttTab='Absent';renderDash()" class="py-2 rounded-xl text-xs font-extrabold border-2 border-slate-900 ${dashAttTab==='Absent'?'bg-rose-600 text-white':'bg-white text-rose-700'}">Absent (${tAbs.length})</button>
      <button type="button" onclick="dashAttTab='Leave';renderDash()" class="py-2 rounded-xl text-xs font-extrabold border-2 border-slate-900 ${dashAttTab==='Leave'?'bg-amber-500 text-white':'bg-white text-amber-800'}">Leave (${tLeave.length})</button>
    </div>
    <div class="divide-y-2 divide-slate-200 max-h-60 overflow-y-auto">${tShow.length?tShow.map(x=>`<div class="px-4 py-2.5 flex justify-between items-center gap-2"><div onclick="openStudentHistory('${x.admNo}')" class="cursor-pointer min-w-0"><p class="font-extrabold text-sm truncate">${x.studentName}</p><p class="text-xs text-slate-600">${x.batchName}${x.remark?' • '+x.remark:''}</p></div><div class="flex items-center gap-1.5 shrink-0">${x.status==='Absent'?`<button type="button" onclick="waAbs('${x.admNo}')" class="bg-green-200 text-green-900 border-2 border-slate-900 p-1.5 rounded-lg text-xs"><i class="fa-brands fa-whatsapp"></i></button>`:''}<span class="text-xs font-extrabold px-2 py-0.5 rounded ${x.status==='Present'?'bg-emerald-100 text-emerald-800':(x.status==='Absent'?'bg-rose-100 text-rose-800':'bg-amber-100 text-amber-800')}">${x.status}</span></div></div>`).join(''):`<p class="p-5 text-center text-sm font-semibold text-slate-500">No ${dashAttTab} students marked today yet.</p>`}</div>
  </div>

  <!-- THIS MONTH PENDING FEES -->
  <div class="card rounded-2xl overflow-hidden">
    <div class="px-4 py-3 border-b-2 border-slate-800 bg-rose-100 flex justify-between items-center"><h3 class="font-extrabold text-sm text-rose-950">This Month Pending (${unpaid.length} Students)</h3><button type="button" onclick="navTo('fees')" class="text-xs font-extrabold text-rose-700">Batch Wise →</button></div>
    <div class="divide-y-2 divide-slate-200 max-h-72 overflow-y-auto">${unpaid.length?unpaid.map(s=>`<div class="px-4 py-3 flex justify-between items-center gap-2"><div><p onclick="openStudentHistory('${s.admNo}')" class="font-extrabold text-sm cursor-pointer">${s.name} <span class="text-violet-700">(${s.batches.join(', ')||'No Batch'})</span> ${s.status!=='Active'?`<span class="bg-amber-200 text-amber-950 text-[10px] px-1.5 py-0.5 rounded">${s.status}</span>`:''}</p><p class="text-xs font-medium text-slate-600">Joined: ${s.joiningDate} • Paid: ${fmt(s.rec)} • <b class="text-rose-600">${fmt(s.pend)}</b></p></div><div class="flex gap-1.5"><button type="button" onclick="openFeeModal('${s.admNo}')" class="bg-emerald-600 text-white border-2 border-slate-900 px-3 py-1.5 rounded-xl text-xs font-extrabold">Pay</button><button type="button" onclick="waFee('${s.admNo}',${s.pend})" class="bg-green-200 text-green-900 border-2 border-slate-900 p-2 rounded-xl text-xs"><i class="fa-brands fa-whatsapp"></i></button></div></div>`).join(''):'<p class="p-6 text-center text-sm font-semibold text-slate-500">No pending fees right now!</p>'}</div>
  </div>`;
  if(dashQ)onDashSearch(dashQ);
}

// FEES
function selectFeeBatch(bn){feeB=bn;render();}
function renderFees(){
  const fs=feeStats();
  if(!feeB){
    $('sec-fees').innerHTML=`<div class="flex justify-between items-center"><h2 class="font-extrabold text-base">Select Batch (${fs.cm})</h2><button type="button" onclick="feeB='ALL';render()" class="text-xs font-extrabold bg-violet-200 text-slate-900 border-2 border-slate-900 px-3 py-1.5 rounded-xl">View All</button></div>
    ${renderBatchCards('selectFeeBatch',(b,cnt)=>{const bs=fs.stus.filter(s=>s.batches.includes(b.name)),pend=bs.reduce((x,y)=>x+y.pend,0);return`${cnt} Students • Due: ${fmt(pend)}`;})}`;
    return;
  }
  const list=fs.stus.filter(s=>feeB==='ALL'||s.batches.includes(feeB)),unpaid=list.filter(s=>s.pend>0),paid=list.filter(s=>s.pend<=0&&(s.status==='Active'||s.rec>0));
  const bRec=list.reduce((a,b)=>a+b.rec,0),bPend=list.reduce((a,b)=>a+b.pend,0),show=feeSub==='unpaid'?unpaid:paid;
  $('sec-fees').innerHTML=`
  <div class="flex justify-between items-center"><button type="button" onclick="feeB=null;render()" class="text-xs font-extrabold bg-white border-2 border-slate-900 px-3 py-1.5 rounded-xl">← All Batches</button><h2 class="font-extrabold text-base text-violet-800">${feeB==='ALL'?'All Batches':feeB} (${fs.cm})</h2><span></span></div>
  <div class="grid grid-cols-2 gap-3 text-center">
    <div class="c-green text-white p-3.5 rounded-2xl"><p class="text-xs font-bold text-emerald-100">COLLECTED</p><b class="text-xl">${fmt(bRec)}</b></div>
    <div class="c-rose text-white p-3.5 rounded-2xl"><p class="text-xs font-bold text-rose-100">PENDING</p><b class="text-xl">${fmt(bPend)}</b></div>
  </div>
  <div class="grid grid-cols-2 gap-2.5">
    <button type="button" onclick="feeSub='unpaid';render()" class="py-3 rounded-xl text-sm font-extrabold border-2 border-slate-900 ${feeSub==='unpaid'?'bg-rose-600 text-white':'bg-white text-rose-700'}">Unpaid (${unpaid.length})</button>
    <button type="button" onclick="feeSub='paid';render()" class="py-3 rounded-xl text-sm font-extrabold border-2 border-slate-900 ${feeSub==='paid'?'bg-emerald-600 text-white':'bg-white text-emerald-700'}">Paid / Clear (${paid.length})</button>
  </div>
  <div class="space-y-2.5">${show.length?show.map(s=>`<div class="card p-4 rounded-2xl flex justify-between items-center gap-2"><div><h4 onclick="openStudentHistory('${s.admNo}')" class="font-extrabold text-base cursor-pointer">${s.name} ${s.status!=='Active'?`<span class="bg-amber-200 text-xs px-1.5 py-0.5 rounded">${s.status}</span>`:''}</h4><p class="text-xs text-violet-700 font-bold">${fmt(s.monthlyFee)}/mo • Joined ${s.joiningDate}</p><p class="text-xs font-semibold mt-0.5">This Mo Paid: <b class="text-emerald-700">${fmt(s.rec)}</b> • ${s.pend>0?`Pending: <b class="text-rose-600">${fmt(s.pend)}</b>`:(s.isDue?`Status: <b class="text-emerald-700">Paid (${s.lastPay})</b>`:`Status: <b class="text-sky-700">Running Month</b>`)}</p></div><div class="flex gap-1.5 shrink-0"><button type="button" onclick="openFeeModal('${s.admNo}')" class="bg-emerald-600 text-white border-2 border-slate-900 px-3 py-2 rounded-xl text-xs font-extrabold">+ Pay</button>${s.pend>0?`<button type="button" onclick="waFee('${s.admNo}',${s.pend})" class="bg-green-200 text-green-900 border-2 border-slate-900 p-2 rounded-xl text-sm"><i class="fa-brands fa-whatsapp"></i></button>`:''}</div></div>`).join(''):'<div class="card p-8 rounded-2xl text-center text-sm font-semibold text-slate-500">No students here.</div>'}</div>`;
}

// ATTENDANCE
function setAttDate(val){
  if(!val)return;
  if(val>today()){toast('Future date attendance not allowed!',true);attDate=today();syncAtt();render();return;}
  attDate=val;syncAtt();render();
}
function selectAttBatch(bn){attB=bn;syncAtt();attSub=attEdit?'mark':'Present';render();}
function syncAtt(){
  attLoc={};attRem={};if(!attDate||attDate>today())attDate=today();
  DB.attendance.filter(a=>a.date===attDate&&a.batchName==='General').forEach(a=>{attLoc[a.admNo]=a.status;attRem[a.admNo]=a.remark||'';});
  DB.attendance.filter(a=>a.date===attDate&&a.batchName===attB).forEach(a=>{attLoc[a.admNo]=a.status;attRem[a.admNo]=a.remark||'';});
  attEdit=!DB.attendance.some(x=>x.date===attDate&&x.batchName===attB);
}
function markAllAtt(st){attEdit=true;attSub='mark';DB.students.filter(s=>s.status==='Active'&&s.batches.includes(attB)).forEach(s=>{attLoc[s.admNo]=st;});render();}
function renderAtt(){
  if(!attDate||attDate>today())attDate=today();
  if(!attB){
    $('sec-attendance').innerHTML=`<div class="flex justify-between items-center"><h2 class="font-extrabold text-base">Select Batch for Attendance</h2><input type="date" value="${attDate}" max="${today()}" onchange="setAttDate(this.value)" class="border-2 border-slate-800 bg-white rounded-xl px-2.5 py-1.5 text-sm font-bold"></div>
    ${renderBatchCards('selectAttBatch',(b,cnt)=>{const saved=DB.attendance.filter(a=>a.date===attDate&&a.batchName===b.name);return saved.length?`${cnt} Students • <span class="text-emerald-800 font-extrabold">Saved ✓ (Edit)</span>`:`${cnt} Students • Tap to Mark →`;})}`;
    return;
  }
  const list=DB.students.filter(s=>s.status==='Active'&&s.batches.includes(attB));
  let p=0,a=0,l=0;list.forEach(s=>{const st=attLoc[s.admNo]||'Present';if(st==='Present')p++;else if(st==='Absent')a++;else l++;});
  const tot=list.length,pPct=tot?Math.round((p/tot)*100):0,aPct=tot?Math.round((a/tot)*100):0;
  const show=attSub==='mark'?list:list.filter(s=>(attLoc[s.admNo]||'Present')===attSub);
  const isSaved=DB.attendance.some(x=>x.date===attDate&&x.batchName===attB);
  const savedDates=[...new Set(DB.attendance.filter(x=>x.batchName===attB&&x.date<=today()).map(x=>x.date))].sort().reverse().slice(0,5);

  $('sec-attendance').innerHTML=`
  <div class="flex justify-between items-center"><button type="button" onclick="attB=null;render()" class="text-xs font-extrabold bg-white border-2 border-slate-900 px-3 py-1.5 rounded-xl">← All Batches</button><h2 class="font-extrabold text-base text-teal-800">${attB}</h2><span class="text-xs font-extrabold px-2.5 py-1 rounded-lg border-2 border-slate-900 ${isSaved?'bg-emerald-200 text-emerald-950':'bg-amber-200 text-amber-950'}">${isSaved?'Saved ✓':'New'}</span></div>
  ${savedDates.length?`<div class="flex items-center gap-1.5 overflow-x-auto pb-1"><span class="text-xs font-bold text-slate-600 shrink-0">Saved:</span>${savedDates.map(d=>`<button type="button" onclick="setAttDate('${d}')" class="px-2.5 py-1 rounded-lg text-xs font-bold border-2 border-slate-800 shrink-0 ${attDate===d?'bg-teal-600 text-white':'bg-white text-slate-800'}">${d} ✓</button>`).join('')}</div>`:''}
  <div class="card p-3 rounded-2xl flex flex-wrap justify-between items-center gap-2">
    <input type="date" value="${attDate}" max="${today()}" onchange="setAttDate(this.value)" class="border-2 border-slate-800 rounded-xl px-2.5 py-1.5 text-sm font-bold">
    <div class="flex gap-1.5">
      ${attEdit?`<button type="button" onclick="markAllAtt('Present')" class="bg-emerald-200 text-slate-900 border-2 border-slate-900 px-3 py-2 rounded-xl text-xs font-extrabold">All P</button><button type="button" onclick="saveAttNow()" class="c-teal text-white border-2 border-slate-900 px-4 py-2 rounded-xl text-sm font-extrabold">${isSaved?'Update':'Save'}</button>`:`<button type="button" onclick="attEdit=true;attSub='mark';render()" class="bg-violet-600 text-white border-2 border-slate-900 px-4 py-2 rounded-xl text-sm font-extrabold"><i class="fa-solid fa-pen mr-1"></i>Edit Attendance</button>`}
    </div>
  </div>
  <div class="grid grid-cols-4 gap-1.5">
    <button type="button" onclick="attSub='mark';render()" class="py-2 rounded-xl text-xs font-extrabold border-2 border-slate-900 ${attSub==='mark'?'top-grad text-white':'bg-white'}">All</button>
    <button type="button" onclick="attSub='Present';render()" class="py-2 rounded-xl text-[11px] font-extrabold border-2 border-slate-900 ${attSub==='Present'?'bg-emerald-600 text-white':'bg-emerald-100 text-emerald-900'}">Pres ${p} (${pPct}%)</button>
    <button type="button" onclick="attSub='Absent';render()" class="py-2 rounded-xl text-[11px] font-extrabold border-2 border-slate-900 ${attSub==='Absent'?'bg-rose-600 text-white':'bg-rose-100 text-rose-900'}">Abs ${a} (${aPct}%)</button>
    <button type="button" onclick="attSub='Leave';render()" class="py-2 rounded-xl text-[11px] font-extrabold border-2 border-slate-900 ${attSub==='Leave'?'bg-amber-500 text-white':'bg-amber-100 text-amber-900'}">Leave (${l})</button>
  </div>
  <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">${show.length?show.map(s=>{
    const st=attLoc[s.admNo]||'Present',rem=attRem[s.admNo]||'';
    const cP=attEdit?`attLoc['${s.admNo}']='Present';render()`:`toast('Tap Edit Attendance button first')`;
    const cA=attEdit?`attLoc['${s.admNo}']='Absent';render()`:`toast('Tap Edit Attendance button first')`;
    const cL=attEdit?`attLoc['${s.admNo}']='Leave';render()`:`toast('Tap Edit Attendance button first')`;
    return`<div class="card p-3.5 rounded-2xl space-y-2"><div class="flex justify-between items-center gap-2"><div><h4 onclick="openStudentHistory('${s.admNo}')" class="font-extrabold text-base cursor-pointer">${s.name}</h4><p class="text-xs font-semibold text-slate-500">${s.studentClass} • ${s.admNo}</p></div><div class="flex bg-slate-200 p-1 rounded-xl gap-1 border border-slate-800 ${attEdit?'':'opacity-80'}"><button type="button" onclick="${cP}" class="px-3 py-1.5 rounded-lg text-xs font-extrabold ${st==='Present'?'bg-emerald-600 text-white':'text-slate-700'}">P</button><button type="button" onclick="${cA}" class="px-3 py-1.5 rounded-lg text-xs font-extrabold ${st==='Absent'?'bg-rose-600 text-white':'text-slate-700'}">A</button><button type="button" onclick="${cL}" class="px-3 py-1.5 rounded-lg text-xs font-extrabold ${st==='Leave'?'bg-amber-500 text-white':'text-slate-700'}">L</button></div></div>${st==='Leave'?`<input type="text" value="${rem}" ${attEdit?'':'disabled'} onchange="attRem['${s.admNo}']=this.value" placeholder="Leave reason..." class="inp text-sm bg-amber-50">`:''}</div>`;
  }).join(''):'<div class="col-span-full card p-8 rounded-2xl text-center text-sm font-semibold text-slate-500">No students in this list.</div>'}</div>`;
}
async function saveAttNow(){
  if(attDate>today())return toast('Future date attendance not allowed!',true);
  const list=DB.students.filter(s=>s.status==='Active'&&s.batches.includes(attB));
  if(!list.length)return toast('No students in batch',true);load(true);
  try{DB=await api('saveAttendance',{payload:{date:attDate,batchName:attB,records:list.map(s=>({admNo:s.admNo,studentName:s.name,status:attLoc[s.admNo]||'Present',remark:attRem[s.admNo]||''}))}});syncAtt();attSub='Present';render();toast(`Attendance saved for ${attB}!`);}catch(e){toast(e.message,true);}finally{load(false);}
}

// BATCHES + COMPLETE STUDENT HISTORY
function renderBatches(){
  $('sec-batches').innerHTML=`<div class="flex justify-between items-center"><h2 class="font-extrabold text-base">Batches (${DB.batches.length})</h2><button type="button" onclick="openBatchModal(null)" class="c-teal text-white border-2 border-slate-900 px-3.5 py-2 rounded-xl text-sm font-extrabold">+ Create Batch</button></div>
  <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">${DB.batches.length?DB.batches.map((b,i)=>{
    const actCnt=DB.students.filter(s=>s.status==='Active'&&s.batches.includes(b.name)).length;
    const totCnt=DB.students.filter(s=>s.batches.includes(b.name)).length;
    const enc=encodeURIComponent(b.name),th=bThemes[i%bThemes.length];
    return`<div class="p-4 rounded-2xl space-y-3 shadow-sm ${th}"><div class="flex justify-between items-start"><div><h3 class="font-extrabold text-lg">${b.name}</h3><p class="text-xs font-bold opacity-80">${b.batchClass||''} • ${b.timing||''}</p></div><div class="flex gap-1.5"><button type="button" onclick="openBatchModal('${b.id}')" class="p-2 bg-white border-2 border-slate-900 rounded-xl text-xs"><i class="fa-solid fa-pen"></i></button><button type="button" onclick="delBatch('${b.id}',decodeURIComponent('${enc}'))" class="p-2 bg-white border-2 border-slate-900 text-rose-600 rounded-xl text-xs"><i class="fa-solid fa-trash"></i></button></div></div><div class="flex justify-between items-center bg-white border-2 border-slate-900 p-2.5 rounded-xl text-sm font-extrabold"><span>Active: ${actCnt} (All: ${totCnt})</span><button type="button" onclick="openBatchStus(decodeURIComponent('${enc}'))" class="text-violet-700 underline">View →</button></div></div>`;
  }).join(''):'<div class="col-span-full card p-8 rounded-2xl text-center text-sm font-semibold text-slate-500">No batches yet. Tap "+ Create Batch"!</div>'}</div>`;
}
function openBatchStus(bn){
  const inB=DB.students.filter(s=>s.batches.includes(bn)),notIn=DB.students.filter(s=>!s.batches.includes(bn)&&s.status==='Active'),enc=encodeURIComponent(bn);
  $('mbs-title').innerText=`${bn} (${inB.length} Students)`;
  $('mbs-body').innerHTML=`<button type="button" onclick="closeM('modal-batch-stus');openStudentModal(null,decodeURIComponent('${enc}'))" class="w-full top-grad text-white border-2 border-slate-900 py-2.5 rounded-xl font-extrabold text-sm">+ Add New Student to ${bn}</button>
  <div class="divide-y-2 divide-slate-200 border-2 border-slate-800 rounded-xl">${inB.map(s=>{
    const stBadge=s.status==='Active'?'':'<span class="bg-amber-200 text-amber-950 text-[10px] px-1.5 py-0.5 rounded ml-1">'+s.status+'</span>';
    return`<div class="p-3 flex justify-between items-center gap-2"><span onclick="closeM('modal-batch-stus');openStudentHistory('${s.admNo}')" class="font-extrabold text-sm cursor-pointer min-w-0 truncate">${s.name}${stBadge} <span class="text-slate-500 font-normal">(${s.studentClass})</span></span><div class="flex gap-2 shrink-0"><button type="button" onclick="closeM('modal-batch-stus');openStudentHistory('${s.admNo}')" class="bg-sky-100 text-sky-900 px-2 py-1 rounded-lg font-extrabold text-xs">History</button><button type="button" onclick="closeM('modal-batch-stus');openStudentModal('${s.admNo}')" class="text-violet-700 font-extrabold text-xs">Edit</button><button type="button" onclick="togStuBat('${s.admNo}',decodeURIComponent('${enc}'),false)" class="text-rose-600 font-extrabold text-xs">Remove</button></div></div>`;
  }).join('')||'<p class="p-4 text-slate-500 text-center">No students in this batch.</p>'}</div>
  ${notIn.length?`<div class="flex gap-2 pt-1"><select id="mbs-add" class="inp flex-1 text-sm">${notIn.map(s=>`<option value="${s.admNo}">${s.name}</option>`).join('')}</select><button type="button" onclick="togStuBat($('mbs-add').value,decodeURIComponent('${enc}'),true)" class="bg-emerald-600 text-white border-2 border-slate-900 px-3.5 rounded-xl font-extrabold text-xs">+ Add</button></div>`:''}`;
  openM('modal-batch-stus');
}
async function togStuBat(adm,bn,add){
  const s=DB.students.find(x=>x.admNo===adm);if(!s)return;
  let bs=[...s.batches];if(add&&!bs.includes(bn))bs.push(bn);if(!add)bs=bs.filter(x=>x!==bn);
  load(true);try{DB=await api('editStudent',{payload:{...s,batches:bs}});openBatchStus(bn);render();}catch(e){toast(e.message,true);}finally{load(false);}
}

function openStudentHistory(admNo){
  const s=DB.students.find(x=>x.admNo===admNo);if(!s)return;
  const att=DB.attendance.filter(a=>a.admNo===admNo).slice().reverse();
  const p=att.filter(a=>a.status==='Present').length,a=att.filter(a=>a.status==='Absent').length,l=att.filter(a=>a.status==='Leave').length;
  const pays=DB.fees.filter(f=>f.admNo===admNo),totPaid=pays.reduce((sum,x)=>sum+x.amount,0);
  const tms=DB.testMarks.filter(m=>m.admNo===admNo).slice().reverse(),dob=getDOB(s);
  const mySibIds=getSibs(s);
  const sibs=DB.students.filter(x=>x.admNo!==s.admNo&&(mySibIds.includes(x.admNo)||getSibs(x).includes(s.admNo)));

  $('td-title').innerText=`${s.name} (${s.admNo})`;
  $('td-meta').innerText=`${s.studentClass} • ${s.status} • Joined: ${s.joiningDate}${dob?' • DOB: '+dob:''}`;
  $('td-del').classList.add('hidden');
  $('td-body').innerHTML=`
    <div class="flex gap-2">
      <button type="button" onclick="closeM('modal-test-det');openStudentModal('${s.admNo}')" class="flex-1 bg-violet-600 text-white border-2 border-slate-900 py-2 rounded-xl text-xs font-extrabold">✏️ Edit Student</button>
      <button type="button" onclick="closeM('modal-test-det');openFeeModal('${s.admNo}')" class="flex-1 bg-emerald-600 text-white border-2 border-slate-900 py-2 rounded-xl text-xs font-extrabold">+ Pay Fee</button>
    </div>
    <div class="bg-slate-50 border-2 border-slate-800 p-2.5 rounded-xl text-xs space-y-1">
      <div><b>Batches:</b> ${s.batches.join(', ')||'None'}</div>
      <div><b>Father:</b> ${s.fatherName||'-'} (${s.parentPhone||'-'})</div>
      ${s.motherName||s.studentPhone?`<div><b>Mother:</b> ${s.motherName||'-'} (${s.studentPhone||'-'})</div>`:''}
      ${sibs.length?`<div><b>Brother/Sister:</b> ${sibs.map(x=>`<button type="button" onclick="openStudentHistory('${x.admNo}')" class="underline text-violet-700 font-bold mr-2">${x.name} (${x.studentClass})</button>`).join('')}</div>`:''}
      ${s.leavingDate?`<div><b>Pause/Leave Date:</b> ${s.leavingDate}</div>`:''}
    </div>
    <div class="grid grid-cols-3 gap-2 text-center text-xs">
      <div class="bg-emerald-100 border-2 border-slate-800 p-2 rounded-xl">Present<br><b class="text-base">${p}</b></div>
      <div class="bg-rose-100 border-2 border-slate-800 p-2 rounded-xl">Absent<br><b class="text-base">${a}</b></div>
      <div class="bg-amber-100 border-2 border-slate-800 p-2 rounded-xl">Leave<br><b class="text-base">${l}</b></div>
    </div>
    <div class="bg-emerald-50 border-2 border-slate-800 p-2.5 rounded-xl space-y-1">
      <div class="flex justify-between font-extrabold text-xs"><span>Total Fees Paid:</span><span class="text-emerald-700">${fmt(totPaid)}</span></div>
      ${pays.length?pays.map(f=>`<div class="flex justify-between text-xs pt-1 border-t border-emerald-200"><span>${f.paymentDate} (${f.feeMonth} • ${f.mode})</span><b class="text-emerald-700">+${fmt(f.amount)}</b></div>`).join(''):'<p class="text-xs text-slate-500">No fee payments yet.</p>'}
    </div>
    <div>
      <h4 class="font-extrabold text-xs uppercase text-slate-600 mb-1">Attendance Dates (${att.length})</h4>
      <div class="border-2 border-slate-800 rounded-xl divide-y max-h-36 overflow-y-auto">${att.length?att.map(x=>`<div class="p-2 flex justify-between text-xs"><span><b>${x.date}</b> (${x.batchName})</span><b class="${x.status==='Present'?'text-emerald-700':(x.status==='Absent'?'text-rose-600':'text-amber-700')}">${x.status}</b></div>`).join(''):'<p class="p-2 text-center text-xs text-slate-500">No attendance yet.</p>'}</div>
    </div>
    ${tms.length?`<div><h4 class="font-extrabold text-xs uppercase text-slate-600 mb-1">Tests (${tms.length})</h4><div class="border-2 border-slate-800 rounded-xl divide-y">${tms.map(m=>`<div class="p-2 flex justify-between text-xs"><span><b>${m.testName}</b> (${m.testDate})</span><b>${m.obtained}/${m.maxMarks}</b></div>`).join('')}</div></div>`:''}
  `;
  openM('modal-test-det');
}

// TESTS
function selectTestBatch(bn){testB=bn;testSub='tests';render();}
function renderTests(){
  if(!testB){
    $('sec-tests').innerHTML=`<div class="flex justify-between items-center"><h2 class="font-extrabold text-base">Select Batch for Tests</h2><button type="button" onclick="openTestModal()" class="c-purple text-white border-2 border-slate-900 px-3.5 py-2 rounded-xl text-sm font-extrabold">+ Add Test</button></div>
    ${renderBatchCards('selectTestBatch',(b,cnt)=>{const tCnt=DB.tests.filter(t=>t.batch===b.name).length;return`${tCnt} Tests • ${cnt} Students →`;})}`;
    return;
  }
  const tList=DB.tests.filter(t=>t.batch===testB||t.batch==='ALL'),sList=DB.students.filter(s=>s.batches.includes(testB));
  $('sec-tests').innerHTML=`
  <div class="flex justify-between items-center"><button type="button" onclick="testB=null;render()" class="text-xs font-extrabold bg-white border-2 border-slate-900 px-3 py-1.5 rounded-xl">← All Batches</button><h2 class="font-extrabold text-base text-purple-800">${testB}</h2><button type="button" onclick="openTestModal('${encodeURIComponent(testB)}')" class="c-purple text-white border-2 border-slate-900 px-3 py-1.5 rounded-xl text-xs font-extrabold">+ Test</button></div>
  <div class="grid grid-cols-2 gap-2.5">
    <button type="button" onclick="testSub='tests';render()" class="py-2.5 rounded-xl text-sm font-extrabold border-2 border-slate-900 ${testSub==='tests'?'c-purple text-white':'bg-white text-purple-800'}">All Tests (${tList.length})</button>
    <button type="button" onclick="testSub='students';render()" class="py-2.5 rounded-xl text-sm font-extrabold border-2 border-slate-900 ${testSub==='students'?'top-grad text-white':'bg-white text-violet-800'}">Student Reports (${sList.length})</button>
  </div>
  ${testSub==='tests'?`<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">${tList.length?tList.map(t=>{const ms=DB.testMarks.filter(m=>m.testId===t.testId),avg=ms.length?Math.round(ms.reduce((a,b)=>a+(b.obtained/t.maxMarks)*100,0)/ms.length):0;return`<div onclick="openTestDet('${t.testId}')" class="card p-4 rounded-2xl cursor-pointer space-y-2 border-t-4 border-t-purple-600"><div class="flex justify-between text-xs font-bold"><span class="bg-purple-100 text-purple-800 px-2 py-0.5 rounded">${t.subject}</span><span class="text-slate-500">${t.testDate}</span></div><h3 class="font-extrabold text-base">${t.testName}</h3><div class="flex justify-between text-sm pt-2 border-t font-bold"><span>${ms.length} Students</span><b class="text-purple-700">Avg ${avg}% →</b></div></div>`;}).join(''):'<div class="col-span-full card p-8 rounded-2xl text-center text-sm font-semibold text-slate-500">No tests in this batch yet.</div>'}</div>`
  :`<div class="space-y-2.5">${sList.length?sList.map(s=>{const ms=DB.testMarks.filter(m=>m.admNo===s.admNo);return`<div onclick="openStudentTestReport('${s.admNo}')" class="card p-4 rounded-2xl flex justify-between items-center cursor-pointer"><div><h4 class="font-extrabold text-base">${s.name}</h4><p class="text-xs font-semibold text-slate-500">${ms.length} Tests Taken</p></div><span class="text-sm font-extrabold text-purple-700">View Report →</span></div>`;}).join(''):'<div class="card p-8 rounded-2xl text-center text-sm text-slate-500">No students in batch.</div>'}</div>`}`;
}

function openStudentTestReport(admNo){
  const s=DB.students.find(x=>x.admNo===admNo);if(!s)return;
  const ms=DB.testMarks.filter(m=>m.admNo===admNo).slice().sort((a,b)=>a.testDate.localeCompare(b.testDate));
  $('td-title').innerText=`${s.name} — Test Report`;
  $('td-meta').innerText=`${s.admNo} • ${s.studentClass} • ${ms.length} Tests`;
  $('td-del').classList.add('hidden');
  $('td-body').innerHTML=ms.length?ms.map(m=>{
    const pct=Math.round((m.obtained/m.maxMarks)*100),pass=m.obtained>=m.passingMarks;
    return`<div class="p-3 border-2 border-slate-800 rounded-xl flex justify-between items-center text-sm"><div><b>${m.testName}</b> (${m.subject})<p class="text-xs text-slate-500">${m.testDate}</p></div><div><b>${m.obtained}/${m.maxMarks} (${pct}%)</b> <span class="ml-1 font-extrabold ${pass?'text-emerald-600':'text-rose-600'}">${pass?'PASS':'FAIL'}</span></div></div>`;
  }).join(''):'<p class="p-6 text-center text-sm text-slate-500">No tests recorded for this student yet.</p>';
  openM('modal-test-det');
}

function renderReports(){
  const d=new Date(),cy=d.getFullYear(),ly=cy-1,cm=curYM(),lmD=new Date(d.getFullYear(),d.getMonth()-1,1),lm=lmD.getFullYear()+'-'+String(lmD.getMonth()+1).padStart(2,'0');
  const admCM=DB.students.filter(s=>s.joiningDate&&s.joiningDate.startsWith(cm)).length,admLM=DB.students.filter(s=>s.joiningDate&&s.joiningDate.startsWith(lm)).length;
  const admCY=DB.students.filter(s=>s.joiningDate&&s.joiningDate.startsWith(String(cy))).length,admLY=DB.students.filter(s=>s.joiningDate&&s.joiningDate.startsWith(String(ly))).length;
  const feeCM=DB.fees.filter(f=>f.paymentDate&&f.paymentDate.startsWith(cm)).reduce((a,b)=>a+b.amount,0),feeLM=DB.fees.filter(f=>f.paymentDate&&f.paymentDate.startsWith(lm)).reduce((a,b)=>a+b.amount,0);
  const feeCY=DB.fees.filter(f=>f.paymentDate&&f.paymentDate.startsWith(String(cy))).reduce((a,b)=>a+b.amount,0),feeLY=DB.fees.filter(f=>f.paymentDate&&f.paymentDate.startsWith(String(ly))).reduce((a,b)=>a+b.amount,0);
  $('sec-reports').innerHTML=`
  <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
    <div class="card p-4 rounded-2xl space-y-3"><h3 class="font-extrabold text-base text-indigo-900">Admissions Report</h3><div class="grid grid-cols-2 gap-2.5 text-center text-xs"><div class="bg-indigo-200 border-2 border-slate-900 p-3 rounded-xl"><p class="font-extrabold">THIS MONTH</p><b class="text-2xl">${admCM}</b></div><div class="bg-slate-100 border-2 border-slate-800 p-3 rounded-xl"><p class="font-bold">LAST MONTH</p><b class="text-2xl">${admLM}</b></div><div class="bg-violet-200 border-2 border-slate-900 p-3 rounded-xl"><p class="font-extrabold">THIS YEAR (${cy})</p><b class="text-2xl">${admCY}</b></div><div class="bg-slate-100 border-2 border-slate-800 p-3 rounded-xl"><p class="font-bold">LAST YEAR (${ly})</p><b class="text-2xl">${admLY}</b></div></div></div>
    <div class="card p-4 rounded-2xl space-y-3"><h3 class="font-extrabold text-base text-emerald-900">Fee Collection Report</h3><div class="grid grid-cols-2 gap-2.5 text-center text-xs"><div class="bg-emerald-200 border-2 border-slate-900 p-3 rounded-xl"><p class="font-extrabold">THIS MONTH</p><b class="text-xl">${fmt(feeCM)}</b></div><div class="bg-slate-100 border-2 border-slate-800 p-3 rounded-xl"><p class="font-bold">LAST MONTH</p><b class="text-xl">${fmt(feeLM)}</b></div><div class="bg-teal-200 border-2 border-slate-900 p-3 rounded-xl"><p class="font-extrabold">THIS YEAR (${cy})</p><b class="text-xl">${fmt(feeCY)}</b></div><div class="bg-slate-100 border-2 border-slate-800 p-3 rounded-xl"><p class="font-bold">LAST YEAR (${ly})</p><b class="text-xl">${fmt(feeLY)}</b></div></div></div>
  </div>
  <div class="card p-4 rounded-2xl space-y-2"><h3 class="font-extrabold text-base">Batch-Wise Students</h3>${DB.batches.map(b=>`<div class="flex justify-between py-2 border-b-2 border-slate-200 text-sm font-bold"><span>${b.name}</span><b class="text-violet-700">${DB.students.filter(s=>s.status==='Active'&&s.batches.includes(b.name)).length} Active</b></div>`).join('')||'<p class="text-sm text-slate-500">No batches.</p>'}</div>`;
}

// CRUD HANDLERS + EXPLICIT SIBLING SEARCH LINKING
function renderSibChips(){
  const box=$('f-sib-chips');if(!box)return;
  box.innerHTML=editingSibs.map(id=>{
    const st=DB.students.find(x=>x.admNo===id);
    return st?`<span class="inline-flex items-center gap-1 bg-white border-2 border-slate-900 px-2 py-0.5 rounded-lg text-xs font-bold">${st.name} <button type="button" onclick="removeSibLink('${id}')" class="text-rose-600 ml-1">×</button></span>`:'';
  }).join('');
}
function removeSibLink(id){editingSibs=editingSibs.filter(x=>x!==id);renderSibChips();}
function filterSiblingList(val){
  const q=val.trim().toLowerCase(),res=$('f-sib-results'),curAdm=$('f-stu-admno').value;if(!res)return;
  if(!q){res.innerHTML='';return;}
  const hits=DB.students.filter(x=>x.admNo!==curAdm&&!editingSibs.includes(x.admNo)&&(x.name.toLowerCase().includes(q)||(x.fatherName||'').toLowerCase().includes(q)||(x.parentPhone||'').includes(q))).slice(0,5);
  res.innerHTML=hits.length?hits.map(x=>`<div onclick="addSibLink('${x.admNo}')" class="p-2 bg-white border-2 border-slate-800 rounded-lg flex justify-between items-center text-xs cursor-pointer hover:bg-sky-50"><span><b>${x.name}</b> (${x.studentClass})</span><span class="bg-sky-600 text-white px-2 py-0.5 rounded font-bold">+ Add</span></div>`).join(''):'<p class="text-xs text-slate-600 p-1">No matching student found.</p>';
}
function addSibLink(admNo){
  const x=DB.students.find(s=>s.admNo===admNo);if(!x)return;
  if(!editingSibs.includes(admNo))editingSibs.push(admNo);
  if(!$('f-stu-father').value)$('f-stu-father').value=x.fatherName||'';
  if(!$('f-stu-pphone').value)$('f-stu-pphone').value=x.parentPhone||'';
  if(!$('f-stu-mother').value)$('f-stu-mother').value=x.motherName||'';
  if(!$('f-stu-mphone').value)$('f-stu-mphone').value=x.studentPhone||'';
  if(!$('f-stu-addr').value)$('f-stu-addr').value=x.address||'';
  if($('f-sib-search'))$('f-sib-search').value='';
  if($('f-sib-results'))$('f-sib-results').innerHTML='';
  renderSibChips();
  toast(`${x.name} linked as Brother/Sister!`);
}

function openStudentModal(adm,preBatch=''){
  const s=adm?DB.students.find(x=>x.admNo===adm):null;
  editingSibs=s?getSibs(s):[];
  const form=document.querySelector('#modal-student form');
  let sibBox=$('f-stu-sib-box');
  if(!sibBox){sibBox=document.createElement('div');sibBox.id='f-stu-sib-box';form.prepend(sibBox);}
  if(DB.students.length){
    sibBox.className='bg-sky-100 border-2 border-slate-900 rounded-xl p-2.5 space-y-1.5';
    sibBox.innerHTML=`<label class="lbl text-xs">👨‍👧‍👦 Link Brother / Sister (Optional)</label><div id="f-sib-chips" class="flex flex-wrap gap-1.5"></div><input type="text" id="f-sib-search" oninput="filterSiblingList(this.value)" placeholder="Search brother/sister name to link..." class="inp text-sm py-1.5"><div id="f-sib-results" class="space-y-1"></div>`;
    renderSibChips();
  }else{sibBox.className='hidden';sibBox.innerHTML='';}

  $('stu-m-title').innerText=s?`Edit Student (${s.admNo})`:'Add Student';
  $('f-stu-admno').value=s?s.admNo:'';$('f-stu-name').value=s?s.name:'';$('f-stu-class').value=s?s.studentClass:'';
  $('f-stu-fee').value=s?s.monthlyFee:'';$('f-stu-father').value=s?s.fatherName:'';$('f-stu-pphone').value=s?s.parentPhone:'';
  $('f-stu-mother').value=s?(s.motherName||''):'';$('f-stu-mphone').value=s?(s.studentPhone||''):'';
  $('f-stu-jdate').value=s?s.joiningDate:today();$('f-stu-dob').value=s?getDOB(s):'';$('f-stu-dob').max=today();
  $('f-stu-status').value=s?s.status:'Active';$('f-stu-ldate').value=s?s.leavingDate:'';$('f-stu-addr').value=s?s.address:'';
  const del=$('f-stu-del');del.classList.toggle('hidden',!s);if(s)del.onclick=()=>delStudent(s.admNo);
  const cbs=s?s.batches:(preBatch?[preBatch]:[]);
  $('f-stu-batches').innerHTML=DB.batches.map(b=>`<label class="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border-2 border-slate-800 rounded-lg"><input type="checkbox" class="fstb w-4 h-4" value="${b.name}" ${cbs.includes(b.name)?'checked':''}><span>${b.name}</span></label>`).join('')||'<span class="text-slate-500">Create a batch first</span>';
  openM('modal-student');
}
async function saveStudentForm(e){
  e.preventDefault();const adm=$('f-stu-admno').value,batches=[...document.querySelectorAll('.fstb:checked')].map(c=>c.value),dob=$('f-stu-dob').value;
  closeM('modal-student');load(true);
  try{DB=await api(adm?'editStudent':'addStudent',{payload:{admNo:adm,name:$('f-stu-name').value,studentClass:$('f-stu-class').value,monthlyFee:$('f-stu-fee').value,fatherName:$('f-stu-father').value,parentPhone:$('f-stu-pphone').value,motherName:$('f-stu-mother').value,studentPhone:$('f-stu-mphone').value,batches,joiningDate:$('f-stu-jdate').value,status:$('f-stu-status').value,leavingDate:$('f-stu-ldate').value,address:$('f-stu-addr').value,notes:buildNotes(dob,editingSibs)}});render();toast('Saved!');}catch(err){toast(err.message,true);}finally{load(false);}
}
async function delStudent(adm){if(!confirm('Delete this student?'))return;closeM('modal-student');load(true);try{DB=await api('deleteStudent',{admNo:adm});render();toast('Deleted');}catch(e){toast(e.message,true);}finally{load(false);}}

function openBatchModal(id){
  const b=id?DB.batches.find(x=>x.id===id):null;
  $('bat-m-title').innerText=b?'Edit Batch':'Create Batch';$('f-bat-id').value=b?b.id:'';$('f-bat-old').value=b?b.name:'';
  $('f-bat-name').value=b?b.name:'';$('f-bat-class').value=b?b.batchClass:'';$('f-bat-time').value=b?b.timing:'';openM('modal-batch');
}
async function saveBatchForm(e){
  e.preventDefault();const id=$('f-bat-id').value;closeM('modal-batch');load(true);
  try{DB=await api(id?'editBatch':'addBatch',{payload:{id,oldName:$('f-bat-old').value,name:$('f-bat-name').value,batchClass:$('f-bat-class').value,timing:$('f-bat-time').value,status:'Active'}});render();toast('Batch saved!');}catch(err){toast(err.message,true);}finally{load(false);}
}
async function delBatch(id,bn){if(!confirm(`Delete batch "${bn}"?`))return;load(true);try{DB=await api('deleteBatch',{batchId:id,batchName:bn});render();toast('Batch deleted');}catch(e){toast(e.message,true);}finally{load(false);}}

function openFeeModal(adm=''){
  if(!DB.students.length)return toast('Add student first',true);
  $('f-fee-admno').innerHTML=DB.students.map(s=>`<option value="${s.admNo}">${s.name} (${s.studentClass})</option>`).join('');
  if(adm)$('f-fee-admno').value=adm;$('f-fee-month').value=curYM();$('f-fee-date').value=today();updateFeeHint();openM('modal-fee');
}
function updateFeeHint(){const s=feeStats().stus.find(x=>x.admNo===$('f-fee-admno').value);if(s){$('f-fee-hint').innerText=`This Month Pending: ${fmt(s.pend)} | Fee: ${fmt(s.monthlyFee)}`;$('f-fee-amount').value=s.pend>0?s.pend:s.monthlyFee;}}
async function saveFeeForm(e){
  e.preventDefault();const adm=$('f-fee-admno').value,s=DB.students.find(x=>x.admNo===adm);closeM('modal-fee');load(true);
  try{DB=await api('recordFee',{payload:{admNo:adm,studentName:s?s.name:'',feeMonth:$('f-fee-month').value,paymentDate:$('f-fee-date').value,amount:$('f-fee-amount').value,mode:$('f-fee-mode').value}});render();toast('Fee saved!');}catch(err){toast(err.message,true);}finally{load(false);}
}

function openTestModal(encPre=''){
  if(!DB.students.length)return toast('Add student first',true);
  $('f-test-batch').innerHTML='<option value="ALL">All Batches</option>'+DB.batches.map(b=>`<option value="${b.name}">${b.name}</option>`).join('');
  if(encPre)$('f-test-batch').value=decodeURIComponent(encPre);
  $('f-test-date').value=today();renderTestMarksInp();openM('modal-test');
}
function renderTestMarksInp(){
  const b=$('f-test-batch').value,list=DB.students.filter(s=>s.status==='Active'&&(b==='ALL'||s.batches.includes(b)));
  $('f-test-marks').innerHTML=list.map(s=>`<div class="flex justify-between items-center p-2.5"><span class="font-bold text-sm">${s.name}</span><input type="number" data-adm="${s.admNo}" data-name="${s.name}" min="0" placeholder="Marks" class="ftm w-24 border-2 border-slate-700 rounded-lg px-2 py-1.5 text-center text-base font-bold"></div>`).join('')||'<p class="p-3 text-center text-slate-500">No students</p>';
}
async function saveTestForm(e){
  e.preventDefault();const ml=[];document.querySelectorAll('.ftm').forEach(i=>{if(i.value!=='')ml.push({admNo:i.dataset.adm,studentName:i.dataset.name,obtained:Number(i.value)});});
  if(!ml.length)return toast('Enter marks for at least 1 student',true);closeM('modal-test');load(true);
  try{DB=await api('saveTestWithMarks',{payload:{testName:$('f-test-name').value,subject:$('f-test-sub').value,batch:$('f-test-batch').value,testDate:$('f-test-date').value,maxMarks:$('f-test-max').value,passingMarks:$('f-test-pass').value,marksList:ml}});e.target.reset();render();toast('Test saved!');}catch(err){toast(err.message,true);}finally{load(false);}
}
function openTestDet(tid){
  const t=DB.tests.find(x=>x.testId===tid);if(!t)return;
  const ms=DB.testMarks.filter(m=>m.testId===tid).sort((a,b)=>b.obtained-a.obtained);
  $('td-title').innerText=`${t.testName} (${t.subject})`;$('td-meta').innerText=`${t.testDate} • ${t.batch} • Max: ${t.maxMarks}`;
  $('td-del').classList.remove('hidden');
  $('td-body').innerHTML=ms.map((m,i)=>`<div onclick="openStudentTestReport('${m.admNo}')" class="p-3 border-2 border-slate-800 rounded-xl flex justify-between text-sm cursor-pointer hover:bg-slate-50"><div><b class="mr-1">#${i+1}</b>${m.studentName}</div><div><b>${m.obtained}/${t.maxMarks}</b> (${Math.round((m.obtained/t.maxMarks)*100)}%) <span class="ml-1 font-extrabold ${m.obtained>=t.passingMarks?'text-emerald-600':'text-rose-600'}">${m.obtained>=t.passingMarks?'PASS':'FAIL'}</span></div></div>`).join('');
  $('td-del').onclick=async()=>{if(!confirm('Delete test?'))return;closeM('modal-test-det');load(true);try{DB=await api('deleteTest',{testId:tid});render();toast('Deleted');}catch(e){toast(e.message,true);}finally{load(false);}};
  openM('modal-test-det');
}

function waFee(adm,pend){
  const s=DB.students.find(x=>x.admNo===adm);let ph=((s&&(s.parentPhone||s.studentPhone))||'').replace(/\D/g,'');
  if(ph.length===10)ph='91'+ph;if(!ph)return toast('No phone saved',true);
  window.open(`https://wa.me/${ph}?text=${encodeURIComponent(`Hello, fee reminder from *AK Learning Hub* for *${s.name}*. Pending Fee: *₹${pend}*. Thank you!`)}`,'_blank');
}
function waAbs(adm){
  const s=DB.students.find(x=>x.admNo===adm);let ph=((s&&(s.parentPhone||s.studentPhone))||'').replace(/\D/g,'');
  if(ph.length===10)ph='91'+ph;if(!ph)return toast('No phone saved',true);
  window.open(`https://wa.me/${ph}?text=${encodeURIComponent(`Hello, *${s.name}* is marked *ABSENT* today (${today()}) at *AK Learning Hub*.`)}`,'_blank');
}
function waBday(adm){
  const s=DB.students.find(x=>x.admNo===adm);let ph=((s&&(s.parentPhone||s.studentPhone))||'').replace(/\D/g,'');
  if(ph.length===10)ph='91'+ph;if(!ph)return toast('No phone saved',true);
  window.open(`https://wa.me/${ph}?text=${encodeURIComponent(`🎂 *Happy Birthday ${s.name}!* 🎉\nWishing you a wonderful year ahead full of happiness, health & success in your studies!\n\n— Best wishes from *AK Learning Hub* 🌟`)}`,'_blank');
}
