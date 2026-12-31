/* Rezatý Rakety — administrace koncertů a klubů */
'use strict';

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const DAYS = ['ne', 'po', 'út', 'st', 'čt', 'pá', 'so'];

const state = {
    csrf: '',
    user: null,
    clubs: null,
    concerts: null,
    concertFilter: { when: 'upcoming', year: '', q: '' },
    clubFilter: { active: 'yes', q: '', is_festival: false, sort: 'name', asc: true },
};

/* ------------------------------------------------------------ API */

async function api(action, body) {
    const opts = { credentials: 'same-origin', headers: {} };
    if (body !== undefined) {
        opts.method = 'POST';
        opts.headers['Content-Type'] = 'application/json';
        opts.headers['X-CSRF-Token'] = state.csrf;
        opts.body = JSON.stringify(body);
    }
    const res = await fetch(`api.php?a=${encodeURIComponent(action)}`, opts);
    let data;
    try {
        data = await res.json();
    } catch {
        data = { error: `Neplatná odpověď serveru (${res.status}).` };
    }
    if (data.csrf) state.csrf = data.csrf;
    if (res.status === 401 && action !== 'login') {
        await boot();
        throw new Error(data.error || 'Přihlášení vypršelo.');
    }
    if (res.status === 403 && /vypršela/.test(data.error || '')) {
        await api('me').catch(() => {});
    }
    if (!res.ok) throw new Error(data.error || `Chyba ${res.status}`);
    return data;
}

/* ------------------------------------------------------------ helpers */

function parseDate(s) {
    if (!s) return null;
    const d = new Date(String(s).replace(' ', 'T'));
    return isNaN(d) ? null : d;
}
const pad = (n) => String(n).padStart(2, '0');
function fmtDate(s, withTime = true) {
    const d = parseDate(s);
    if (!d) return '—';
    const date = `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`;
    return withTime ? `${date} <small>${DAYS[d.getDay()]} ${pad(d.getHours())}:${pad(d.getMinutes())}</small>` : date;
}
function toLocalInput(s) {
    const d = parseDate(s);
    return d ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}` : '';
}
function isFuture(s) {
    const d = parseDate(s);
    if (!d) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return d >= today;
}
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** GPS z clubs.gps (desetinné nebo 49°44'46.0"N,13°22'37.6"E) → [lat, lon] */
function parseGps(s) {
    if (!s) return null;
    const dms = [...String(s).matchAll(/(\d+(?:\.\d+)?)\D{0,2}°\s*(\d+(?:\.\d+)?)?'?\s*(\d+(?:\.\d+)?)?"?\s*([NSEW])?/gi)];
    if (dms.length >= 2) {
        const v = dms.slice(0, 2).map((m) => {
            let x = +m[1] + (+m[2] || 0) / 60 + (+m[3] || 0) / 3600;
            if (/[SW]/i.test(m[4] || '')) x = -x;
            return x;
        });
        return v;
    }
    // desetinné: „49.745, 13.375“, „49.745N, 13.375E“ i „N 49.745 E 13.375“
    const num = /([NSEW])?\s*(-?\d+(?:\.\d+)?)\s*°?\s*([NSEW])?/gi;
    const parts = [...String(s).matchAll(num)].slice(0, 2);
    if (parts.length < 2) return null;
    const v = parts.map((m) => {
        const hemi = (m[1] || m[3] || '').toUpperCase();
        return { x: /[SW]/.test(hemi) ? -Math.abs(+m[2]) : +m[2], hemi };
    });
    // pořadí podle písmen: když je první E/W, jde o délku a šířku obráceně
    if (/[EW]/.test(v[0].hemi) || /[NS]/.test(v[1].hemi)) v.reverse();
    return [v[0].x, v[1].x];
}
function mapUrl(s) {
    const g = parseGps(s);
    return g ? `https://mapy.cz/zakladni?source=coor&id=${g[1]},${g[0]}&x=${g[1]}&y=${g[0]}&z=16` : null;
}
function safeUrl(u) {
    return /^https?:\/\//i.test(u || '') ? u : null;
}

function toast(msg, type = '') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    $('#toasts').append(el);
    setTimeout(() => el.remove(), type === 'error' ? 6000 : 3000);
}

