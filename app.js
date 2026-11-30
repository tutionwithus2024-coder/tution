let gasUrl=localStorage.getItem('AK_LH_GAS_URL')||'';
let authToken=localStorage.getItem('AK_LH_TOKEN')||'';
let DB={students:[],batches:[],fees:[],attendance:[],tests:[],testMarks:[]};
let curSec='dashboard',feeB=null,feeSub='unpaid',attB=null,attSub='mark',attDate='',attLoc={},attRem={},attEdit=false,testB=null,testSub='tests';
const $=i=>document.getElementById(i),fmt=n=>'₹'+Number(n||0).toLocaleString('en-IN');
function today(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function curYM(){return today().slice(0,7);}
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

// CURRENT MONTH FEE ENGINE (Post-Paid: Joined before this month -> Due on 1st of this month)
function feeStats(){
  const cm=curYM();
  let tExp=0,tRec=0,tPend=0,pCnt=0,uCnt=0;
  const stus=DB.students.map(s=>{
    const jYM=s.joiningDate?s.joiningDate.slice(0,7):cm;
    const isLeftPast=s.status==='Left'&&(!s.leavingDate||s.leavingDate.slice(0,7)<cm);
    const isDue=(s.status==='Active'||!isLeftPast)&&jYM<cm;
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

function renderDash(){
  const fs=feeStats(),unpaid=fs.stus.filter(s=>s.pend>0),act=DB.students.filter(s=>s.status==='Active').length;
  const bdays=getBirthdays();
  let bdayHtml='';
  if(bdays.todayList.length||bdays.upList.length){
    bdayHtml=`<div class="bg-amber-200 border-2 border-slate-900 rounded-2xl p-3.5 space-y-2 shadow-sm">
      ${bdays.todayList.length?`<div class="font-extrabold text-sm text-slate-900">🎂 Happy Birthday Today!</div>
      <div class="space-y-1.5">${bdays.todayList.map(s=>`<div class="bg-white border-2 border-slate-900 rounded-xl p-2.5 flex justify-between items-center gap-2"><div><b class="text-sm">${s.name}</b> <span class="text-xs font-bold text-violet-700">(${s.studentClass}${s.age>0?` • ${s.age} yrs`:''})</span></div><button type="button" onclick="waBday('${s.admNo}')" class="bg-green-500 text-white border-2 border-slate-900 px-3 py-1.5 rounded-xl text-xs font-extrabold shrink-0"><i class="fa-brands fa-whatsapp mr-1"></i>Wish</button></div>`).join('')}</div>`:''}
      ${bdays.upList.length?`<p class="text-xs font-bold text-slate-800">🎈 Upcoming Birthdays: ${bdays.upList.map(s=>`${s.name} (${s.label})`).join(', ')}</p>`:''}
    </div>`;
  }

  $('sec-dashboard').innerHTML=`
  ${bdayHtml}
  <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
    <div onclick="navTo('batches')" class="c-blue text-white p-4 rounded-2xl shadow cursor-pointer">
      <div class="flex justify-between"><span class="text-xs font-bold uppercase text-blue-100">Total Students</span><i class="fa-solid fa-users bg-white/20 p-1.5 rounded-lg text-sm"></i></div>
      <h3 class="text-3xl font-extrabold mt-1">${act}</h3><p class="text-xs font-semibold text-blue-100">${DB.batches.length} Batches →</p>
    </div>
    <div onclick="feeB='ALL';feeSub='paid';navTo('fees',true)" class="c-green text-white p-4 rounded-2xl shadow cursor-pointer">
      <div class="flex justify-between"><span class="text-xs font-bold uppercase text-emerald-100">Received (${fs.cm})</span><i class="fa-solid fa-wallet bg-white/20 p-1.5 rounded-lg text-sm"></i></div>
      <h3 class="text-2xl font-extrabold mt-1">${fmt(fs.tRec)}</h3><p class="text-xs font-semibold text-emerald-100">${fs.pCnt} Clear / Running →</p>
    </div>
    <div onclick="feeB='ALL';feeSub='unpaid';navTo('fees',true)" class="c-rose text-white p-4 rounded-2xl shadow cursor-pointer col-span-2 sm:col-span-1">
      <div class="flex justify-between"><span class="text-xs font-bold uppercase text-rose-100">Pending (${fs.cm})</span><i class="fa-solid fa-clock bg-white/20 p-1.5 rounded-lg text-sm"></i></div>
      <h3 class="text-2xl font-extrabold mt-1">${fmt(fs.tPend)}</h3><p class="text-xs font-bold text-rose-100">${fs.uCnt} Students Unpaid →</p>
    </div>
  </div>
  <div class="grid grid-cols-4 gap-2.5">
    <button type="button" onclick="navTo('fees')" class="card p-3 rounded-2xl text-center"><i class="fa-solid fa-indian-rupee-sign text-emerald-600 text-lg block mb-1"></i><span class="text-xs font-extrabold">Fees</span></button>
    <button type="button" onclick="navTo('attendance')" class="card p-3 rounded-2xl text-center"><i class="fa-solid fa-calendar-check text-teal-600 text-lg block mb-1"></i><span class="text-xs font-extrabold">Attend</span></button>
    <button type="button" onclick="navTo('tests')" class="card p-3 rounded-2xl text-center"><i class="fa-solid fa-file-pen text-purple-600 text-lg block mb-1"></i><span class="text-xs font-extrabold">Tests</span></button>
    <button type="button" onclick="navTo('reports')" class="card p-3 rounded-2xl text-center"><i class="fa-solid fa-chart-simple text-rose-600 text-lg block mb-1"></i><span class="text-xs font-extrabold">Reports</span></button>
  </div>
  <div class="card rounded-2xl overflow-hidden">
    <div class="px-4 py-3 border-b-2 border-slate-800 bg-rose-100 flex justify-between items-center"><h3 class="font-extrabold text-sm text-rose-950">This Month Pending (${unpaid.length} Students)</h3><button type="button" onclick="navTo('fees')" class="text-xs font-extrabold text-rose-700">Batch Wise →</button></div>
    <div class="divide-y-2 divide-slate-200 max-h-72 overflow-y-auto">${unpaid.length?unpaid.map(s=>`<div class="px-4 py-3 flex justify-between items-center gap-2"><div><p onclick="openStudentModal('${s.admNo}')" class="font-extrabold text-sm cursor-pointer">${s.name} <span class="text-violet-700">(${s.batches.join(', ')||'No Batch'})</span></p><p class="text-xs font-medium text-slate-600">Joined: ${s.joiningDate} • Paid: ${fmt(s.rec)} • <b class="text-rose-600">${fmt(s.pend)}</b></p></div><div class="flex gap-1.5"><button type="button" onclick="openFeeModal('${s.admNo}')" class="bg-emerald-600 text-white border-2 border-slate-900 px-3 py-1.5 rounded-xl text-xs font-extrabold">Pay</button><button type="button" onclick="waFee('${s.admNo}',${s.pend})" class="bg-green-200 text-green-900 border-2 border-slate-900 p-2 rounded-xl text-xs"><i class="fa-brands fa-whatsapp"></i></button></div></div>`).join(''):'<p class="p-6 text-center text-sm font-semibold text-slate-500">No pending fees right now!</p>'}</div>
  </div>`;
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
  const list=fs.stus.filter(s=>feeB==='ALL'||s.batches.includes(feeB)),unpaid=list.filter(s=>s.pend>0),paid=list.filter(s=>s.pend<=0);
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
  <div class="space-y-2.5">${show.length?show.map(s=>`<div class="card p-4 rounded-2xl flex justify-between items-center gap-2"><div><h4 onclick="openStudentModal('${s.admNo}')" class="font-extrabold text-base cursor-pointer">${s.name}</h4><p class="text-xs text-violet-700 font-bold">${fmt(s.monthlyFee)}/mo • Joined ${s.joiningDate}</p><p class="text-xs font-semibold mt-0.5">This Mo Paid: <b class="text-emerald-700">${fmt(s.rec)}</b> • ${s.pend>0?`Pending: <b class="text-rose-600">${fmt(s.pend)}</b>`:(s.isDue?`Status: <b class="text-emerald-700">Paid (${s.lastPay})</b>`:`Status: <b class="text-sky-700">Running Month</b>`)}</p></div><div class="flex gap-1.5 shrink-0"><button type="button" onclick="openFeeModal('${s.admNo}')" class="bg-emerald-600 text-white border-2 border-slate-900 px-3 py-2 rounded-xl text-xs font-extrabold">+ Pay</button>${s.pend>0?`<button type="button" onclick="waFee('${s.admNo}',${s.pend})" class="bg-green-200 text-green-900 border-2 border-slate-900 p-2 rounded-xl text-sm"><i class="fa-brands fa-whatsapp"></i></button>`:''}</div></div>`).join(''):'<div class="card p-8 rounded-2xl text-center text-sm font-semibold text-slate-500">No students here.</div>'}</div>`;
}

// ATTENDANCE
function setAttDate(val){
  if(!val)return;
  if(val>today()){toast('Future date attendance not allowed!',true);attDate=today();syncAtt();render();return;}
  attDate=val;syncAtt();render();
}
function selectAttBatch(bn){attB=bn;attSub='mark';syncAtt();render();}
function syncAtt(){
  attLoc={};attRem={};if(!attDate||attDate>today())attDate=today();
  DB.attendance.filter(a=>a.date===attDate&&a.batchName==='General').forEach(a=>{attLoc[a.admNo]=a.status;attRem[a.admNo]=a.remark||'';});
  DB.attendance.filter(a=>a.date===attDate&&a.batchName===attB).forEach(a=>{attLoc[a.admNo]=a.status;attRem[a.admNo]=a.remark||'';});
  attEdit=!DB.attendance.some(x=>x.date===attDate&&x.batchName===attB);
}
function markAllAtt(st){attEdit=true;DB.students.filter(s=>s.status==='Active'&&s.batches.includes(attB)).forEach(s=>{attLoc[s.admNo]=st;});render();}
function renderAtt(){
  if(!attDate||attDate>today())attDate=today();
  if(!attB){
    $('sec-attendance').innerHTML=`<div class="flex justify-between items-center"><h2 class="font-extrabold text-base">Select Batch for Attendance</h2><input type="date" value="${attDate}" max="${today()}" onchange="setAttDate(this.value)" class="border-2 border-slate-800 bg-white rounded-xl px-2.5 py-1.5 text-sm font-bold"></div>
    ${renderBatchCards('selectAttBatch',(b,cnt)=>{const saved=DB.attendance.filter(a=>a.date===attDate&&a.batchName===b.name);return saved.length?`${cnt} Students • <span class="text-emerald-800 font-extrabold">Saved ✓ (Edit)</span>`:`${cnt} Students • Tap to Mark →`;})}`;
    return;
  }
  const list=DB.students.filter(s=>s.status==='Active'&&s.batches.includes(attB));
  let p=0,a=0,l=0;list.forEach(s=>{const st=attLoc[s.admNo]||'Present';if(st==='Present')p++;else if(st==='Absent')a++;else l++;});
  const show=attSub==='mark'?list:list.filter(s=>(attLoc[s.admNo]||'Present')===attSub);
  const isSaved=DB.attendance.some(x=>x.date===attDate&&x.batchName===attB);
  const savedDates=[...new Set(DB.attendance.filter(x=>x.batchName===attB&&x.date<=today()).map(x=>x.date))].sort().reverse().slice(0,5);

  $('sec-attendance').innerHTML=`
  <div class="flex justify-between items-center"><button type="button" onclick="attB=null;render()" class="text-xs font-extrabold bg-white border-2 border-slate-900 px-3 py-1.5 rounded-xl">← All Batches</button><h2 class="font-extrabold text-base text-teal-800">${attB}</h2><span class="text-xs font-extrabold px-2.5 py-1 rounded-lg border-2 border-slate-900 ${isSaved?'bg-emerald-200 text-emerald-950':'bg-amber-200 text-amber-950'}">${isSaved?'Saved ✓':'New'}</span></div>
  ${savedDates.length?`<div class="flex items-center gap-1.5 overflow-x-auto pb-1"><span class="text-xs font-bold text-slate-600 shrink-0">Saved:</span>${savedDates.map(d=>`<button type="button" onclick="setAttDate('${d}')" class="px-2.5 py-1 rounded-lg text-xs font-bold border-2 border-slate-800 shrink-0 ${attDate===d?'bg-teal-600 text-white':'bg-white text-slate-800'}">${d} ✓</button>`).join('')}</div>`:''}
  <div class="card p-3 rounded-2xl flex flex-wrap justify-between items-center gap-2">
    <input type="date" value="${attDate}" max="${today()}" onchange="setAttDate(this.value)" class="border-2 border-slate-800 rounded-xl px-2.5 py-1.5 text-sm font-bold">
    <div class="flex gap-1.5">
      ${attEdit?`<button type="button" onclick="markAllAtt('Present')" class="bg-emerald-200 text-slate-900 border-2 border-slate-900 px-3 py-2 rounded-xl text-xs font-extrabold">All P</button><button type="button" onclick="saveAttNow()" class="c-teal text-white border-2 border-slate-900 px-4 py-2 rounded-xl text-sm font-extrabold">${isSaved?'Update':'Save'}</button>`:`<button type="button" onclick="attEdit=true;render()" class="bg-violet-600 text-white border-2 border-slate-900 px-4 py-2 rounded-xl text-sm font-extrabold"><i class="fa-solid fa-pen mr-1"></i>Edit Attendance</button>`}
    </div>
  </div>
  <div class="grid grid-cols-4 gap-2">
    <button type="button" onclick="attSub='mark';render()" class="py-2 rounded-xl text-xs font-extrabold border-2 border-slate-900 ${attSub==='mark'?'top-grad text-white':'bg-white'}">All (${list.length})</button>
    <button type="button" onclick="attSub='Present';render()" class="py-2 rounded-xl text-xs font-extrabold border-2 border-slate-900 ${attSub==='Present'?'bg-emerald-600 text-white':'bg-emerald-100 text-emerald-900'}">Pres (${p})</button>
    <button type="button" onclick="attSub='Absent';render()" class="py-2 rounded-xl text-xs font-extrabold border-2 border-slate-900 ${attSub==='Absent'?'bg-rose-600 text-white':'bg-rose-100 text-rose-900'}">Abs (${a})</button>
    <button type="but
