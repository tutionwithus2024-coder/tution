let gasUrl = localStorage.getItem('AK_LH_GAS_URL') || '';
let DB = { students: [], batches: [], fees: [], attendance: [], tests: [], testMarks: [] };
let curSec = 'dashboard', feeB = null, feeSub = 'unpaid', attB = null, attSub = 'Present', attDate = '', attLoc = {}, attRem = {}, attEdit = false, testB = null, testSub = 'tests', dashQ = '', editingSibs = [], dashAttTab = 'Present', editingTestId = null;

const $ = i => document.getElementById(i);
const fmt = n => '₹' + Number(n || 0).toLocaleString('en-IN');
function today() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function curYM() { return today().slice(0, 7); }
function prevYM() { const [y, m] = curYM().split('-').map(Number); return m === 1 ? (y - 1) + '-12' : y + '-' + String(m - 1).padStart(2, '0'); }
function openM(i) { window.scrollTo(0, 0); $(i).classList.remove('hidden'); }
function closeM(i) { $(i).classList.add('hidden'); }
function load(s) { $('loader').classList.toggle('hidden', !s); $('loader').classList.toggle('flex', s); }
function toast(m, err = false) { $('toast-msg').innerText = m; $('toast-icon').className = err ? 'fa-solid fa-circle-exclamation text-rose-400' : 'fa-solid fa-circle-check text-emerald-400'; $('toast').classList.remove('hidden'); setTimeout(() => $('toast').classList.add('hidden'), 3000); }

const bThemes = [
  'bg-sky-200 border-2 border-slate-900 text-slate-900',
  'bg-emerald-200 border-2 border-slate-900 text-slate-900',
  'bg-violet-200 border-2 border-slate-900 text-slate-900',
  'bg-amber-200 border-2 border-slate-900 text-slate-900',
  'bg-rose-200 border-2 border-slate-900 text-slate-900',
  'bg-teal-200 border-2 border-slate-900 text-slate-900'
];

// BULLETPROOF API CALL USING JSONP / GET REQUEST
async function api(action, extra = {}) {
  if (!gasUrl) { openConnectModal(); throw new Error('Connect Google Sheet first'); }
  const url = new URL(gasUrl);
  url.searchParams.set('action', action);
  url.searchParams.set('data', JSON.stringify(extra.payload || {}));

  const res = await fetch(url.toString(), { method: 'GET', mode: 'cors' });
  const j = await res.json();
  if (!j.ok) throw new Error(j.error || 'Server error');
  return j.data;
}

function openConnectModal() { $('inp-url').value = gasUrl; openM('modal-connect'); }
async function saveUrlConnect() {
  const u = $('inp-url').value.trim();
  if (!u.startsWith('https://script.google.com/')) return toast('Invalid /exec URL', true);
  gasUrl = u; localStorage.setItem('AK_LH_GAS_URL', u); closeM('modal-connect'); initLoad();
}

async function initLoad() {
  if (!gasUrl) return openConnectModal();
  load(true);
  try {
    DB = await api('getAllData');
    attDate = today();
    render();
  } catch (e) {
    toast('Error: ' + e.message, true);
  } finally {
    load(false);
  }
}
document.addEventListener('DOMContentLoaded', initLoad);

const mColors = { dashboard: 'text-violet-800 bg-violet-100', fees: 'text-emerald-800 bg-emerald-100', attendance: 'text-teal-800 bg-teal-100', batches: 'text-blue-800 bg-blue-100', tests: 'text-purple-800 bg-purple-100', reports: 'text-rose-800 bg-rose-100' };

function navTo(sec, keepB = false) {
  curSec = sec;
  if (!keepB) { if (sec === 'fees') feeB = null; if (sec === 'attendance') attB = null; if (sec === 'tests') testB = null; }
  ['dashboard', 'fees', 'attendance', 'batches', 'tests', 'reports'].forEach(t => {
    $('sec-' + t).classList.toggle('hidden', t !== sec);
    const dt = $('dtab-' + t), mt = $('mtab-' + t);
    if (dt) dt.className = t === sec ? 'py-3 tab-on' : 'py-3';
    if (mt) mt.className = t === sec ? `flex flex-col items-center py-1 rounded-xl text-[10px] font-extrabold ${mColors[t]}` : 'flex flex-col items-center py-1 rounded-xl text-[10px] font-bold text-slate-500';
  });
  render(); window.scrollTo(0, 0);
}

function getDOB(s) { const m = s && s.notes ? String(s.notes).match(/DOB:(\d{4}-\d{2}-\d{2})/) : null; return m ? m[1] : ''; }
function getSibs(s) { const m = s && s.notes ? String(s.notes).match(/SIB:([A-Za-z0-9,-]+)/) : null; return m ? m[1].split(',').filter(Boolean) : []; }
function buildNotes(dob, sibs) { const p = []; if (dob) p.push('DOB:' + dob); if (sibs && sibs.length) p.push('SIB:' + sibs.join(',')); return p.join(' | '); }

function getBirthdays() {
  const td = today(), [ty, tm, tday] = td.split('-').map(Number), tdMD = td.slice(5, 10), base = new Date(ty, tm - 1, tday);
  const mN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const todayList = [], upList = [];
  DB.students.filter(s => s.status === 'Active').forEach(s => {
    const dob = getDOB(s); if (!dob) return;
    if (dob.slice(5, 10) === tdMD) {
      todayList.push({ ...s, dob, age: ty - Number(dob.slice(0, 4)) });
    } else {
      for (let i = 1; i <= 7; i++) {
        const fd = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i);
        const fMD = String(fd.getMonth() + 1).padStart(2, '0') + '-' + String(fd.getDate()).padStart(2, '0');
        if (dob.slice(5, 10) === fMD) { upList.push({ ...s, dob, label: `${fd.getDate()} ${mN[fd.getMonth()]}` }); break; }
      }
    }
  });
  return { todayList, upList };
}

