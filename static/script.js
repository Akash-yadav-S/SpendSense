// script.js - dynamic UI + fetch + charts + delete + insights + smooth transitions

// SETUP: attach smooth transitions to nav links to preserve feel
document.querySelectorAll('.nav-link').forEach(link => {
  link.addEventListener('click', (e) => {
    // allow real navigation (server-rendered pages), but add smooth scroll to top and fade effect
    // we simply scroll to top smoothly and let the browser navigate
    // (we still fetch data dynamically on page load)
    // small visual: flash
    document.documentElement.style.scrollBehavior = 'smooth';
  });
});

// THEME toggle
const themeBtn = document.getElementById('themeBtn');
const rootBody = document.body;
function applyTheme() {
  if (localStorage.getItem('ss_theme') === 'light') {
    rootBody.classList.add('light');
    themeBtn.textContent = '🌞';
  } else {
    rootBody.classList.remove('light');
    themeBtn.textContent = '🌗';
  }
}
themeBtn && themeBtn.addEventListener('click', () => {
  const isLight = rootBody.classList.toggle('light');
  localStorage.setItem('ss_theme', isLight ? 'light' : 'dark');
  applyTheme();
});
applyTheme();

// PARTICLES BACKGROUND (optional subtle glow) - safe fallback if particles.js not present
if (typeof initParticles === 'function') {
  try { initParticles('#background-canvas'); } catch(e){ /* ignore */ }
}

// Utility: category colors
const CATEGORY_COLORS = { food:'#FFA726', travel:'#29B6F6', bills:'#66BB6A', entertainment:'#AB47BC', groceries:'#8D6E63', shopping:'#EC407A' };
function categoryColor(cat) {
  if (!cat) return '#9CA3AF';
  const k = cat.toString().toLowerCase();
  return CATEGORY_COLORS[k] || '#9CA3AF';
}

// Fetch helper
async function fetchData() {
  const res = await fetch('/get_data');
  return res.json();
}

// Charts (if chart elements exist on the page)
let chart1 = null, chart2 = null;
async function loadChartsIfExist() {
  if (!document.getElementById('chart1')) return;
  const data = await fetchData();
  const income = data.transactions.filter(t=>t.type==='income').reduce((a,b)=>a+b.amount,0);
  const expense = data.transactions.filter(t=>t.type==='expense').reduce((a,b)=>a+b.amount,0);
  document.getElementById('totalIncome') && (document.getElementById('totalIncome').textContent = `₹${income}`);
  document.getElementById('totalExpense') && (document.getElementById('totalExpense').textContent = `₹${expense}`);
  document.getElementById('remaining') && (document.getElementById('remaining').textContent = `₹${(data.budget - expense)}`);

  // Doughnut
  const ctx1 = document.getElementById('chart1');
  if (ctx1) {
    const c1 = ctx1.getContext('2d');
    if (chart1) chart1.destroy();
    chart1 = new Chart(c1, { type:'doughnut', data:{ labels:['Income','Expense'], datasets:[{ data:[income, expense], backgroundColor:['#4CAF50','#E53935'] }] }, options:{ plugins:{ legend:{ position:'bottom' } } } });
  }

  // Bar by category
  const categories = {};
  data.transactions.forEach(t => { if (t.type==='expense') categories[t.note] = (categories[t.note]||0) + t.amount; });
  const labels = Object.keys(categories), values = labels.map(l=>categories[l]), colors = labels.map(l=>categoryColor(l));
  const ctx2 = document.getElementById('chart2');
  if (ctx2) {
    const c2 = ctx2.getContext('2d');
    if (chart2) chart2.destroy();
    chart2 = new Chart(c2, { type:'bar', data:{ labels, datasets:[{ label:'Expenses', data:values, backgroundColor: colors }] }, options:{ plugins:{ legend:{ display:false } }, scales:{ y:{ beginAtZero:true } } } });
  }
}