async function loadClubs(force = false) {
    if (!state.clubs || force) state.clubs = (await api('clubs')).clubs;
    return state.clubs;
}
async function loadConcerts(force = false) {
    if (!state.concerts || force) state.concerts = (await api('concerts')).concerts;
    return state.concerts;
}
function invalidate() {
    state.clubs = null;
    state.concerts = null;
}

/* ------------------------------------------------------------ modal */

const modal = {
    el: null,
    onSubmit: null,
    onClose: null,

    open({ title, body, submitLabel = 'Uložit', onSubmit, onDelete, onClose }) {
        this.el = $('#modal');
        $('#modal-title').textContent = title;
        $('#modal-body').innerHTML = body;
        $('#modal-error').hidden = true;
        const foot = $('#modal-foot');
        foot.innerHTML = `${onDelete ? '<button type="button" class="btn btn-danger" data-act="delete">Smazat</button>' : ''}
            <span class="spacer"></span>
            <button type="button" class="btn btn-ghost" data-act="cancel">Zrušit</button>
            <button type="submit" class="btn btn-rust" value="save">${esc(submitLabel)}</button>`;
        this.onSubmit = onSubmit;
        this.onDelete = onDelete;
        this.onClose = onClose || null;
        this.el.returnValue = '';
        if (!this.el.open) this.el.showModal();
        const first = $('input:not([type=checkbox]), select, textarea', $('#modal-body'));
        if (first) first.focus();
    },

    values() {
        const out = {};
        $$('[name]', $('#modal-body')).forEach((f) => {
            out[f.name] = f.type === 'checkbox' ? f.checked : f.value;
        });
        return out;
    },

    error(msg) {
        const e = $('#modal-error');
        e.textContent = msg;
        e.hidden = false;
    },

    close(silent = false) {
        const cb = this.onClose;
        this.onClose = null;
        if (this.el?.open) this.el.close();
        if (!silent && cb) cb();
    },

    async busy(fn) {
        const btns = $$('button', $('#modal-foot'));
        btns.forEach((b) => (b.disabled = true));
        try {
            await fn();
        } catch (e) {
            this.error(e.message);
        } finally {
            btns.forEach((b) => (b.disabled = false));
        }
    },
};

function initModal() {
    const form = $('#modal-form');
    form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (e.submitter?.value === 'cancel') return modal.close();
        const invalid = $$('[required]', form).find((f) => !f.value.trim());
        if (invalid) {
            modal.error('Vyplňte povinná pole.');
            invalid.focus();
            return;
        }
        modal.busy(() => modal.onSubmit(modal.values()));
    });
    form.addEventListener('click', (e) => {
        const act = e.target.closest('[data-act]')?.dataset.act;
        if (act === 'cancel') modal.close();
        if (act === 'delete') modal.busy(() => modal.onDelete());
    });
    $('#modal').addEventListener('cancel', (e) => {
        e.preventDefault();
        modal.close();
    });
}

/* ------------------------------------------------------------ formuláře */

function field(label, input, { full = false, required = false, help = '' } = {}) {
    return `<label class="field${full ? ' full' : ''}"><span>${esc(label)}${required ? ' <em>*</em>' : ''}</span>${input}${help ? `<small>${help}</small>` : ''}</label>`;
}
function check(name, label, checked) {
    return `<label class="check"><input type="checkbox" name="${name}" ${checked ? 'checked' : ''}> ${esc(label)}</label>`;
}