function feeStats() {
  const cm = curYM(), pm = prevYM();
  let tExp = 0, tRec = 0, tPend = 0, pCnt = 0, uCnt = 0, newCnt = 0, pauseCnt = 0;
  const stus = DB.students.map(s => {
    const jYM = s.joiningDate ? s.joiningDate.slice(0, 7) : cm;
    const isNew = (jYM === cm);
    const isPaused = (s.status === 'Pause' || s.status === 'Left');
    const isDue = (!isNew && !isPaused);
    const exp = isDue ? s.monthlyFee : 0;
    const pays = DB.fees.filter(f => f.admNo === s.admNo && ((f.paymentDate && f.paymentDate.startsWith(cm)) || f.feeMonth === cm));
    const rec = pays.reduce((a, b) => a + b.amount, 0);
    const pend = Math.max(0, exp - rec);

    if (isNew) newCnt++;
    else if (isPaused) pauseCnt++;
    else {
      tExp += exp; tRec += rec; tPend += pend;
      if (pend > 0) uCnt++; else pCnt++;
    }
    return { ...s, exp, rec, pend, isDue, isNew, isPaused, lastPay: pays[0] ? pays[0].paymentDate : '-' };
  });
  return { cm, stus, tExp, tRec, tPend, pCnt, uCnt, newCnt, pauseCnt };
}

function render() {
  if (curSec === 'dashboard') renderDash();
  else if (curSec === 'fees') renderFees();
  else if (curSec === 'attendance') renderAtt();
  else if (curSec === 'batches') renderBatches();
  else if (curSec === 'tests') renderTests();
  else if (curSec === 'reports') renderReports();
}

function renderBatchCards(onClickFn, extraInfoFn) {
  if (!DB.batches.length) return '<div class="card p-8 rounded-2xl text-center text-sm font-semibold text-slate-500">No batches created yet. Go to Batches tab first!</div>';
  return `<div class="grid grid-cols-2 sm:grid-cols-3 gap-3">${DB.batches.map((b, i) => {
    const cnt = DB.students.filter(s => s.status === 'Active' && s.batches.includes(b.name)).length;
    const enc = encodeURIComponent(b.name), th = bThemes[i % bThemes.length];
    return `<button type="button" onclick="${onClickFn}(decodeURIComponent('${enc}'))" class="p-4 rounded-2xl text-left shadow-sm active:scale-95 transition ${th}">
      <span class="text-xs font-extrabold uppercase opacity-75">${b.batchClass || 'Batch'}</span>
      <h3 class="font-extrabold text-base sm:text-lg mt-0.5 truncate">${b.name}</h3>
      <p class="text-xs font-bold mt-2">${extraInfoFn ? extraInfoFn(b, cnt) : cnt + ' Students →'}</p>
    </button>`;
  }).join('')}</div>`;
}

function onDashSearch(val) {
  dashQ = val.trim().toLowerCase();
  const box = $('dash-search-res'); if (!box) return;
  if (!dashQ) { box.innerHTML = ''; return; }
  const hits = DB.students.filter(s => s.name.toLowerCase().includes(dashQ) || s.admNo.toLowerCase().includes(dashQ) || (s.parentPhone || '').includes(dashQ) || (s.studentPhone || '').includes(dashQ));
  box.innerHTML = hits.length ? hits.map(s => `
    <div class="card p-3 rounded-2xl flex justify-between items-center gap-2 bg-white">
      <div onclick="openStudentHistory('${s.admNo}')" class="min-w-0 cursor-pointer">
        <p class="font-extrabold text-sm truncate">${s.name} <span class="text-xs font-bold ${s.status === 'Active' ? 'text-emerald-700' : 'text-amber-700'}">(${s.status})</span></p>
        <p class="text-xs text-slate-600 truncate">${s.studentClass} • ${s.batches.join(', ') || 'No Batch'} • ${s.parentPhone || ''}</p>
      </div>
      <div class="flex gap-1.5 shrink-0">
        <button type="button" onclick="openStudentHistory('${s.admNo}')" class="bg-sky-200 text-slate-900 border-2 border-slate-900 px-2.5 py-1.5 rounded-xl text-xs font-extrabold">History</button>
        <button type="button" onclick="openStudentModal('${s.admNo}')" class="bg-violet-200 text-slate-900 border-2 border-slate-900 px-2.5 py-1.5 rounded-xl text-xs font-extrabold">Edit</button>
      </div>
    </div>`).join('') : '<p class="card p-3 rounded-xl text-center text-xs font-bold text-slate-500">No student found.</p>';
}

