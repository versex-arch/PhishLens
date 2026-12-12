(function () {
  'use strict';
  const P = window.PhishLens;
  const SAMPLES = window.PHISHLENS_SAMPLES;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- Views (hash routing) ----------
  function route() {
    const h = location.hash.slice(1);
    const view = h === 'quiz' || h === 'about' ? h : 'check';
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('on', v.id === 'view-' + view));
    document.querySelectorAll('nav a').forEach((a) => a.classList.toggle('on', a.dataset.view === view));
    if (view === 'quiz' && !quiz.order.length) startQuiz();
  }
  window.addEventListener('hashchange', route);

  // ---------- Checker ----------
  const input = $('#input');
  const out = $('#result');
  const sel = $('#examples');

  const EXTRA = [
    { title: 'Link: аpple.com (fake letters)', content: 'https://xn--pple-43d.com/id/signin' },
    { title: 'Link: paypal.com.secure-check.top', content: 'https://paypal.com.secure-check.top/signin?verify=1' },
    { title: 'Link: disguised IP address', content: 'http://3232235777/login' },
  ];
  const ALL_EXAMPLES = SAMPLES.map((s) => ({ title: s.title, content: s.content })).concat(EXTRA);
  ALL_EXAMPLES.forEach((ex, i) => {
    const o = document.createElement('option');
    o.value = String(i);
    o.textContent = ex.title;
    sel.appendChild(o);
  });
  sel.addEventListener('change', () => {
    if (sel.value === '') return;
    input.value = ALL_EXAMPLES[+sel.value].content;
    sel.value = '';
    run();
  });

  $('#go').addEventListener('click', run);
  $('#clear').addEventListener('click', () => { input.value = ''; out.innerHTML = ''; input.focus(); });
  input.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') run(); });
  input.addEventListener('paste', () => setTimeout(run, 0));

  // Files: picker + drag & drop
  const drop = $('#drop');
  $('#file').addEventListener('change', (e) => { if (e.target.files[0]) loadFile(e.target.files[0]); e.target.value = ''; });
  ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => { const f = e.dataTransfer.files[0]; if (f) loadFile(f); });
  function loadFile(f) {
    if (f.size > 15 * 1024 * 1024) { toast('File is too big (max 15 MB)'); return; }
    const rd = new FileReader();
    rd.onload = () => { input.value = String(rd.result); run(); };
    rd.readAsText(f);
  }

  function run() {
    const raw = input.value.trim();
    if (!raw) { out.innerHTML = ''; return; }
    const r = P.analyze(raw);
    out.innerHTML = r.mode === 'url' ? renderUrl(r) : renderMessage(r);
    const more = $('#more', out);
    if (more) more.addEventListener('click', () => { out.querySelectorAll('.why li[hidden]').forEach((li) => (li.hidden = false)); more.remove(); });
    $('#copy', out).addEventListener('click', () => copyText(reportText(r)));
    out.querySelectorAll('[data-preview]').forEach((b) => b.addEventListener('click', () => startPreview(b.dataset.preview, b.closest('.lk').querySelector('.pv'), b)));
    if (r.mode === 'url' && r.valid && r.host && !window.PHISHLENS_NO_AUTO_PREVIEW) startPreview(r.input, $('.pv', out));
    out.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const ICONS = {
    ok: '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="currentColor"/><path d="M14 25l7 7 13-15" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    warn: '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="currentColor"/><path d="M24 13v14" stroke="#fff" stroke-width="5" stroke-linecap="round"/><circle cx="24" cy="35" r="3" fill="#fff"/></svg>',
    danger: '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="currentColor"/><path d="M16 16l16 16M32 16L16 32" stroke="#fff" stroke-width="5" stroke-linecap="round"/></svg>',
  };

  function verdictHtml(r) {
    const v = r.verdict;
    return `<div class="verdict ${v.level}">${ICONS[v.level]}<div>
      <h2>${esc(v.label)}</h2><p>${esc(v.advice)}</p>
      <div class="meter"><i><b style="width:${Math.max(r.score, 2)}%"></b></i>Risk ${r.score} / 100</div>
    </div></div>`;
  }

  function whyHtml(findings) {
    const bad = findings.filter((f) => f.weight > 0);
    const good = findings.filter((f) => f.severity === 'info');
    if (!bad.length && !good.length) return '<h3>Why</h3><p class="hint">Nothing suspicious found.</p>';
    const SHOW = 5;
    const items = bad.map((f, i) => `<li class="${f.severity}"${i >= SHOW ? ' hidden' : ''}><span class="ic">${f.severity === 'high' ? '!' : f.severity === 'medium' ? '!' : 'i'}</span><div><b>${esc(f.title)}</b><span>${esc(f.detail)}</span></div></li>`)
      .concat(good.map((f) => `<li class="info"><span class="ic">✓</span><div><b>${esc(f.title)}</b><span>${esc(f.detail)}</span></div></li>`));
    return `<h3>Why</h3><ul class="why">${items.join('')}</ul>${bad.length > SHOW ? `<button id="more" class="btn more">Show ${bad.length - SHOW} more</button>` : ''}`;
  }

  function todoHtml(r) {
    if (!r.actions || !r.actions.length) return '';
    return `<h3>What to do</h3><ol class="todo">${r.actions.map((a) => `<li>${esc(a)}</li>`).join('')}</ol>`;
  }

  // Bold = the part of the address that decides who owns the site.
  function domainHtml(host, domain) {
    if (!host) return '';
    const uHost = P.toUnicodeHost(host), uReg = P.toUnicodeHost(domain || host);
    const i = uHost.lastIndexOf(uReg);
    if (i <= 0) return `<span class="reg">${esc(uHost)}</span>`;
    return `<span class="sub">${esc(uHost.slice(0, i))}</span><span class="reg">${esc(uReg)}</span>`;
  }

  function linkHtml(l, auto) {
    const v = l.verdict || P.verdictFor(l.score);
    const items = l.findings.filter((f) => f.weight > 0).slice(0, 5);
    return `<div class="lk ${v.level}">
      <div class="lk-top"><div class="dom">${l.host ? domainHtml(l.host, l.domain) : esc(l.input)}</div><span class="tag">${esc(v.label)} · ${l.score}</span></div>
      <small>${esc(l.input.length > 140 ? l.input.slice(0, 140) + '…' : l.input)}</small>
      ${l.host && l.unicodeHost !== l.host ? `<small>Real address: ${esc(l.host)}</small>` : ''}
      ${l.text && l.text !== l.input ? `<small>Shown as: “${esc(l.text.slice(0, 100))}”</small>` : ''}
      ${l.kind === 'form' ? '<small>This is where the email\'s form sends your data</small>' : ''}
      ${items.length ? `<ul>${items.map((f) => `<li><b>${esc(f.title)}.</b> ${esc(f.detail)}</li>`).join('')}</ul>` : ''}
      ${l.host && !auto ? `<button class="btn pv-btn" data-preview="${esc(l.input)}">Live preview</button>` : ''}
      <div class="pv"></div>
    </div>`;
  }

  // ---------- Safe live preview ----------
  // The link is opened by a remote sandboxed browser (Microlink), never on the user's device.
  // Only the link itself is sent; the message text stays local.
  const PREVIEW_API = 'https://api.microlink.io/';
  const previewCache = new Map();
  async function startPreview(rawUrl, box, btn) {
    if (!box) return;
    if (btn) btn.remove();
    let url;
    try { url = new URL(P.normalizeUrlInput(rawUrl)).href; } catch (e) { return; }
    if (!/^https?:/.test(url)) return;
    box.innerHTML = `<div class="pv-frame loading"><div class="pv-bar"><i></i><i></i><i></i><span>${esc(url)}</span></div><div class="pv-shot"><div class="spin"></div><p>Opening the link in a remote sandbox…</p></div></div>${pvNote}`;
    let data;
    try {
      data = previewCache.get(url) || await fetchPreview(url);
      previewCache.set(url, data);
    } catch (e) {
      box.innerHTML = `<div class="pv-frame"><div class="pv-msg">${esc(e.message)}</div></div>${pvNote}`;
      return;
    }
    const finalUrl = data.url || url;
    let finalHost = '', startHost = '';
    try { finalHost = new URL(finalUrl).hostname; startHost = new URL(url).hostname; } catch (e) { /* ignore */ }
    const moved = finalHost && P.registrableDomain(finalHost) !== P.registrableDomain(startHost);
    const fr = moved ? P.analyzeUrl(finalUrl) : null;
    const shot = data.screenshot && data.screenshot.url;
    box.innerHTML = `<div class="pv-frame">
        <div class="pv-bar"><i></i><i></i><i></i><span class="dom">${domainHtml(finalHost || startHost, P.registrableDomain(finalHost || startHost))}</span></div>
        <div class="pv-shot">${shot ? `<img src="${esc(shot)}" alt="Screenshot of ${esc(finalHost)}" loading="lazy">` : '<p>No screenshot available.</p>'}</div>
      </div>
      ${data.title ? `<p class="pv-title">Page title: “${esc(data.title)}”</p>` : ''}
      ${moved ? `<div class="pv-redirect ${fr.verdict.level}"><b>Redirects to another site:</b> ${esc(startHost)} → <b>${esc(P.toUnicodeHost(finalHost))}</b><br>That site: <b style="color:var(--c)">${esc(fr.verdict.label)}</b> (risk ${fr.score})${fr.findings[0] ? '. ' + esc(fr.findings[0].title) + '.' : ''}</div>` : finalUrl !== url ? `<p class="pv-title">Final address: ${esc(finalUrl)}</p>` : ''}
      ${pvNote}`;
  }
  const pvNote = '<p class="pv-note">🛡️ Opened in a remote sandbox browser, not on your device. Only the link was sent; your message stays private. Never type passwords into a page you are unsure about.</p>';

  async function fetchPreview(url) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 30000);
    let res;
    try {
      res = await fetch(`${PREVIEW_API}?url=${encodeURIComponent(url)}&screenshot=true&viewport.width=1280&viewport.height=800`, { signal: ctrl.signal });
    } catch (e) {
      throw new Error(e.name === 'AbortError' ? 'The page took too long to load. Slow or broken sites are common for phishing.' : 'Preview service is not reachable right now (check your internet connection).');
    } finally { clearTimeout(t); }
    let json = {};
    try { json = await res.json(); } catch (e) { /* ignore */ }
    if (res.status === 429) throw new Error('Daily free preview limit reached (a few per day). The checks above still work.');
    if (json.status !== 'success') {
      const code = String(json.code || '');
      if (/ENOTFOUND|EINVALURL|DNS|ECONNREFUSED|EHOSTUNREACH/i.test(code + json.message)) throw new Error('The site doesn\'t exist or is offline. Phishing sites are often taken down within hours, but the link is still dangerous if it comes back.');
      throw new Error('Could not open this page' + (json.message ? ': ' + json.message : '.'));
    }
    return json.data || {};
  }

  const ownerHint = '<p class="hint">Read an address from right to left. Only the <b>bold part</b> shows who owns the site; anyone can put anything before it.</p>';

  function renderUrl(r) {
    if (!r.valid) return '<p class="hint">That doesn\'t look like a link or a message.</p>';
    return verdictHtml(r) + whyHtml(r.findings) + todoHtml(r)
      + `<details open><summary>Link breakdown & live preview</summary><div>${ownerHint}${linkHtml(r, true)}</div></details>`
      + '<div class="actions"><button id="copy" class="btn">Copy report</button></div>';
  }

  function renderMessage(r) {
    let html = verdictHtml(r) + whyHtml(r.findings) + todoHtml(r);
    if (r.links.length) html += `<details${r.links.some((l) => l.score >= 20) ? ' open' : ''}><summary>Links (${r.links.length})</summary><div>${ownerHint}${r.links.map((l) => linkHtml(l)).join('')}</div></details>`;
    html += `<details><summary>Message with red flags marked</summary><div><pre class="msg">${highlight(r)}</pre></div></details>`;
    const rows = [];
    if (r.from) rows.push(['From', (r.from.name ? r.from.name + ' ' : '') + '<' + r.from.email + '>']);
    if (r.replyTo) rows.push(['Reply-To', r.replyTo.email]);
    if (r.subject) rows.push(['Subject', r.subject]);
    const auth = r.findings.find((f) => f.id === 'auth-fail' || f.id === 'auth-pass');
    if (auth) rows.push(['Sender checks', auth.id === 'auth-pass' ? 'Passed' : auth.detail.split('.')[0]]);
    if (r.attachments.length) rows.push(['Attachments', r.attachments.join(', ')]);
    if (rows.length) html += `<details><summary>Sender & attachments</summary><div><dl class="kv">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl></div></details>`;
    return html + '<div class="actions"><button id="copy" class="btn">Copy report</button></div>';
  }

  function highlight(r) {
    const text = r.text || '';
    const lower = text.toLowerCase();
    const terms = r.highlights.map((h) => ({ s: h.phrase, cls: 'm-' + h.cat }));
    r.links.forEach((l) => { terms.push({ s: l.input, cls: 'm-link' }); if (l.text) terms.push({ s: l.text, cls: 'm-link' }); });
    const ranges = [];
    terms.forEach((t) => {
      const needle = String(t.s || '').toLowerCase();
      if (!needle) return;
      let i = 0;
      while ((i = lower.indexOf(needle, i)) !== -1) { ranges.push([i, i + needle.length, t.cls]); i += needle.length; }
    });
    ranges.sort((a, b) => a[0] - b[0] || (b[1] - b[0]) - (a[1] - a[0]));
    let html = '', pos = 0;
    for (const [a, b, cls] of ranges) {
      if (a < pos) continue;
      html += esc(text.slice(pos, a)) + `<mark class="${cls}">${esc(text.slice(a, b))}</mark>`;
      pos = b;
    }
    return html + esc(text.slice(pos));
  }

  function reportText(r) {
    const L = [`PhishLens: ${r.verdict.label} (risk ${r.score}/100)`, ''];
    if (r.mode === 'url') L.push('Link: ' + r.input, 'Real owner: ' + (r.domain || '?'), '');
    else {
      if (r.from) L.push('From: ' + r.from.email);
      if (r.subject) L.push('Subject: ' + r.subject);
      if (r.from || r.subject) L.push('');
    }
    L.push('Why:');
    r.findings.filter((f) => f.weight > 0).forEach((f) => L.push(`- ${f.title}: ${f.detail}`));
    if (r.actions && r.actions.length) { L.push('', 'What to do:'); r.actions.forEach((a, i) => L.push(`${i + 1}. ${a}`)); }
    return L.join('\n');
  }

  function copyText(text) {
    const done = () => toast('Report copied');
    const fallback = () => {
      const t = document.createElement('textarea');
      t.value = text; document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast('Could not copy'); }
      t.remove();
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
  }
  function toast(msg) {
    const d = document.createElement('div');
    d.className = 'toast'; d.textContent = msg;
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 1600);
  }

  // ---------- Quiz ----------
  const quiz = { order: [], i: 0, score: 0, done: false };
  function startQuiz() {
    quiz.order = SAMPLES.map((_, i) => i).sort(() => Math.random() - 0.5);
    quiz.i = 0; quiz.score = 0;
    $('#q-total').textContent = quiz.order.length;
    question();
  }
  function question() {
    const card = $('#quiz');
    $('#q-score').textContent = quiz.score;
    if (quiz.i >= quiz.order.length) {
      const n = quiz.order.length, pct = quiz.score / n;
      card.innerHTML = `<div class="final"><p class="hint">Your score</p><p class="big">${quiz.score} / ${n}</p><p>${pct === 1 ? 'Perfect. Scammers have no chance with you.' : pct >= 0.7 ? 'Sharp eye! Check the ones you missed.' : 'These are made to fool people. Now you know the tricks.'}</p><div class="actions" style="justify-content:center"><button class="btn main" id="again">Play again</button></div></div>`;
      $('#again').addEventListener('click', startQuiz);
      return;
    }
    $('#q-num').textContent = quiz.i + 1;
    const s = SAMPLES[quiz.order[quiz.i]];
    quiz.done = false;
    card.innerHTML = `<h3>${esc(s.title)}</h3><pre class="msg">${esc(s.content)}</pre>
      <div class="actions"><button class="btn" data-a="1">🎣 Scam</button><button class="btn" data-a="0">✅ Real</button></div><div id="ans"></div>`;
    card.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', () => answer(s, b.dataset.a === '1')));
  }
  function answer(s, saidScam) {
    if (quiz.done) return;
    quiz.done = true;
    const right = saidScam === s.phish;
    if (right) quiz.score++;
    $('#q-score').textContent = quiz.score;
    $('#quiz').querySelectorAll('[data-a]').forEach((b) => (b.disabled = true));
    const r = P.analyze(s.content);
    const clues = r.findings.filter((f) => f.weight > 0).slice(0, 5);
    $('#ans').innerHTML = `<div class="answer ${right ? 'ok' : 'danger'}">
      <p class="res" style="color:var(--c)">${right ? 'Correct!' : 'Not quite.'} This one is ${s.phish ? 'a scam' : 'real'}.</p>
      ${clues.length ? `<p>Clues:</p><ul>${clues.map((f) => `<li>${esc(f.title)}</li>`).join('')}</ul>` : '<p>No red flags: real sender domain, official links, no pressure and no requests for secrets.</p>'}
      <div class="actions"><button class="btn main" id="next">${quiz.i + 1 < quiz.order.length ? 'Next' : 'See score'}</button><button class="btn" id="full">Full analysis</button></div>
    </div>`;
    $('#next').addEventListener('click', () => { quiz.i++; question(); });
    $('#full').addEventListener('click', () => { input.value = s.content; location.hash = ''; route(); run(); });
  }

  route();
})();
