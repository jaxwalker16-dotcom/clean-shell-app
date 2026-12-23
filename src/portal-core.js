/* Shared customer-facing pages: portal (quotes, signature, deposit, invoice, condition report, membership). */
const PortalUI = (() => {
  const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $m = n => { n = Math.round((+n || 0) * 100) / 100; return '$' + n.toLocaleString(undefined, { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); };
  const safe = u => /^(https:\/\/|\/api\/|blob:|data:image\/)/i.test(String(u || '')) ? String(u) : '';
  const lkey = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const fmtDay = (d, t) => { if (!d) return ''; const x = new Date(d + 'T' + (t || '12:00') + ':00'); return x.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }) + (t ? ' at ' + x.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''); };

  function sigPad(box) {
    box.innerHTML = '<canvas></canvas><span class="hint">Sign here</span><button type="button">Clear</button>';
    const c = box.querySelector('canvas'), hint = box.querySelector('.hint'); let drew = false, down = false, last;
    const fit = () => { const r = c.getBoundingClientRect(), d = window.devicePixelRatio || 1; c.width = r.width * d; c.height = r.height * d; const x = c.getContext('2d'); x.scale(d, d); x.lineWidth = 2.4; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#071C2F'; };
    requestAnimationFrame(fit);
    const pt = ev => { const r = c.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
    c.onpointerdown = ev => { down = true; last = pt(ev); c.setPointerCapture(ev.pointerId); hint.style.display = 'none'; };
    c.onpointermove = ev => { if (!down) return; const p = pt(ev), x = c.getContext('2d'); x.beginPath(); x.moveTo(last[0], last[1]); x.lineTo(p[0], p[1]); x.stroke(); last = p; drew = true; };
    c.onpointerup = c.onpointercancel = () => { down = false; };
    box.querySelector('button').onclick = () => { c.getContext('2d').clearRect(0, 0, c.width, c.height); drew = false; hint.style.display = ''; };
    return { signed: () => drew, data: () => c.toDataURL('image/png') };
  }

  function quoteCard(job, b) {
    const q = job.quote, ap = q.approved, opts = q.options || [];
    const pick = ap ? ap.option : (q.pick ?? 0);
    return `<div class="pcard" data-job="${e(job.id)}">
      <h2>${ap ? 'Approved' : opts.length > 1 ? 'Choose your package' : 'Your quote'}</h2>
      <div class="muted">${e([job.vehicle, fmtDay(job.date, job.time)].filter(Boolean).join(' · '))}</div>
      <div class="opts">${opts.map((o, i) => `<button type="button" class="opt ${i === pick ? 'on' : ''}" data-opt="${i}" ${ap ? 'disabled' : ''}>
        <span class="top"><b>${e(o.label || 'Option ' + (i + 1))}</b><span class="price">${$m(o.total)}</span></span>
        <ul>${(o.items || []).map(it => `<li>${e(it.name)}</li>`).join('')}</ul>${o.discount ? `<span class="muted">Includes ${$m(o.discount)} off</span>` : ''}</button>`).join('')}</div>
      ${q.deposit && q.deposit.amount ? `<div class="note">A ${q.deposit.pct ? q.deposit.pct + '% ' : ''}deposit of <b>${$m(q.deposit.amount)}</b> holds your spot.${q.deposit.paid ? ' <span class="tag">Deposit received</span>' : ''}</div>` : ''}
      ${q.terms && q.terms.length ? `<details class="note" style="background:#F6F7F5"><summary><b>Terms</b></summary>${q.terms.map(t => `<p style="margin:8px 0 0"><b>${e(t.title)}</b><br>${e(t.text).replace(/\n/g, '<br>')}</p>`).join('')}</details>` : ''}
      ${ap ? `<div class="note"><span class="tag">Signed</span> by ${e(ap.name || 'you')} on ${new Date(ap.at).toLocaleDateString()}</div>
        ${q.deposit && q.deposit.amount && !q.deposit.paid && safe(b.payLink) ? `<a class="btn alt" href="${e(safe(b.payLink))}" target="_blank" rel="noopener">Pay ${$m(q.deposit.amount)} deposit</a>` : ''}`
      : `<label>Your name</label><input data-name autocomplete="name" placeholder="Full name">
        <label>Signature</label><div class="sig" data-sig></div>
        <button type="button" class="btn" data-approve>Approve${opts.length > 1 ? ' selected package' : ''}</button><div class="err" data-err></div>`}
    </div>`;
  }
  function invoiceCard(job, b) {
    const iv = job.invoice;
    return `<div class="pcard"><h2>${iv.paid ? 'Paid. Thank you!' : 'Invoice'}</h2><div class="muted">${e([job.vehicle, fmtDay(job.date)].filter(Boolean).join(' · '))}</div>
      <div class="rows">${(iv.items || []).map(it => `<div><span>${e(it.name)}</span><span>${$m(it.amount)}</span></div>`).join('')}
        ${iv.discount ? `<div><span>Discount</span><span>-${$m(iv.discount)}</span></div>` : ''}${iv.friend ? `<div><span>New friend discount</span><span>-${$m(iv.friend)}</span></div>` : ''}${iv.credit ? `<div><span>Referral credit</span><span>-${$m(iv.credit)}</span></div>` : ''}${iv.tax ? `<div><span>Tax</span><span>${$m(iv.tax)}</span></div>` : ''}
        ${iv.depositPaid ? `<div><span>Deposit paid</span><span>-${$m(iv.depositPaid)}</span></div>` : ''}
        <div class="big"><span>${iv.paid ? 'Total' : 'Balance due'}</span><span>${$m(iv.paid ? iv.total : iv.balance)}</span></div></div>
      ${!iv.paid && safe(b.payLink) ? `<a class="btn alt" href="${e(safe(b.payLink))}" target="_blank" rel="noopener">Pay ${$m(iv.balance)}</a>` : ''}
      ${iv.paid && safe(b.reviewLink) ? `<a class="btn line" href="${e(safe(b.reviewLink))}" target="_blank" rel="noopener">Leave a Google review</a>` : ''}</div>`;
  }
  function reportCard(job) {
    const r = job.report;
    return `<div class="pcard"><h2>Vehicle condition report</h2><div class="muted">${e([job.vehicle, fmtDay(job.date)].filter(Boolean).join(' · '))}</div>
      ${r.note ? `<div class="note">${e(r.note).replace(/\n/g, '<br>')}</div>` : ''}
      ${(r.checklist || []).map(u => safe(u) ? `<div class="sheet"><img src="${e(safe(u))}" alt="Signed pre-detail checklist" loading="lazy"></div>` : '').join('')}
      ${(r.befores || []).length ? `<div class="gal">${r.befores.map(p => safe(p.url) ? `<figure><img src="${e(safe(p.url))}" alt="" loading="lazy"><figcaption>${e(p.label || '')}</figcaption></figure>` : '').join('')}</div>` : ''}</div>`;
  }

  function render(root, doc, api) {
    const b = doc.business || {}, c = doc.customer || {};
    const jobs = (doc.jobs || []).slice().sort((a, z) => String(z.date || '').localeCompare(String(a.date || '')));
    const next = jobs.find(j => j.date && j.date >= lkey(new Date()) && j.status !== 'Done');
    root.innerHTML = `<div class="pc"><div class="ph"><small>${e(b.name || 'Clean Shell Detailing')}</small><h1>Hi ${e(c.first || c.name || 'there')}</h1>
      ${next ? `<p>Next detail: ${e(fmtDay(next.date, next.time))}</p>` : ''}</div><div class="pw">
      ${jobs.map(j => (j.quote && (j.quote.options || []).length && !(j.invoice && j.invoice.paid) ? quoteCard(j, b) : '') + (j.invoice ? invoiceCard(j, b) : '') + (j.report ? reportCard(j) : '')).join('')}
      ${doc.membership ? `<div class="pcard"><h2>${e(doc.membership.plan)}</h2><div class="muted">${$m(doc.membership.price)} every ${e(doc.membership.interval)} weeks${doc.membership.next ? ' · next visit around ' + e(fmtDay(doc.membership.next)) : ''}</div>${doc.membership.includes ? `<div class="note">${e(doc.membership.includes)}</div>` : ''}</div>` : ''}
      ${doc.credit ? `<div class="pcard"><h2>${doc.credit.balance ? 'Your credit: ' + $m(doc.credit.balance) : 'Send a friend, get $50 off'}</h2>
        ${doc.credit.balance ? `<div class="muted">As of ${e(fmtDay(doc.credit.asOf))}. Covers up to half of a visit.${doc.credit.next ? ' ' + $m(doc.credit.next.amt) + ' expires ' + e(new Date(doc.credit.next.date + 'T12:00:00').toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' })) + '.' : ''}</div>` : ''}
        <div class="note">When a new friend's first detail is $200 or more, they get $25 off and you get $50 credit. At $600 or more, you get $100. Have them give us your name when they book.</div></div>` : ''}
      ${doc.bookUrl ? `<a class="btn line" href="${e(doc.bookUrl)}">Book another detail</a>` : ''}
      <footer><p>${e([b.phone, b.link].filter(Boolean).join(' · '))}</p></footer></div></div>`;
    root.querySelectorAll('[data-job]').forEach(card => {
      const job = jobs.find(j => j.id === card.dataset.job); let pick = job.quote.pick ?? 0;
      card.querySelectorAll('[data-opt]').forEach(o => o.onclick = () => { pick = +o.dataset.opt; card.querySelectorAll('[data-opt]').forEach(x => x.classList.toggle('on', x === o)); });
      const sb = card.querySelector('[data-sig]'); if (!sb) return;
      const pad = sigPad(sb);
      card.querySelector('[data-approve]').onclick = async ev => {
        const err = card.querySelector('[data-err]'), name = card.querySelector('[data-name]').value.trim();
        if (!name) { err.textContent = 'Please add your name.'; return; }
        if (!pad.signed()) { err.textContent = 'Please sign above.'; return; }
        ev.target.disabled = true; ev.target.textContent = 'Sending…'; err.textContent = '';
        try { await api.approve(job.id, pick, name, pad.data()); job.quote.approved = { at: Date.now(), option: pick, name }; render(root, doc, api); }
        catch (x) { err.textContent = x.message || 'Something went wrong. Please try again.'; ev.target.disabled = false; ev.target.textContent = 'Approve'; }
      };
    });
  }

  return { render, sigPad };
})();