function renderDash() {
  const act = DB.students.filter(s => s.status === 'Active').length;
  const td = today(), bdays = getBirthdays();
  let bdayHtml = '';
  if (bdays.todayList.length || bdays.upList.length) {
    bdayHtml = `<div class="bg-amber-200 border-2 border-slate-900 rounded-2xl p-3.5 space-y-2 shadow-sm">
      ${bdays.todayList.length ? `<div class="font-extrabold text-sm text-slate-900">🎂 Happy Birthday Today!</div>
      <div class="space-y-1.5">${bdays.todayList.map(s => `<div class="bg-white border-2 border-slate-900 rounded-xl p-2.5 flex justify-between items-center gap-2"><div><b class="text-sm">${s.name}</b> <span class="text-xs font-bold text-violet-700">(${s.studentClass}${s.age > 0 ? ` • ${s.age} yrs` : ''})</span></div><button type="button" onclick="waBday('${s.admNo}')" class="bg-green-500 text-white border-2 border-slate-900 px-3 py-1.5 rounded-xl text-xs font-extrabold shrink-0"><i class="fa-brands fa-whatsapp mr-1"></i>Wish</button></div>`).join('')}</div>` : ''}
      ${bdays.upList.length ? `<p class="text-xs font-bold text-slate-800">🎈 Upcoming Birthdays: ${bdays.upList.map(s => `${s.name} (${s.label})`).join(', ')}</p>` : ''}
    </div>`;
  }

  const tAttMap = {};
  DB.attendance.filter(a => a.date === td).forEach(a => { tAttMap[a.admNo] = a; });
  const tAttRows = Object.values(tAttMap);
  const tPres = tAttRows.filter(a => a.status === 'Present');
  const tAbs = tAttRows.filter(a => a.status === 'Absent');
  const tLeave = tAttRows.filter(a => a.status === 'Leave');
  const tShow = dashAttTab === 'Present' ? tPres : (dashAttTab === 'Absent' ? tAbs : tLeave);

  $('sec-dashboard').innerHTML = `
  <div class="space-y-2">
    <div class="relative">
      <i class="fa-solid fa-magnifying-glass absolute left-3.5 top-3.5 text-slate-500"></i>
      <input type="text" id="dash-search" value="${dashQ}" oninput="onDashSearch(this.value)" placeholder="Search student name or phone..." class="inp pl-10">
    </div>
    <div id="dash-search-res" class="space-y-2"></div>
  </div>
  ${bdayHtml}
  <div class="grid grid-cols-2 gap-3">
    <div onclick="navTo('batches')" class="c-blue text-white p-4 rounded-2xl shadow cursor-pointer">
      <div class="flex justify-between"><span class="text-xs font-bold uppercase text-blue-100">Total Students</span><i class="fa-solid fa-users bg-white/20 p-1.5 rounded-lg text-sm"></i></div>
      <h3 class="text-3xl font-extrabold mt-1">${act}</h3><p class="text-xs font-semibold text-blue-100">${DB.batches.length} Batches →</p>
    </div>
    <div onclick="navTo('attendance')" class="c-teal border-2 border-slate-900 text-white p-4 rounded-2xl shadow cursor-pointer">
      <div class="flex justify-between"><span class="text-xs font-bold uppercase text-teal-100">Today Present</span><i class="fa-solid fa-calendar-check bg-white/20 p-1.5 rounded-lg text-sm"></i></div>
      <h3 class="text-3xl font-extrabold mt-1">${tPres.length}</h3><p class="text-xs font-semibold text-teal-100">${tAbs.length} Abs • ${tLeave.length} Leave →</p>
    </div>
  </div>
  <div class="grid grid-cols-4 gap-2.5">
    <button type="button" onclick="navTo('fees')" class="card p-3 rounded-2xl text-center"><i class="fa-solid fa-indian-rupee-sign text-emerald-600 text-lg block mb-1"></i><span class="text-xs font-extrabold">Fees</span></button>
    <button type="button" onclick="navTo('attendance')" class="card p-3 rounded-2xl text-center"><i class="fa-solid fa-calendar-check text-teal-600 text-lg block mb-1"></i><span class="text-xs font-extrabold">Attend</span></button>
    <button type="button" onclick="navTo('tests')" class="card p-3 rounded-2xl text-center"><i class="fa-solid fa-file-pen text-purple-600 text-lg block mb-1"></i><span class="text-xs font-extrabold">Tests</span></button>
    <button type="button" onclick="navTo('reports')" class="card p-3 rounded-2xl text-center"><i class="fa-solid fa-chart-simple text-rose-600 text-lg block mb-1"></i><span class="text-xs font-extrabold">Reports</span></button>
  </div>

  <div class="card rounded-2xl overflow-hidden">
    <div class="px-4 py-3 border-b-2 border-slate-800 bg-teal-100 flex justify-between items-center">
      <h3 class="font-extrabold text-sm text-teal-950">Today's Attendance (${td})</h3>
      <button type="button" onclick="navTo('attendance')" class="text-xs font-extrabold text-teal-800">Mark / Edit →</button>
    </div>
    <div class="grid grid-cols-3 gap-1.5 p-2.5 bg-slate-50 border-b-2 border-slate-200">
      <button type="button" onclick="dashAttTab='Present';renderDash()" class="py-2 rounded-xl text-xs font-extrabold border-2 border-slate-900 ${dashAttTab === 'Present' ? 'bg-emerald-600 text-white' : 'bg-white text-emerald-800'}">Present (${tPres.length})</button>
      <button type="button" onclick="dashAttTab='Absent';renderDash()" class="py-2 rounded-xl text-xs font-extrabold border-2 border-slate-900 ${dashAttTab === 'Absent' ? 'bg-rose-600 text-white' : 'bg-white text-rose-700'}">Absent (${tAbs.length})</button>
      <button type="button" onclick="dashAttTab='Leave';renderDash()" class="py-2 rounded-xl text-xs font-extrabold border-2 border-slate-900 ${dashAttTab === 'Leave' ? 'bg-amber-500 text-white' : 'bg-white text-amber-800'}">Leave (${tLeave.length})</button>
    </div>
    <div class="divide-y-2 divide-slate-200 max-h-72 overflow-y-auto">${tShow.length ? tShow.map(x => `<div class="px-4 py-2.5 flex justify-between items-center gap-2"><div><p class="font-extrabold text-sm">${x.studentName}</p><p class="text-xs text-slate-600">${x.batchName || 'General'}</p></div><span class="text-xs font-extrabold px-2 py-0.5 rounded ${x.status === 'Present' ? 'bg-emerald-100 text-emerald-800' : (x.status === 'Absent' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800')}">${x.status}</span></div>`).join('') : `<p class="p-6 text-center text-sm font-semibold text-slate-500">No students marked ${dashAttTab} today.</p>`}</div>
  </div>`;
  if (dashQ) onDashSearch(dashQ);
}