// Transactions render + delete (if transactions page)
async function renderTransactionsIfExist() {
  if (!document.getElementById('transactionsList')) return;
  const data = await fetchData();
  const list = document.getElementById('transactionsList');
  list.innerHTML = '';
  const arr = data.transactions.slice().reverse();
  arr.forEach(t=>{
    const li = document.createElement('li');
    li.className = `tx-item ${t.type}`; li.dataset.id = t.id;
    li.style.borderLeft = `4px solid ${categoryColor(t.note)}`;

    li.innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;">
        <div class="badge ${t.type}">${t.type.toUpperCase()}</div>
        <div class="tx-note">${t.note}</div>
      </div>
      <div style="display:flex;gap:12px;align-items:center;">
        <div class="tx-amt">₹${t.amount}</div>
        <button class="btn small danger delete-btn" data-id="${t.id}">Delete</button>
      </div>
    `;
    list.appendChild(li);
  });

  // attach delete handlers
  document.querySelectorAll('.delete-btn').forEach(btn=>{
    btn.addEventListener('click', async (e)=>{
      const id = btn.dataset.id;
      if (!confirm('Delete this transaction?')) return;
      const li = btn.closest('.tx-item');
      li.classList.add('removing');
      const res = await fetch('/delete_transaction', { method:'POST', headers:{ 'Content-Type':'application/x-www-form-urlencoded' }, body: `id=${encodeURIComponent(id)}` });
      const json = await res.json();
      if (json.success) {
        setTimeout(()=>{ li.remove(); loadChartsIfExist(); }, 420);
      } else {
        alert('Delete failed: ' + (json.error || 'unknown'));
        li.classList.remove('removing');
      }
    });
  });

  // search/filter bindings (if exist)
  const search = document.getElementById('searchInput');
  const filter = document.getElementById('filterType');
  if (search) search.addEventListener('input', ()=> {
    const q = search.value.toLowerCase();
    document.querySelectorAll('#transactionsList .tx-item').forEach(li => { li.style.display = li.innerText.toLowerCase().includes(q) ? '' : 'none'; });
  });
  if (filter) filter.addEventListener('change', ()=> {
    const v = filter.value;
    document.querySelectorAll('#transactionsList .tx-item').forEach(li => { li.style.display = (v==='all' ? '' : (li.classList.contains(v) ? '' : 'none')); });
  });
}

// Add transaction binding (if on add page)
const addBtn = document.getElementById('addBtn');
if (addBtn) {
  addBtn.addEventListener('click', async ()=>{
    const type = document.getElementById('typeInput').value;
    const amount = document.getElementById('amountInput').value;
    const note = document.getElementById('noteInput').value;
    if (!amount || !note) { alert('Please fill amount and note.'); return; }
    await fetch('/add_transaction', { method:'POST', headers:{ 'Content-Type':'application/x-www-form-urlencoded' }, body:`type=${encodeURIComponent(type)}&amount=${encodeURIComponent(amount)}&note=${encodeURIComponent(note)}` });
    document.getElementById('amountInput').value=''; document.getElementById('noteInput').value='';
    // navigate to transactions page smoothly
    window.location.href = '/transactions';
  });
}

// Budget save (settings)
const saveBudgetBtn = document.getElementById('saveBudget');
if (saveBudgetBtn) {
  saveBudgetBtn.addEventListener('click', async ()=>{
    const b = document.getElementById('budgetInput').value; if (!b){ alert('Enter a budget.'); return; }
    await fetch('/set_budget', { method:'POST', headers:{ 'Content-Type':'application/x-www-form-urlencoded' }, body:`budget=${encodeURIComponent(b)}` });
    document.getElementById('budgetInput').value=''; alert('Budget saved.');
    loadChartsIfExist();
  });
}

// quick advice (dashboard)
const adviceBtn = document.getElementById('adviceBtn');
if (adviceBtn) {
  adviceBtn.addEventListener('click', async ()=> {
    const el = document.getElementById('adviceText'); el.textContent = 'Analyzing your data... 🔍';
    const res = await fetch('/get_advice'); const data = await res.json(); el.textContent = data.advice;
  });
}

// insights generate
const insightGenerate = document.getElementById('insightGenerate');
if (insightGenerate) {
  insightGenerate.addEventListener('click', async ()=> {
    const el = document.getElementById('insightText'); el.textContent = 'Generating tailored strategies... 🔎';
    const res = await fetch('/get_advice'); const data = await res.json(); el.textContent = data.advice;
  });
}

// reset button
const resetBtn = document.getElementById('resetBtn');
if (resetBtn) {
  resetBtn.addEventListener('click', async ()=> {
    if (!confirm('Reset all data? This cannot be undone.')) return;
    await fetch('/reset_data', { method:'POST' });
    alert('Data reset.');
    location.reload();
  });
}

// On page load - run smart initializers
(async function init(){
  await loadChartsIfExist();
  await renderTransactionsIfExist();
})();