async function openConcert(c = {}) {
    const clubs = await loadClubs();
    const id = Number(c.id) || 0;
    const options = clubs
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name, 'cs'))
        .map((k) => `<option value="${k.id}" ${String(k.id) === String(c.club_id) ? 'selected' : ''}>${esc(k.name)} — ${esc(k.city)}</option>`)
        .join('');

    modal.open({
        title: id ? 'Upravit koncert' : 'Nový koncert',
        body: `<div class="fields">
            ${field('Datum a čas', `<input type="datetime-local" name="starts_at" required value="${esc(toLocalInput(c.starts_at))}">`, { required: true })}
            ${field('Hledat klub', `<input type="search" id="club-filter" placeholder="název nebo město…">`)}
            ${field('Klub', `<div class="club-pick"><select name="club_id" required size="1"><option value="">— vyberte —</option>${options}</select>
                <button type="button" class="btn btn-ghost btn-sm" id="new-club">+ Nový</button></div>`, { full: true, required: true })}
            ${field('Poznámka (zobrazí se na webu)', `<input name="note" maxlength="250" value="${esc(c.note)}">`, { full: true })}
            <div class="field full"><span>Stav</span><div class="checks">
                ${check('is_canceled', 'Zrušeno', +c.is_canceled)}
            </div></div>
        </div>`,
        onSubmit: async (v) => {
            await api('concert_save', { ...v, id });
            modal.close(true);
            invalidate();
            toast(id ? 'Koncert uložen.' : 'Koncert přidán.');
            render();
        },
        onDelete: id
            ? async () => {
                  if (!confirm('Opravdu smazat tento koncert? Nejde to vrátit.\n\nPokud se jen nekoná, raději zaškrtněte „Zrušeno“.')) return;
                  await api('concert_delete', { id });
                  modal.close(true);
                  invalidate();
                  toast('Koncert smazán.');
                  render();
              }
            : null,
    });

    // Filtrování výběru klubu přestavěním seznamu (skryté <option> Safari ignoruje)
    const sel = $('[name=club_id]', $('#modal-body'));
    const placeholder = sel.options[0];
    const allOpts = $$('option', sel).filter((o) => o.value);
    $('#club-filter').addEventListener('input', (e) => {
        const q = norm(e.target.value);
        const cur = sel.value;
        const hits = allOpts.filter((o) => !q || norm(o.textContent).includes(q));
        const keep = allOpts.find((o) => o.value === cur);
        sel.replaceChildren(placeholder, ...hits, ...(keep && !hits.includes(keep) ? [keep] : []));
        sel.value = q && hits.length && (!cur || !hits.includes(keep)) ? hits[0].value : cur;
    });
    $('#new-club').addEventListener('click', () => {
        const draft = { ...c, ...modal.values(), id };
        draft.starts_at = draft.starts_at ? draft.starts_at.replace('T', ' ') + ':00' : '';
        modal.close(true);
        openClub({}, {
            afterSave: (newId) => openConcert({ ...draft, club_id: newId }),
            onCancel: () => openConcert(draft),
        });
    });
}

function openClub(k = {}, { afterSave, onCancel } = {}) {
    const id = Number(k.id) || 0;
    const active = id ? +k.is_active : 1; // nový klub je aktivní
    const map = mapUrl(k.gps);

    modal.open({
        title: id ? 'Upravit klub' : 'Nový klub',
        body: `<div class="fields">
            ${field('Název', `<input name="name" required maxlength="250" value="${esc(k.name)}">`, { full: true, required: true })}
            ${field('Město', `<input name="city" required maxlength="250" value="${esc(k.city)}">`, { required: true })}
            ${field('Ulice', `<input name="street" maxlength="250" value="${esc(k.street)}">`)}
            ${field('Web', `<input name="website" maxlength="250" placeholder="https://" value="${esc(k.website)}">`)}
            ${field('GPS souřadnice', `<input name="gps" maxlength="250" placeholder="49.7461, 13.3771" value="${esc(k.gps)}">`, {
                help: map ? `<a href="${esc(map)}" target="_blank" rel="noopener">Otevřít na Mapy.cz</a>` : '',
            })}
            <div class="field full"><span>Příznaky</span><div class="checks">
                ${check('is_active', 'Aktivní (spolupracujeme)', active)}
                ${check('is_festival', 'Festival', +k.is_festival)}
            </div></div>
        </div>`,
        onSubmit: async (v) => {
            const res = await api('club_save', { ...v, id });
            modal.close(true);
            invalidate();
            toast(id ? 'Klub uložen.' : 'Klub přidán.');
            if (afterSave) {
                await loadClubs(true);
                afterSave(res.id);
            } else render();
        },
        onDelete: id
            ? async () => {
                  if (!confirm(`Smazat klub „${k.name}“?`)) return;
                  await api('club_delete', { id });
                  modal.close(true);
                  invalidate();
                  toast('Klub smazán.');
                  render();
              }
            : null,
        onClose: onCancel,
    });
}