function selectFeeBatch(bn) { feeB = bn; feeSub = 'unpaid'; render(); }
function renderFees() {
  const fs = feeStats();
  if (!feeB) {
    $('sec-fees').innerHTML = `
    <div class="grid grid-cols-3 gap-2 text-center">
      <div onclick="feeB='ALL';feeSub='all';render()" class="top-grad border-2 border-slate-900 text-white p-3 rounded-2xl cursor-pointer">
        <p class="text-[10px] font-bold uppercase text-violet-100">Total Fees</p>
        <b class="text-base sm:text-lg">${fmt(fs.tExp)}</b>
        <p class="text-[10px] text-violet-200 mt-0.5">${fs.pCnt + fs.uCnt} Students</p>
      </div>
      <div onclick="feeB='ALL';feeSub='paid';render()" class="c-green text-white p-3 rounded-2xl cursor-pointer">
        <p class="text-[10px] font-bold uppercase text-emerald-100">Collected</p>
        <b class="text-base sm:text-lg">${fmt(fs.tRec)}</b>
        <p class="text-[10px] text-emerald-100 mt-0.5">${fs.pCnt} Students Paid</p>
      </div>
      <div onclick="feeB='ALL';feeSub='unpaid';render()" class="c-rose text-white p-3 rounded-2xl cursor-pointer">
        <p class="text-[10px] font-bold uppercase text-rose-100">Pending</p>
        <b class="text-base sm:text-lg">${fmt(fs.tPend)}</b>
        <p class="text-[10px] text-rose-100 mt-0.5">${fs.uCnt} Students Due</p>
      </div>
    </div>
    <div class="grid grid-cols-2 gap-2 mt-2">
      <button type="button" onclick="feeB='ALL';feeSub='new';render()" class="p-2.5 rounded-xl border-2 border-slate-900 bg-sky-100 text-slate-900 text-xs font-extrabold flex justify-between items-center">
        <span>🆕 New Joined This Month</span><span class="bg-sky-600 text-white px-2 py-0.5 rounded-lg">${fs.newCnt}</span>
      </button>
      <button type="button" onclick="feeB='ALL';feeSub='pause';render()" class="p-2.5 rounded-xl border-2 border-slate-900 bg-amber-100 text-slate-900 text-xs font-extrabold flex justify-between items-center">
        <span>🏖️ On Leave / Gaon</span><span class="bg-amber-600 text-white px-2 py-0.5 rounded-lg">${fs.pauseCnt}</span>
      </button>
    </div>
    <div class="flex justify-between items-center pt-2"><h2 class="font-extrabold text-base">Select Batch</h2><button type="button" onclick="feeB='ALL';feeSub='all';render()" class="text-xs font-extrabold bg-violet-200 text-slate-900 border-2 border-slate-900 px-3 py-1.5 rounded-xl">View All</button></div>
    ${renderBatchCards('selectFeeBatch', (b, cnt) => {
      const bs = fs.stus.filter(s => s.batches.includes(b.name));
      const bUnpaid = bs.filter(s => s.isDue && s.pend > 0).length;
      const bPaid = bs.filter(s => s.isDue && s.pend <= 0).length;
      return `${cnt} Stus • <span class="text-emerald-800">Paid: ${bPaid}</span> • <span class="text-rose-800">Due: ${bUnpaid}</span>`;
    })}`;
    return;
  }

  const list = fs.stus.filter(s => feeB === 'ALL' || s.batches.includes(feeB));
  const unpaid = list.filter(s => s.isDue && s.pend > 0);
  const paid = list.filter(s => s.isDue && s.pend <= 0);
  const newStus = list.filter(s => s.isNew);
  const pausedStus = list.filter(s => s.isPaused);

  let show = [];
  if (feeSub === 'unpaid') show = unpaid;
  else if (feeSub === 'paid') show = paid;
  else if (feeSub === 'new') show = newStus;
  else if (feeSub === 'pause') show = pausedStus;
  else show = list;

  $('sec-fees').innerHTML = `
  <div class="flex justify-between items-center"><button type="button" onclick="feeB=null;render()" class="text-xs font-extrabold bg-white border-2 border-slate-900 px-3 py-1.5 rounded-xl">← All Batches</button><h2 class="font-extrabold text-base text-violet-800">${feeB === 'ALL' ? 'All Batches' : feeB}</h2><span></span></div>
  <div class="grid grid-cols-2 gap-2.5 mt-2">
    <button type="button" onclick="feeSub='paid';render()" class="p-3.5 rounded-2xl text-left border-2 border-slate-900 ${feeSub === 'paid' ? 'bg-emerald-600 text-white' : 'bg-emerald-100 text-emerald-950'}">
      <span class="text-xs font-bold block opacity-80">FEES RECEIVED</span>
      <b class="text-lg block mt-0.5">${fmt(paid.reduce((a, b) => a + b.rec, 0))}</b>
      <p class="text-xs font-bold mt-1">${paid.length} Students Paid →</p>
    </button>
    <button type="button" onclick="feeSub='unpaid';render()" class="p-3.5 rounded-2xl text-left border-2 border-slate-900 ${feeSub === 'unpaid' ? 'bg-rose-600 text-white' : 'bg-rose-100 text-rose-950'}">
      <span class="text-xs font-bold block opacity-80">FEES PENDING</span>
      <b class="text-lg block mt-0.5">${fmt(unpaid.reduce((a, b) => a + b.pend, 0))}</b>
      <p class="text-xs font-bold mt-1">${unpaid.length} Students Due →</p>
    </button>
  </div>
  <div class="space-y-2.5 mt-3">${show.length ? show.map(s => `
    <div class="card p-4 rounded-2xl flex justify-between items-center gap-2">
      <div>
        <h4 class="font-extrabold text-base">${s.name}</h4>
        <p class="text-xs text-violet-700 font-bold">${fmt(s.monthlyFee)}/mo • Joined ${s.joiningDate}</p>
        <p class="text-xs font-semibold mt-0.5">Paid: <b class="text-emerald-700">${fmt(s.rec)}</b> • Pending: <b class="text-rose-600">${fmt(s.pend)}</b></p>
      </div>
      <div class="flex gap-1.5 shrink-0">
        <button type="button" onclick="openFeeModal('${s.admNo}')" class="bg-emerald-600 text-white border-2 border-slate-900 px-3 py-2 rounded-xl text-xs font-extrabold">+ Pay</button>
        ${s.pend > 0 ? `<button type="button" onclick="waFee('${s.admNo}',${s.pend})" class="bg-green-200 text-green-900 border-2 border-slate-900 p-2 rounded-xl text-sm"><i class="fa-brands fa-whatsapp"></i></button>` : ''}
      </div>
    </div>`).join('') : '<div class="card p-8 rounded-2xl text-center text-sm font-semibold text-slate-500">No students.</div>'}</div>`;
}

