const LAYER_TAGS = ['RSA', 'AES', 'SYM', 'XOR'];

const api = {
  state: () => fetch('/api/state').then(r => r.json()),
  start: () => fetch('/api/start', { method: 'POST' }).then(r => r.json()),
  submit: (answer) => fetch('/api/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ answer }),
  }).then(r => r.json()),
  reset: () => fetch('/api/reset', { method: 'POST' }).then(r => r.json()),
};

function renderGauge(solved, stage){
  const gauge = document.getElementById('gauge');
  gauge.innerHTML = '';
  for (let i = 0; i < 4; i++){
    const step = document.createElement('div');
    step.className = 'gauge-step';
    if (solved[i]) step.classList.add('solved');
    else if (stage === i + 1) step.classList.add('current');
    step.innerHTML = `<div class="gauge-dot"></div><div class="gauge-label">${LAYER_TAGS[i]}</div>`;
    gauge.appendChild(step);
    if (i < 3){
      const line = document.createElement('div');
      line.className = 'gauge-line' + (solved[i] ? ' filled' : '');
      gauge.appendChild(line);
    }
  }
}

function escapeHtml(s){
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// The server sends one concatenated string where unsolved characters are the
// block character U+2591. Split into alternating runs and style them.
function renderProgress(progress){
  const el = document.getElementById('progress-readout');
  if (!progress){ el.innerHTML = ''; return; }
  const runs = progress.match(/(░+|[^░]+)/g) || [];
  el.innerHTML = runs.map(run => {
    const cls = run[0] === '░' ? 'unsolved-part' : 'solved-part';
    return `<span class="${cls}">${escapeHtml(run)}</span>`;
  }).join('');
}

function readoutRow(field){
  const recovered = !!field.recovered;
  return `<div class="readout-row">
    <div class="readout-key">${field.label}</div>
    <div class="readout-val${recovered ? ' recovered' : ''}">${field.value}${recovered ? '<span class="tag-recovered">recovered</span>' : ''}</div>
  </div>`;
}

function renderIntro(){
  const panel = document.getElementById('stage-panel');
  panel.innerHTML = `
    <p class="panel-kicker">Crypto · Four Pieces · Medium</p>
    <h2 class="panel-title">Access the vault</h2>
    <p>An old backup server surfaced during a decommissioning sweep. This time the vault keeper didn't stack lock on lock — halfway through, the paranoia shifted: instead of layering the same secret under one lock after another, he split it into four separate pieces and gave each one a different, weaker lock of its own.</p>
    <p>It didn't really help. Each lock is still soft on its own — a handful of primes, a reused password, a century-old font trick, a repeating key — and each one, once open, hands you a clean, readable piece of what you're after. No lock here depends on any other.</p>
    <p><strong>Four drawers, four pieces.</strong> Nothing needs to be brute-forced — only understood. Solve them in order and watch the flag take shape below the gauge.</p>
    <div class="cta-row">
      <div class="form-row">
        <button class="btn-primary" id="begin-btn" type="button">Begin recovery →</button>
      </div>
    </div>
  `;
  document.getElementById('begin-btn').addEventListener('click', async () => {
    const s = await api.start();
    renderGauge(s.solved, s.stage);
    renderProgress(s.progress);
    renderLayer(s.stage, s.stageData);
  });
}

function renderLayer(n, data){
  const panel = document.getElementById('stage-panel');
  panel.innerHTML = `
    <p class="panel-kicker">${data.kicker}</p>
    <h2 class="panel-title">${data.title}</h2>
    <p>${data.intro}</p>
    <p class="clue">&ldquo;${data.clue}&rdquo;</p>
    <div class="readout">${data.fields.map(readoutRow).join('')}</div>
    <p>${data.instructions}</p>
    <details><summary>Hint 1</summary><div class="hint-body">${data.hints[0]}</div></details>
    <details><summary>Hint 2</summary><div class="hint-body">${data.hints[1]}</div></details>
    <form id="layer-form" autocomplete="off">
      <label for="layer-input">Your answer</label>
      <input type="text" id="layer-input" placeholder="${data.placeholder}" spellcheck="false">
      <div class="form-row">
        <button class="btn-primary" type="submit">Unlock</button>
      </div>
      <div class="feedback" id="layer-feedback" role="status"></div>
    </form>
  `;

  const form = document.getElementById('layer-form');
  const input = document.getElementById('layer-input');
  const feedback = document.getElementById('layer-feedback');
  const submitBtn = form.querySelector('button[type=submit]');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const raw = input.value;
    if (!raw.trim()) return;

    submitBtn.disabled = true;
    feedback.textContent = '';
    feedback.className = 'feedback';

    let result;
    try{
      result = await api.submit(raw);
    }catch(err){
      feedback.textContent = 'Could not reach the vault server — try again.';
      feedback.className = 'feedback err';
      submitBtn.disabled = false;
      return;
    }
    submitBtn.disabled = false;

    if (result.correct){
      const solvedArr = Array.from({length:4}, (_, i) => i < n);
      renderGauge(solvedArr, n);
      renderProgress(result.progress);
      renderSolvedInterstitial(n, result);
    } else {
      feedback.textContent = result.message || 'Incorrect — that drawer stays shut.';
      feedback.className = 'feedback err';
      input.classList.remove('shake');
      void input.offsetWidth;
      input.classList.add('shake');
    }
  });
}