/* ------------------------------------------------------------ pohledy */

const views = {
    async prehled(root) {
        const d = await api('dashboard');
        const year = new Date().getFullYear();
        const max = Math.max(1, ...d.perYear.map((r) => +r.count));

        root.innerHTML = `
            <div class="page-head"><div><h1>Přehled</h1><span class="rule"></span></div>
                <div class="toolbar">
                    <button class="btn btn-ghost" data-new="club">+ Klub</button>
                    <button class="btn btn-rust" data-new="concert">+ Koncert</button>
                </div></div>
            <div class="stats">
                <div class="stat accent"><b>${d.counts.upcoming}</b><span>Nadcházejících koncertů</span></div>
                <div class="stat"><b>${d.counts.thisYear}</b><span>Odehráno v roce ${year}</span></div>
                <div class="stat"><b>${d.counts.total}</b><span>Odehráno celkem</span></div>
                <div class="stat"><b>${d.counts.clubs}</b><span>Aktivních klubů</span></div>
            </div>
            <section class="paper">
                    <h2>Nadcházející koncerty</h2>
                    ${d.upcoming.length ? `<ul class="list">${d.upcoming.map((c) => `
                        <li class="clickable" data-concert="${c.id}">
                            <span class="date">${fmtDate(c.starts_at, false)}<small>${esc(DAYS[parseDate(c.starts_at)?.getDay()] || '')} ${esc(c.starts_at.slice(11, 16))}</small></span>
                            <span class="main"><b>${esc(c.name)}</b><span>${esc(c.city)}${c.note ? ' · ' + esc(c.note) : ''}</span></span>
                            ${+c.is_canceled ? '<span class="tag tag-faded">Zrušeno</span>' : ''}
                        </li>`).join('')}</ul>` : '<p class="empty">Žádný koncert v kalendáři. Je čas obvolat kluby.</p>'}
            </section>
            <section class="paper gap-top">
                <h2>Koncerty po letech</h2>
                <div class="bars">${d.perYear.map((r) => `
                    <div class="bar ${+r.year === year ? 'now' : ''}" title="${r.year}: ${r.count}">
                        <i data-n="${r.count}" data-h="${(r.count / max) * 100}"></i><small>${r.year}</small>
                    </div>`).join('')}</div>
            </section>`;
        // výšky přes CSSOM — CSP nepovoluje inline style atributy
        $$('.bars i', root).forEach((i) => (i.style.height = `${i.dataset.h}%`));

        root.onclick = async (e) => {
            const c = e.target.closest('[data-concert]');
            const n = e.target.closest('[data-new]');
            if (c) {
                const all = await loadConcerts();
                openConcert(all.find((x) => String(x.id) === c.dataset.concert));
            } else if (n) {
                n.dataset.new === 'club' ? openClub() : openConcert();
            }
        };
    },

    async koncerty(root) {
        const all = await loadConcerts();
        const f = state.concertFilter;
        const years = [...new Set(all.map((c) => c.starts_at.slice(0, 4)))].filter((y) => y > '2000').sort().reverse();
        const nUp = all.filter((c) => isFuture(c.starts_at)).length;

        root.innerHTML = `
            <div class="page-head"><div><h1>Koncerty</h1><span class="rule"></span></div>
                <button class="btn btn-rust" id="add">+ Nový koncert</button></div>
            <section class="paper">
                <div class="toolbar">
                    <div class="chips" id="when">
                        <button class="chip" data-v="upcoming" aria-pressed="${f.when === 'upcoming'}">Nadcházející<span class="n">${nUp}</span></button>
                        <button class="chip" data-v="past" aria-pressed="${f.when === 'past'}">Odehrané<span class="n">${all.length - nUp}</span></button>
                        <button class="chip" data-v="all" aria-pressed="${f.when === 'all'}">Vše</button>
                    </div>
                    <select id="year" aria-label="Rok"><option value="">Všechny roky</option>${years.map((y) => `<option ${y === f.year ? 'selected' : ''}>${y}</option>`).join('')}</select>
                    <div class="grow"><input class="search" id="q" type="search" placeholder="Hledat klub, město, poznámku…" value="${esc(f.q)}"></div>
                </div>
                <div class="table-wrap"><table>
                    <thead><tr><th>Datum</th><th>Klub</th><th class="hide-sm">Poznámka</th><th></th></tr></thead>
                    <tbody id="rows"></tbody>
                </table><div class="table-foot" id="foot"></div></div>
            </section>`;

        const draw = () => {
            const q = norm(f.q);
            let list = all.filter((c) => {
                if (f.when === 'upcoming' && !isFuture(c.starts_at)) return false;
                if (f.when === 'past' && isFuture(c.starts_at)) return false;
                if (f.year && !c.starts_at.startsWith(f.year)) return false;
                return !q || norm(`${c.name} ${c.city} ${c.note}`).includes(q);
            });
            if (f.when === 'upcoming') list = list.slice().reverse();
            $('#rows').innerHTML = list.length
                ? list.map((c) => `
                <tr class="clickable ${+c.is_canceled ? 'muted' : ''}" data-id="${c.id}">
                    <td class="t-date">${fmtDate(c.starts_at)}</td>
                    <td><span class="t-name">${esc(c.name || '(smazaný klub)')}</span><span class="t-sub">${esc(c.city)}</span></td>
                    <td class="t-note hide-sm">${esc(c.note)}</td>
                    <td class="t-actions">
                        ${+c.is_canceled ? '<span class="tag tag-faded">Zrušeno</span>' : ''}
                    </td>
                </tr>`).join('')
                : '<tr><td colspan="4" class="empty">Nic nenalezeno.</td></tr>';
            $('#foot').textContent = `${list.length} z ${all.length} koncertů`;
        };
        draw();

        $('#when').onclick = (e) => {
            const b = e.target.closest('[data-v]');
            if (!b) return;
            f.when = b.dataset.v;
            $$('.chip', $('#when')).forEach((x) => x.setAttribute('aria-pressed', x === b));
            draw();
        };
        $('#year').onchange = (e) => {
            f.year = e.target.value;
            if (f.year && f.when === 'upcoming') {
                f.when = 'all';
                $$('.chip', $('#when')).forEach((x) => x.setAttribute('aria-pressed', x.dataset.v === 'all'));
            }
            draw();
        };
        $('#q').oninput = (e) => {
            f.q = e.target.value;
            draw();
        };
        $('#add').onclick = () => openConcert();
        $('#rows').onclick = (e) => {
            if (e.target.closest('[data-stop]')) return;
            const tr = e.target.closest('tr[data-id]');
            if (tr) openConcert(all.find((c) => String(c.id) === tr.dataset.id));
        };
    },

    async kluby(root) {
        const all = await loadClubs();
        const f = state.clubFilter;
        const ACTIVE = { yes: 'Aktivní', no: 'Neaktivní', '': 'Vše' };
        const matches = (k, v) => !v || (v === 'yes') === !!+k.is_active;
        const count = (v) => all.filter((k) => matches(k, v)).length;

        root.innerHTML = `
            <div class="page-head"><div><h1>Kluby</h1><span class="rule"></span></div>
                <div class="page-actions"><button class="btn btn-ghost" id="match">Propojit s bookingem</button><button class="btn btn-rust" id="add">+ Nový klub</button></div></div>
            <section class="paper">
                <div class="toolbar">
                    <div class="chips" id="active">
                        ${Object.entries(ACTIVE).map(([v, label]) => `<button class="chip" data-v="${v}" aria-pressed="${f.active === v}">${label}<span class="n">${count(v)}</span></button>`).join('')}
                    </div>
                    <label class="check"><input type="checkbox" id="fest" ${f.is_festival ? 'checked' : ''}> Jen festivaly</label>
                    <div class="grow"><input class="search" id="q" type="search" placeholder="Hledat název, město, ulici…" value="${esc(f.q)}"></div>
                </div>
                <div class="table-wrap"><table>
                    <thead><tr>
                        <th data-sort="name">Klub</th>
                        <th data-sort="is_active">Aktivní</th>
                        <th data-sort="concert_count" class="num">Koncertů</th>
                        <th data-sort="last_concert" class="hide-sm">Naposledy</th>
                        <th data-sort="next_concert" class="hide-sm">Příště</th>
                        <th class="hide-sm">Odkazy</th>
                    </tr></thead>
                    <tbody id="rows"></tbody>
                </table><div class="table-foot" id="foot"></div></div>
            </section>`;

        const draw = () => {
            const q = norm(f.q);
            const list = all
                .filter((k) => matches(k, f.active) && (!f.is_festival || +k.is_festival))
                .filter((k) => !q || norm(`${k.name} ${k.city} ${k.street}`).includes(q))
                .sort((a, b) => {
                    const key = f.sort;
                    let r;
                    if (key === 'concert_count' || key === 'is_active') r = a[key] - b[key];
                    else if (key === 'name') r = a.name.localeCompare(b.name, 'cs');
                    else r = String(a[key] || '').localeCompare(String(b[key] || ''));
                    return f.asc ? r : -r;
                });
            $$('th[data-sort]', root).forEach((th) => {
                th.classList.toggle('sorted', th.dataset.sort === f.sort);
                th.classList.toggle('asc', f.asc);
            });
            $('#rows').innerHTML = list.length
                ? list.map((k) => {
                      const map = mapUrl(k.gps);
                      const www = safeUrl(k.website);
                      return `<tr class="clickable ${+k.is_active ? '' : 'muted'}" data-id="${k.id}">
                    <td><span class="t-name">${esc(k.name)}</span> ${+k.is_festival ? '<span class="tag tag-line">Festival</span>' : ''}
                        <span class="t-sub">${esc([k.street, k.city].filter(Boolean).join(', '))}</span></td>
                    <td data-stop><label class="check"><input type="checkbox" class="active-toggle" ${+k.is_active ? 'checked' : ''} aria-label="Aktivní"></label></td>
                    <td class="num">${k.concert_count}</td>
                    <td class="t-date hide-sm">${k.last_concert ? fmtDate(k.last_concert, false) : '—'}</td>
                    <td class="t-date hide-sm">${k.next_concert ? fmtDate(k.next_concert, false) : '—'}</td>
                    <td class="hide-sm" data-stop>
                        ${www ? `<a class="tag tag-line" href="${esc(www)}" target="_blank" rel="noopener">Web ↗</a>` : ''}
                        ${map ? `<a class="tag tag-line" href="${esc(map)}" target="_blank" rel="noopener">Mapa ↗</a>` : '<span class="tag tag-faded" title="Chybí GPS souřadnice">Bez GPS</span>'}
                    </td>
                </tr>`;
                  }).join('')
                : '<tr><td colspan="6" class="empty">Nic nenalezeno.</td></tr>';
            $('#foot').textContent = `${list.length} z ${all.length} klubů`;
        };
        draw();

        $('#active').onclick = (e) => {
            const b = e.target.closest('[data-v]');
            if (!b) return;
            f.active = b.dataset.v;
            $$('.chip', $('#active')).forEach((x) => x.setAttribute('aria-pressed', x === b));
            draw();
        };
        $('#fest').onchange = (e) => {
            f.is_festival = e.target.checked;
            draw();
        };
        $('#q').oninput = (e) => {
            f.q = e.target.value;
            draw();
        };
        $('thead', root).onclick = (e) => {
            const th = e.target.closest('th[data-sort]');
            if (!th) return;
            if (f.sort === th.dataset.sort) f.asc = !f.asc;
            else {
                f.sort = th.dataset.sort;
                f.asc = th.dataset.sort === 'name';
            }
            draw();
        };
        $('#add').onclick = () => openClub();
        $('#match').onclick = () =>
            loadBooking()
                .then(() => window.RRBooking.openMatcher())
                .catch((e) => toast(e.message, 'error'));
        $('#rows').onclick = (e) => {
            if (e.target.closest('[data-stop]')) return;
            const tr = e.target.closest('tr[data-id]');
            if (tr) openClub(all.find((k) => String(k.id) === tr.dataset.id));
        };
        $('#rows').onchange = async (e) => {
            const box = e.target.closest('.active-toggle');
            if (!box) return;
            const tr = box.closest('tr');
            const club = all.find((k) => String(k.id) === tr.dataset.id);
            try {
                await api('club_active', { id: club.id, is_active: box.checked });
                club.is_active = box.checked ? 1 : 0;
                tr.classList.toggle('muted', !box.checked);
                toast(`${club.name}: ${box.checked ? 'aktivní' : 'neaktivní'}`);
                $$('.chip', $('#active')).forEach((chip) => ($('.n', chip).textContent = count(chip.dataset.v)));
            } catch (err) {
                box.checked = !box.checked;
                toast(err.message, 'error');
            }
        };
    },

    async uzivatele(root) {
        const { users } = await api('users');
        root.innerHTML = `
            <div class="page-head"><div><h1>Uživatelé</h1><span class="rule"></span></div></div>
            <div class="grid grid-2">
                <section class="paper">
                    <h2>Kdo má přístup</h2>
                    <div class="table-wrap"><table>
                        <thead><tr><th>Jméno</th><th>Naposledy přihlášen</th><th></th></tr></thead>
                        <tbody>${users.map((u) => `<tr>
                            <td class="t-name">${esc(u.username)}${+u.id === state.user.id ? ' <span class="tag tag-rust">vy</span>' : ''}</td>
                            <td class="t-date">${u.last_login_at ? fmtDate(u.last_login_at) : '—'}</td>
                            <td class="t-actions">${+u.id === state.user.id ? '' : `<button class="btn btn-danger btn-sm" data-del="${u.id}" data-name="${esc(u.username)}">Odebrat</button>`}</td>
                        </tr>`).join('')}</tbody>
                    </table></div>
                </section>
                <div>
                    <section class="paper">
                        <h2>Přidat uživatele</h2>
                        <form id="add-user" class="fields" autocomplete="off">
                            ${field('Jméno', '<input name="username" required pattern="[A-Za-z0-9._\\-]{3,64}" autocomplete="off">', { required: true })}
                            ${field('Heslo', '<input name="password" type="password" required minlength="10" autocomplete="new-password">', { required: true, help: 'Alespoň 10 znaků. Heslo předejte bezpečně.' })}
                            <div class="field full"><button class="btn btn-dark" type="submit">Přidat</button></div>
                        </form>
                    </section>
                    <section class="paper">
                        <h2>Změnit moje heslo</h2>
                        <form id="pw" class="fields">
                            <input type="text" name="username" autocomplete="username" value="${esc(state.user.username)}" hidden>
                            ${field('Současné heslo', '<input name="current" type="password" required autocomplete="current-password">', { full: true })}
                            ${field('Nové heslo', '<input name="password" type="password" required minlength="10" autocomplete="new-password">')}
                            ${field('Nové heslo znovu', '<input name="password2" type="password" required minlength="10" autocomplete="new-password">')}
                            <div class="field full"><button class="btn btn-dark" type="submit">Změnit heslo</button>
                            <small>Ostatní přihlášení tohoto účtu se tím odhlásí.</small></div>
                        </form>
                    </section>
                </div>
            </div>`;

        $('#add-user').onsubmit = async (e) => {
            e.preventDefault();
            const fd = Object.fromEntries(new FormData(e.target));
            try {
                await api('user_create', fd);
                toast(`Uživatel ${fd.username} přidán.`);
                render();
            } catch (err) {
                toast(err.message, 'error');
            }
        };
        $('#pw').onsubmit = async (e) => {
            e.preventDefault();
            const fd = Object.fromEntries(new FormData(e.target));
            if (fd.password !== fd.password2) return toast('Nová hesla se neshodují.', 'error');
            try {
                await api('password', { current: fd.current, password: fd.password });
                e.target.reset();
                toast('Heslo změněno.');
            } catch (err) {
                toast(err.message, 'error');
            }
        };
        root.onclick = async (e) => {
            const b = e.target.closest('[data-del]');
            if (!b || !confirm(`Odebrat přístup uživateli ${b.dataset.name}?`)) return;
            try {
                await api('user_delete', { id: +b.dataset.del });
                toast('Uživatel odebrán.');
                render();
            } catch (err) {
                toast(err.message, 'error');
            }
        };
    },
};