function selectAttBatch(bn) { attB = bn; syncAtt(); attSub = 'Present'; render(); }
function syncAtt() {
  attLoc = {};
  DB.attendance.filter(a => a.date === attDate && (a.batchName === attB || a.batchName === 'General')).forEach(a => { attLoc[a.admNo] = a.status; });
}
function markAllAtt(st) { attEdit = true; DB.students.filter(s => s.status === 'Active' && s.batches.includes(attB)).forEach(s => { attLoc[s.admNo] = st; }); render(); }

function renderAtt() {
  if (!attDate) attDate = today();
  if (!attB) {
    $('sec-attendance').innerHTML = `<div class="flex justify-between items-center"><h2 class="font-extrabold text-base">Select Batch</h2><input type="date" value="${attDate}" onchange="attDate=this.value;render()" class="border-2 border-slate-800 bg-white rounded-xl px-2.5 py-1.5 text-sm font-bold"></div>
    ${renderBatchCards('selectAttBatch', (b, cnt) => `${cnt} Students • Tap to Open →`)}`;
    return;
  }

  const list = DB.students.filter(s => s.status === 'Active' && s.batches.includes(attB));
  let p = 0, a = 0, l = 0;
  list.forEach(s => { const st = attLoc[s.admNo] || 'Present'; if (st === 'Present') p++; else if (st === 'Absent') a++; else l++; });
  const show = attSub === 'mark' ? list : list.filter(s => (attLoc[s.admNo] || 'Present') === attSub);

  $('sec-attendance').innerHTML = `
  <div class="flex justify-between items-center"><button type="button" onclick="attB=null;render()" class="text-xs font-extrabold bg-white border-2 border-slate-900 px-3 py-1.5 rounded-xl">← All Batches</button><h2 class="font-extrabold text-base text-teal-800">${attB}</h2><span></span></div>
  <div class="card p-3 rounded-2xl flex justify-between items-center gap-2 mt-2">
    <input type="date" value="${attDate}" onchange="attDate=this.value;syncAtt();render()" class="border-2 border-slate-800 rounded-xl px-2.5 py-1.5 text-sm font-bold">
    <div class="flex gap-1.5">
      ${attEdit ? `<button type="button" onclick="markAllAtt('Present')" class="bg-emerald-200 text-slate-900 border-2 border-slate-900 px-3 py-2 rounded-xl text-xs font-extrabold">All P</button><button type="button" onclick="saveAttNow()" class="c-teal text-white border-2 border-slate-900 px-4 py-2 rounded-xl text-sm font-extrabold">Save</button>` : `<button type="button" onclick="attEdit=true;render()" class="bg-violet-600 text-white border-2 border-slate-900 px-4 py-2 rounded-xl text-sm font-extrabold">Edit Attendance</button>`}
    </div>
  </div>
  <div class="grid grid-cols-3 gap-2 mt-2">
    <button type="button" onclick="attSub='Present';render()" class="py-2.5 rounded-xl text-xs sm:text-sm font-extrabold border-2 border-slate-900 ${attSub === 'Present' ? 'bg-emerald-600 text-white' : 'bg-emerald-100 text-emerald-950'}">Present (${p})</button>
    <button type="button" onclick="attSub='Absent';render()" class="py-2.5 rounded-xl text-xs sm:text-sm font-extrabold border-2 border-slate-900 ${attSub === 'Absent' ? 'bg-rose-600 text-white' : 'bg-rose-100 text-rose-950'}">Absent (${a})</button>
    <button type="button" onclick="attSub='Leave';render()" class="py-2.5 rounded-xl text-xs sm:text-sm font-extrabold border-2 border-slate-900 ${attSub === 'Leave' ? 'bg-amber-500 text-white' : 'bg-amber-100 text-amber-950'}">Leave (${l})</button>
  </div>
  <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5 mt-2">${show.length ? show.map(s => {
    const st = attLoc[s.admNo] || 'Present';
    return `<div class="card p-3.5 rounded-2xl flex justify-between items-center gap-2"><div><h4 class="font-extrabold text-base">${s.name}</h4><p class="text-xs font-semibold text-slate-500">${s.studentClass}</p></div><div class="flex gap-1"><button type="button" onclick="attLoc['${s.admNo}']='Present';render()" class="px-3 py-1.5 rounded-lg text-xs font-extrabold ${st === 'Present' ? 'bg-emerald-600 text-white' : 'bg-slate-200'}">P</button><button type="button" onclick="attLoc['${s.admNo}']='Absent';render()" class="px-3 py-1.5 rounded-lg text-xs font-extrabold ${st === 'Absent' ? 'bg-rose-600 text-white' : 'bg-slate-200'}">A</button><button type="button" onclick="attLoc['${s.admNo}']='Leave';render()" class="px-3 py-1.5 rounded-lg text-xs font-extrabold ${st === 'Leave' ? 'bg-amber-500 text-white' : 'bg-slate-200'}">L</button></div></div>`;
  }).join('') : `<div class="col-span-full card p-8 rounded-2xl text-center text-sm font-semibold text-slate-500">No students.</div>`}</div>`;
}