function renderSolvedInterstitial(n, result){
  const panel = document.getElementById('stage-panel');
  const isLast = n === 4;
  panel.innerHTML = `
    <div class="check"><svg viewBox="0 0 24 24" fill="none" stroke="var(--moss)" stroke-width="2"><path d="M5 13l4 4L19 7" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
    <p class="panel-kicker">Piece ${n} / 4 · Recovered</p>
    <h2 class="panel-title">${isLast ? 'The vault opens' : 'Drawer cleared'}</h2>
    <p>${isLast ? 'All four pieces are in hand.' : `Piece ${n} is in hand \u2014 check the flag taking shape above.`}</p>
    <div class="form-row">
      <button class="btn-primary" id="continue-btn" type="button">${isLast ? 'Reveal the flag →' : 'Continue →'}</button>
    </div>
  `;
  document.getElementById('continue-btn').addEventListener('click', async () => {
    if (isLast){
      renderSuccess(result.flag);
    } else {
      const solvedArr = Array.from({length:4}, (_, i) => i < n);
      renderGauge(solvedArr, result.nextStage);
      renderLayer(result.nextStage, result.nextStageData);
    }
  });
}

function renderSuccess(flag){
  renderGauge([true,true,true,true], 5);
  renderProgress(flag);
  const panel = document.getElementById('stage-panel');
  panel.innerHTML = `
    <div class="check"><svg viewBox="0 0 24 24" fill="none" stroke="var(--moss)" stroke-width="2"><path d="M5 13l4 4L19 7" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
    <p class="panel-kicker">Vault Recovered</p>
    <h2 class="panel-title">Four drawers, empty</h2>
    <p>RSA gave up the first piece. AES gave up the second. A seventy-year-old font trick gave up the third. A repeating XOR key gave up the last. None of them needed each other — the vault keeper just never noticed that four weak locks aren't stronger than one.</p>
    <div class="flag-box">
      <code id="flag-text">${flag}</code>
      <button class="ghost-btn" id="copy-btn" type="button">Copy</button>
    </div>
  `;
  document.getElementById('copy-btn').addEventListener('click', async () => {
    try{
      await navigator.clipboard.writeText(document.getElementById('flag-text').textContent);
      const btn = document.getElementById('copy-btn');
      btn.textContent = 'Copied';
      setTimeout(() => { btn.textContent = 'Copy'; }, 1400);
    }catch(e){ /* clipboard unavailable */ }
  });
}

document.getElementById('reset-btn').addEventListener('click', async () => {
  await api.reset();
  init();
});

async function init(){
  const s = await api.state();
  renderGauge(s.solved, s.stage);
  renderProgress(s.progress);
  if (s.stage === 0) renderIntro();
  else if (s.stage >= 1 && s.stage <= 4) renderLayer(s.stage, s.stageData);
  else renderSuccess(s.flag);
}

init();