/* ------------------------------------------------------------ booking (líně) */

let bookingLoad = null;
/** booking.js, booking.css a Leaflet se načtou až při prvním otevření bookingu. */
function loadBooking() {
    if (window.RRBooking) return Promise.resolve();
    if (bookingLoad) return bookingLoad;
    const { vBookingJs = '', vBookingCss = '' } = document.body.dataset; // md5 z index.php
    const css = (href) => document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href }));
    const js = (src) =>
        new Promise((resolve, reject) => {
            const s = Object.assign(document.createElement('script'), { src });
            s.onload = resolve;
            s.onerror = () => reject(new Error(`Nepodařilo se načíst ${src}`));
            document.head.append(s);
        });
    css('vendor/leaflet/leaflet.css');
    css(`booking.css?${vBookingCss}`);
    bookingLoad = js('vendor/leaflet/leaflet.js')
        .then(() => js(`booking.js?${vBookingJs}`))
        .catch((e) => {
            bookingLoad = null;
            throw e;
        });
    return bookingLoad;
}

views.booking = async (root) => {
    await loadBooking();
    return window.RRBooking.mount(root);
};
views.booking.full = true;
views.booking.onRoute = () => window.RRBooking?.onRoute();

views.messaging = async (root) => {
    await loadBooking();
    return window.RRBooking.mountMessaging(root);
};