async function saveAttNow() {
  const list = DB.students.filter(s => s.status === 'Active' && s.batches.includes(attB));
  load(true);
  try {
    DB = await api('saveAttendance', { payload: { date: attDate, records: list.map(s => ({ admNo: s.admNo, studentName: s.name, status: attLoc[s.admNo] || 'Present', batchName: attB })) } });
    attEdit = false;
    render();
    toast('Attendance saved!');
  } catch (e) { toast(e.message, true); } finally { load(false); }
}

function renderBatches() {
  $('sec-batches').innerHTML = `<div class="flex justify-between items-center"><h2 class="font-extrabold text-base">Batches</h2><button type="button" onclick="openBatchModal(null)" class="c-teal text-white border-2 border-slate-900 px-3.5 py-2 rounded-xl text-sm font-extrabold">+ Create Batch</button></div>
  <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-2">${DB.batches.length ? DB.batches.map(b => `
    <div class="card p-4 rounded-2xl space-y-3">
      <div class="flex justify-between items-start"><div><h3 class="font-extrabold text-lg">${b.name}</h3><p class="text-xs font-bold">${b.timing || ''}</p></div><div class="flex gap-1.5"><button type="button" onclick="openBatchModal('${b.id}')" class="p-2 bg-white border-2 border-slate-900 rounded-xl text-xs"><i class="fa-solid fa-pen"></i></button><button type="button" onclick="delBatch('${b.id}')" class="p-2 bg-white border-2 border-slate-900 text-rose-600 rounded-xl text-xs"><i class="fa-solid fa-trash"></i></button></div></div>
    </div>`).join('') : '<div class="col-span-full card p-8 rounded-2xl text-center text-sm">No batches.</div>'}</div>`;
}

function selectTestBatch(bn) { testB = bn; render(); }
function renderTests() {
  if (!testB) {
    $('sec-tests').innerHTML = `<div class="flex justify-between items-center"><h2 class="font-extrabold text-base">Select Batch for Tests</h2><button type="button" onclick="openTestModal()" class="c-purple text-white border-2 border-slate-900 px-3.5 py-2 rounded-xl text-sm font-extrabold">+ Add Test</button></div>
    ${renderBatchCards('selectTestBatch', (b, cnt) => `${cnt} Students →`)}`;
    return;
  }
  const tList = DB.tests.filter(t => t.batch === testB || t.batch === 'ALL');
  $('sec-tests').innerHTML = `
  <div class="flex justify-between items-center"><button type="button" onclick="testB=null;render()" class="text-xs font-extrabold bg-white border-2 border-slate-900 px-3 py-1.5 rounded-xl">← All Batches</button><h2 class="font-extrabold text-base text-purple-800">${testB}</h2><button type="button" onclick="openTestModal('${encodeURIComponent(testB)}')" class="c-purple text-white border-2 border-slate-900 px-3 py-1.5 rounded-xl text-xs font-extrabold">+ Test</button></div>
  <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-2">${tList.length ? tList.map(t => `<div onclick="openTestDet('${t.testId}')" class="card p-4 rounded-2xl cursor-pointer space-y-2"><div class="flex justify-between text-xs font-bold"><span>${t.subject}</span><span>${t.testDate}</span></div><h3 class="font-extrabold text-base">${t.testName}</h3></div>`).join('') : '<div class="col-span-full card p-8 rounded-2xl text-center text-sm">No tests.</div>'}</div>`;
}

function openTestDet(tid) {
  const t = DB.tests.find(x => x.testId === tid); if (!t) return;
  const ms = DB.testMarks.filter(m => m.testId === tid);
  $('td-title').innerText = t.testName; $('td-meta').innerText = `${t.testDate} • Max: ${t.maxMarks}`;
  $('td-del').classList.remove('hidden');
  $('td-body').innerHTML = `
    <div class="flex justify-end pb-2 border-b"><button type="button" onclick="openEditTestModal('${tid}')" class="bg-violet-600 text-white font-extrabold px-3 py-1.5 rounded-xl text-xs">Edit Test & Marks</button></div>
    ${ms.map(m => `<div class="p-3 border-2 border-slate-800 rounded-xl flex justify-between text-sm"><div><b>${m.studentName}</b></div><div><b>${m.obtained}/${t.maxMarks}</b></div></div>`).join('')}`;
  $('td-del').onclick = async () => { if (!confirm('Delete test?')) return; closeM('modal-test-det'); load(true); try { DB = await api('deleteTest', { payload: { testId: tid } }); render(); toast('Deleted'); } catch (e) { toast(e.message, true); } finally { load(false); } };
  openM('modal-test-det');
}

function showNewAdmissionsModal(monthStr) {
  const hits = DB.students.filter(s => s.joiningDate && s.joiningDate.startsWith(monthStr));
  $('td-title').innerText = `New Admissions (${monthStr})`;
  $('td-meta').innerText = `Total: ${hits.length} Students`;
  $('td-del').classList.add('hidden');
  $('td-body').innerHTML = hits.length ? hits.map(s => `<div class="card p-3 rounded-xl flex justify-between items-center gap-2"><div><p class="font-extrabold text-sm">${s.name}</p><p class="text-xs text-slate-500">Joined: ${s.joiningDate} • Fee: ${fmt(s.monthlyFee)}/mo</p></div></div>`).join('') : '<p class="p-6 text-center text-sm">No admissions.</p>';
  openM('modal-test-det');
}