/* ------------------------------------------------------------ router + boot */

async function render() {
    if (!state.user) return;
    const name = location.hash.replace(/^#\/?/, '').split('/')[0] || 'prehled';
    if (name === 'emaily') return location.replace('#/messaging'); // dřívější název stránky
    const view = views[name] ? name : 'prehled';
    // Pohled s vlastním routováním (booking: #/booking/club/…) se při změně hashe nepřekresluje celý.
    if (view === state.view && views[view].onRoute) return views[view].onRoute();
    if (state.cleanup) {
        try {
            state.cleanup();
        } catch {
            /* úklid předchozího pohledu nesmí zastavit nový */
        }
        state.cleanup = null;
    }
    state.view = view;
    $$('#nav a').forEach((a) => a.classList.toggle('active', a.dataset.view === view));
    const root = $('#view');
    root.onclick = null;
    root.classList.toggle('content-full', !!views[view].full);
    if (!root.children.length || views[view].full) root.innerHTML = '<p class="loading">Načítám…</p>';
    try {
        const cleanup = await views[view](root);
        if (typeof cleanup === 'function') state.cleanup = cleanup;
    } catch (e) {
        root.innerHTML = `<p class="loading">Nepodařilo se načíst: ${esc(e.message)}</p>`;
    }
}

function showLogin() {
    state.user = null;
    if (state.cleanup) {
        try {
            state.cleanup();
        } catch {
            /* nic */
        }
        state.cleanup = null;
    }
    state.view = null;
    invalidate();
    modal.close(true);
    $('#app').hidden = true;
    $('#login').hidden = false;
    $('#view').innerHTML = '';
    $('[name=username]', $('#login-form')).focus();
}

function showApp() {
    $('#login').hidden = true;
    $('#app').hidden = false;
    $('#who-name').textContent = state.user.username;
    render();
}

async function boot() {
    try {
        const d = await api('me');
        state.user = d.user;
    } catch {
        state.user = null;
    }
    state.user ? showApp() : showLogin();
}

document.addEventListener('DOMContentLoaded', () => {
    initModal();

    $('#login-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const form = e.target;
        const btn = $('button', form);
        const err = $('#login-error');
        btn.disabled = true;
        err.hidden = true;
        try {
            const fd = Object.fromEntries(new FormData(form));
            const d = await api('login', fd);
            state.user = d.user;
            form.reset();
            showApp();
        } catch (ex) {
            err.textContent = ex.message;
            err.hidden = false;
            $('[name=password]', form).select();
        } finally {
            btn.disabled = false;
        }
    });

    $('#logout').addEventListener('click', async () => {
        await api('logout', {}).catch(() => {});
        location.hash = '';
        showLogin();
    });

    window.addEventListener('hashchange', render);
    boot();
});