function renderReports() {
  const d = new Date(), cy = d.getFullYear(), ly = cy - 1, cm = curYM();
  const admCM = DB.students.filter(s => s.joiningDate && s.joiningDate.startsWith(cm)).length;
  $('sec-reports').innerHTML = `
  <div class="card p-4 rounded-2xl space-y-3">
    <h3 class="font-extrabold text-base text-indigo-900">Admissions Report</h3>
    <div onclick="showNewAdmissionsModal('${cm}')" class="bg-indigo-200 border-2 border-slate-900 p-4 rounded-xl cursor-pointer">
      <p class="font-extrabold text-slate-900">THIS MONTH ADMISSIONS (Tap to View) 🔍</p>
      <b class="text-3xl">${admCM} Students</b>
    </div>
  </div>`;
}

// CRUD & MODALS
function openStudentModal(adm, preBatch = '') {
  const s = adm ? DB.students.find(x => x.admNo === adm) : null;
  $('stu-m-title').innerText = s ? `Edit Student` : 'Add Student';
  $('f-stu-admno').value = s ? s.admNo : '';
  $('f-stu-name').value = s ? s.name : '';
  $('f-stu-class').value = s ? s.studentClass : '';
  $('f-stu-fee').value = s ? s.monthlyFee : '';
  $('f-stu-father').value = s ? s.fatherName : '';
  $('f-stu-pphone').value = s ? s.parentPhone : '';
  $('f-stu-mother').value = s ? (s.motherName || '') : '';
  $('f-stu-mphone').value = s ? (s.studentPhone || '') : '';
  $('f-stu-jdate').value = s ? s.joiningDate : today();
  $('f-stu-dob').value = s ? getDOB(s) : '';
  $('f-stu-status').value = s ? s.status : 'Active';
  $('f-stu-addr').value = s ? s.address : '';
  const del = $('f-stu-del'); del.classList.toggle('hidden', !s); if (s) del.onclick = () => delStudent(s.admNo);
  const cbs = s ? s.batches : (preBatch ? [preBatch] : []);
  $('f-stu-batches').innerHTML = DB.batches.map(b => `<label class="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border-2 border-slate-800 rounded-lg"><input type="checkbox" class="fstb w-4 h-4" value="${b.name}" ${cbs.includes(b.name) ? 'checked' : ''}><span>${b.name}</span></label>`).join('');
  openM('modal-student');
}

async function saveStudentForm(e) {
  e.preventDefault();
  const adm = $('f-stu-admno').value;
  const batches = [...document.querySelectorAll('.fstb:checked')].map(c => c.value);
  closeM('modal-student'); load(true);
  try {
    DB = await api(adm ? 'editStudent' : 'addStudent', { payload: { admNo: adm, id: adm, name: $('f-stu-name').value, studentClass: $('f-stu-class').value, monthlyFee: $('f-stu-fee').value, fatherName: $('f-stu-father').value, parentPhone: $('f-stu-pphone').value, motherName: $('f-stu-mother').value, studentPhone: $('f-stu-mphone').value, batch: batches[0] || 'General', batches, joiningDate: $('f-stu-jdate').value, status: $('f-stu-status').value, address: $('f-stu-addr').value, notes: buildNotes($('f-stu-dob').value, []) } });
    render(); toast('Student saved!');
  } catch (err) { toast(err.message, true); } finally { load(false); }
}

async function delStudent(adm) {
  if (!confirm('Delete student?')) return;
  closeM('modal-student'); load(true);
  try { DB = await api('deleteStudent', { payload: { studentId: adm } }); render(); toast('Deleted'); } catch (e) { toast(e.message, true); } finally { load(false); }
}

function openBatchModal(id) {
  const b = id ? DB.batches.find(x => x.id === id) : null;
  $('bat-m-title').innerText = b ? 'Edit Batch' : 'Create Batch'; $('f-bat-id').value = b ? b.id : '';
  $('f-bat-name').value = b ? b.name : ''; $('f-bat-class').value = b ? b.batchClass : ''; $('f-bat-time').value = b ? b.timing : ''; openM('modal-batch');
}
async function saveBatchForm(e) {
  e.preventDefault();
  const id = $('f-bat-id').value; closeM('modal-batch'); load(true);
  try { DB = await api(id ? 'editBatch' : 'addBatch', { payload: { id, name: $('f-bat-name').value, batchClass: $('f-bat-class').value, timing: $('f-bat-time').value } }); render(); toast('Batch saved!'); } catch (err) { toast(err.message, true); } finally { load(false); }
}
async function delBatch(id) {
  if (!confirm('Delete batch?')) return;
  load(true); try { DB = await api('deleteBatch', { payload: { batchId: id } }); render(); toast('Deleted'); } catch (e) { toast(e.message, true); } finally { load(false); }
}

function openFeeModal(adm = '') {
  if (!DB.students.length) return toast('Add student first', true);
  $('f-fee-admno').innerHTML = DB.students.map(s => `<option value="${s.admNo}">${s.name}</option>`).join('');
  if (adm) $('f-fee-admno').value = adm;
  $('f-fee-month').value = curYM(); $('f-fee-date').value = today(); updateFeeHint(); openM('modal-fee');
}
function updateFeeHint() {
  const s = feeStats().stus.find(x => x.admNo === $('f-fee-admno').value);
  if (s) { $('f-fee-hint').innerText = `Pending: ${fmt(s.pend)} | Monthly: ${fmt(s.monthlyFee)}`; $('f-fee-amount').value = s.pend > 0 ? s.pend : s.monthlyFee; }
}
async function saveFeeForm(e) {
  e.preventDefault();
  const adm = $('f-fee-admno').value, s = DB.students.find(x => x.admNo === adm);
  closeM('modal-fee'); load(true);
  try { DB = await api('recordFee', { payload: { studentId: adm, studentName: s ? s.name : '', feeMonth: $('f-fee-month').value, paymentDate: $('f-fee-date').value, amount: $('f-fee-amount').value, mode: $('f-fee-mode').value } }); render(); toast('Fee saved!'); } catch (err) { toast(err.message, true); } finally { load(false); }
}

function openTestModal(encPre = '') {
  editingTestId = null; $('f-test-name').value = ''; $('f-test-sub').value = ''; $('f-test-max').value = 100; $('f-test-pass').value = 35;
  $('f-test-batch').innerHTML = '<option value="ALL">All Batches</option>' + DB.batches.map(b => `<option value="${b.name}">${b.name}</option>`).join('');
  if (encPre) $('f-test-batch').value = decodeURIComponent(encPre);
  $('f-test-date').value = today(); renderTestMarksInp(); openM('modal-test');
}
function openEditTestModal(testId) {
  const t = DB.tests.find(x => x.testId === testId); if (!t) return;
  editingTestId = testId; closeM('modal-test-det');
  $('f-test-name').value = t.testName; $('f-test-sub').value = t.subject; $('f-test-max').value = t.maxMarks;
  $('f-test-batch').innerHTML = '<option value="ALL">All Batches</option>' + DB.batches.map(b => `<option value="${b.name}">${b.name}</option>`).join('');
  $('f-test-batch').value = t.batch; $('f-test-date').value = t.testDate;
  const em = {}; DB.testMarks.filter(m => m.testId === testId).forEach(m => { em[m.admNo] = m.obtained; });
  const list = DB.students.filter(s => s.status === 'Active' && (t.batch === 'ALL' || s.batches.includes(t.batch)));
  $('f-test-marks').innerHTML = list.map(s => `<div class="flex justify-between items-center p-2.5"><span class="font-bold text-sm">${s.name}</span><input type="number" data-adm="${s.admNo}" data-name="${s.name}" value="${em[s.admNo] !== undefined ? em[s.admNo] : ''}" class="ftm w-24 border-2 border-slate-700 rounded-lg px-2 py-1 text-center font-bold"></div>`).join('');
  openM('modal-test');
}
function renderTestMarksInp() {
  if (editingTestId) return;
  const b = $('f-test-batch').value, list = DB.students.filter(s => s.status === 'Active' && (b === 'ALL' || s.batches.includes(b)));
  $('f-test-marks').innerHTML = list.map(s => `<div class="flex justify-between items-center p-2.5"><span class="font-bold text-sm">${s.name}</span><input type="number" data-adm="${s.admNo}" data-name="${s.name}" min="0" placeholder="Marks" class="ftm w-24 border-2 border-slate-700 rounded-lg px-2 py-1 text-center font-bold"></div>`).join('');
}
async function saveTestForm(e) {
  e.preventDefault();
  const ml = []; document.querySelectorAll('.ftm').forEach(i => { if (i.value !== '') ml.push({ admNo: i.dataset.adm, studentName: i.dataset.name, obtained: Number(i.value) }); });
  closeM('modal-test'); load(true);
  try {
    DB = await api(editingTestId ? 'editTestWithMarks' : 'saveTestWithMarks', { payload: { testId: editingTestId, testName: $('f-test-name').value, subject: $('f-test-sub').value, batch: $('f-test-batch').value, testDate: $('f-test-date').value, maxMarks: $('f-test-max').value, marksList: ml } });
    editingTestId = null; render(); toast('Test saved!');
  } catch (err) { toast(err.message, true); } finally { load(false); }
}

// STRICT REGULAR WHATSAPP ONLY
function openRegularWhatsApp(phone, text) {
  let ph = String(phone || '').replace(/\D/g, '');
  if (ph.length === 10) ph = '91' + ph;
  if (!ph) return toast('Phone number not found!', true);
  const encText = encodeURIComponent(text);
  // Direct Intent for com.whatsapp
  const intentUrl = `intent://send?phone=${ph}&text=${encText}#Intent;package=com.whatsapp;scheme=whatsapp;end`;
  const fallbackUrl = `https://api.whatsapp.com/send?phone=${ph}&text=${encText}`;
  try {
    window.location.href = intentUrl;
    setTimeout(() => { window.open(fallbackUrl, '_blank'); }, 1200);
  } catch (e) {
    window.open(fallbackUrl, '_blank');
  }
}
function waFee(adm, pend) {
  const s = DB.students.find(x => x.admNo === adm);
  openRegularWhatsApp(s ? (s.parentPhone || s.studentPhone) : '', `Hello, fee reminder from *AK Learning Hub* for *${s ? s.name : ''}*. Pending Fee: *₹${pend}*. Thank you!`);
}
function waAbs(adm) {
  const s = DB.students.find(x => x.admNo === adm);
  openRegularWhatsApp(s ? (s.parentPhone || s.studentPhone) : '', `Hello, *${s ? s.name : ''}* is marked *ABSENT* today (${today()}) at *AK Learning Hub*.`);
}
function waBday(adm) {
  const s = DB.students.find(x => x.admNo === adm);
  openRegularWhatsApp(s ? (s.parentPhone || s.studentPhone) : '', `🎂 *Happy Birthday ${s ? s.name : ''}!* 🎉\nWishing you a wonderful year ahead full of happiness and success!\n\n— Best wishes from *AK Learning Hub* 🌟`);
}
