const db = supabase.createClient(CFG.url, CFG.key);
const $ = s => document.querySelector(s), app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const run = async q => { const { data, error } = await q; if (error) throw error; return data; };
const fail = e => alert(e.message || e);
const go = p => { history.pushState({}, '', p); route(); };
const logo = p => p ? db.storage.from('logos').getPublicUrl(p).data.publicUrl : '';
const fmt = d => new Date(d).toLocaleDateString('pt-BR');
const iso = d => d.toISOString().slice(0, 10);
const addDays = (s, n) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const monday = (s = new Date().toLocaleDateString('sv')) => addDays(s, -((new Date(s + 'T12:00:00Z').getUTCDay() + 6) % 7));
const hm = t => t ? t.slice(0, 5) : '';
let me = null, admin = false, recovering = /type=(invite|recovery)/.test(location.hash) || location.pathname === '/nova-senha';
let linkError = /error(_code)?=/.test(location.hash);

function header(b, links, mural) {
  $('#top').className = mural && b?.logo_path ? 'mural' : b ? '' : 'brand';
  // cor clara é escurecida para manter o texto dos botões legível
  let c = b?.color || '#0c3c84', rgb = c.slice(1).match(/../g).map(x => parseInt(x, 16));
  if (.299 * rgb[0] + .587 * rgb[1] + .114 * rgb[2] > 140) c = `color-mix(in srgb, ${c} 65%, black)`;
  document.documentElement.style.setProperty('--c', c);
  $('#top').innerHTML = (b?.logo_path ? `<img src="${esc(logo(b.logo_path))}" alt="${esc(b.name)}">` : '') + (mural && b?.logo_path ? '' : `<strong>${esc(b?.name || 'Avisos Board')}</strong>`) +
    (links || []).map(([p, t]) => `<button class="alt" data-go="${p}">${t}</button>`).join('') +
    (me ? '<button class="alt" id="pw">Alterar senha</button><button class="alt" id="out">Sair</button>' : '');
  document.querySelectorAll('[data-go]').forEach(e => e.onclick = () => go(e.dataset.go));
  if ($('#pw')) $('#pw').onclick = newPassword;
  if ($('#out')) $('#out').onclick = async () => { await db.auth.signOut(); me = null; go('/login'); };
}

// Formulário genérico: campos = [nome, rótulo, tipo, opções]
function form(el, fields, val, label, submit, cancel) {
  el.innerHTML = '<form>' + fields.map(([n, l, t = 'text', o]) => {
    const v = val[n] ?? '', a = `name="${n}"`;
    const input = t === 'select' ? `<select ${a}>${o.map(([k, x]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`
      : t === 'textarea' ? `<textarea ${a} rows="5" required>${esc(v)}</textarea>`
      : t === 'checkbox' ? `<input type="checkbox" ${a} ${v ? 'checked' : ''}>`
      : `<input type="${t}" ${a} ${t === 'file' ? 'accept="image/png,image/jpeg,image/webp"' : `value="${esc(v)}"`} ${o === 'req' ? 'required' : ''}>`;
    return `<label class="${t === 'textarea' ? 'full' : ''}">${l}${input}</label>`;
  }).join('') + `<button>${label}</button>${cancel ? '<button type="button" class="alt">Cancelar</button>' : ''}</form>`;
  const f = el.firstChild;
  f.onsubmit = async e => { e.preventDefault(); try { await submit(Object.fromEntries(new FormData(f)), f); } catch (x) { fail(x); } };
  if (cancel) f.querySelector('.alt').onclick = cancel;
  return f;
}
function table(el, head, rows, actions = []) {
  el.innerHTML = `<div class="scroll"><table><tr>${head.map(h => `<th>${h[0]}</th>`).join('')}<th></th></tr>${rows.map((r, i) =>
    `<tr>${head.map(h => `<td>${h[2] ? h[2](r) : ''}${esc(h[1](r))}</td>`).join('')}<td>${actions.map(([t], j) => `<button class="alt" data-i="${i}" data-a="${j}">${t}</button>`).join(' ')}</td></tr>`).join('')}</table></div>${rows.length ? '' : '<p>Nada cadastrado ainda.</p>'}`;
  el.querySelectorAll('[data-a]').forEach(b => b.onclick = async () => { try { await actions[b.dataset.a][1](rows[b.dataset.i], b); } catch (x) { fail(x); } });
}
const card = n => `<article class="${n.important ? 'imp' : ''}"><h2>${esc(n.title)}</h2><small>${n.important ? 'Importante, ' : ''}${fmt(n.publish_at)}</small><p class="txt">${esc(n.body)}</p>${/^https?:\/\//i.test(n.link || '') ? `<a href="${esc(n.link)}" target="_blank" rel="noopener noreferrer">${esc(n.link)}</a>` : ''}</article>`;

function login() {
  header(null); app.innerHTML = '<div class="hero"><div class="box"><h1>Entrar</h1><div id="f"></div><button class="alt" id="forgot">Esqueci ou quero criar minha senha</button></div><aside><h2>Avisos Board</h2><p>Os comunicados da empresa e a sua escala de trabalho em um só lugar.</p></aside></div>';
  const f = form($('#f'), [['email', 'E-mail', 'email', 'req'], ['password', 'Senha', 'password', 'req']], {}, 'Entrar', async v => {
    await run(db.auth.signInWithPassword(v)); await session();
    const next = sessionStorage.next; delete sessionStorage.next; go(next || (admin ? '/admin' : '/escala'));
  });
  $('#forgot').onclick = async () => { try { await run(db.auth.resetPasswordForEmail(f.email.value, { redirectTo: location.origin + '/nova-senha' })); alert('Se a conta existir, você receberá um e-mail.'); } catch (x) { fail(x); } };
}
function newPassword() {
  header(null); app.innerHTML = '<div class="box"><h1>Definir senha</h1><div id="f"></div></div>';
  const f = form($('#f'), [['email', 'E-mail', 'email'], ['password', 'Nova senha (mínimo 8 caracteres)', 'password', 'req'], ['again', 'Repita a nova senha', 'password', 'req']], { email: me.email }, 'Salvar senha', async v => {
    if (v.password.length < 8) throw Error('Use ao menos 8 caracteres.');
    if (v.password !== v.again) throw Error('As senhas não são iguais.');
    await run(db.auth.updateUser({ password: v.password, data: { trocar_senha: false } }));
    await db.auth.signOut(); me = null; admin = false; recovering = false;
    alert('Senha salva. Entre com a nova senha.'); go('/login');
  });
  f.email.readOnly = true;
}

async function mural(slug) {
  const b = (await run(db.rpc('branding', { p_slug: slug })))[0];
  if (!b) { header(null); app.innerHTML = '<h1>Empresa não encontrada</h1>'; return; }
  if (!me) { sessionStorage.next = '/' + slug; login(); header(b, [], true); return; }
  header(b, [admin ? ['/admin', 'Painel'] : ['/escala', 'Minha Escala']], true);
  const c = (await run(db.from('companies').select('id').eq('slug', slug)))[0];
  if (!c) { app.innerHTML = '<p>Sua conta não tem acesso a este mural.</p>'; return; }
  const list = await run(db.from('notices').select().or(`company_id.is.null,company_id.eq.${c.id}`)
    .lte('publish_at', new Date().toISOString()).or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`).order('publish_at', { ascending: false }).limit(100));
  app.innerHTML = '<h1>Mural de comunicados</h1>' + (list.map(card).join('') || '<p>Nenhum aviso no momento.</p>');
}

async function month(el, empId, ref) {
  const first = ref.slice(0, 7) + '-01', d0 = new Date(first + 'T12:00:00Z');
  const total = new Date(Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() + 1, 0)).getUTCDate(), last = addDays(first, total - 1);
  const rows = await run(db.from('shifts').select().eq('employee_id', empId).gte('day', first).lte('day', last));
  const title = d0.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const days = Array.from({ length: total }, (_, i) => {
    const d = addDays(first, i), s = rows.find(r => r.day === d);
    const txt = !s ? '' : s.is_off ? '<b>Folga</b>' : `<b>${hm(s.start_time)}<br>${hm(s.end_time)}</b>${s.break_start ? `<small>Int. ${hm(s.break_start)} - ${hm(s.break_end)}</small>` : ''}`;
    return `<div class="cell ${s ? (s.is_off ? 'folga' : 'trab') : ''}"><span>${i + 1}</span>${txt}${s?.note ? `<small>${esc(s.note)}</small>` : ''}</div>`;
  });
  el.innerHTML = `<div class="cal-top"><button class="alt" data-m="-1" aria-label="Mês anterior">‹</button><strong>${title[0].toUpperCase() + title.slice(1)}</strong><button class="alt" data-m="1" aria-label="Próximo mês">›</button></div>
    <div class="month">${['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map(n => `<div class="dow">${n}</div>`).join('')}${'<div></div>'.repeat((d0.getUTCDay() + 6) % 7)}${days.join('')}</div>
    <p class="legend"><i class="trab"></i>Trabalho <i class="folga"></i>Folga <i></i>Sem escala</p>`;
  el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
    const n = new Date(Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() + Number(b.dataset.m), 1));
    month(el, empId, iso(n)).catch(fail);
  });
}
const today = () => new Date().toLocaleDateString('sv');
async function myArea() {
  const id = await run(db.rpc('my_employee'));
  if (!id) { header(null, admin ? [['/admin', 'Painel']] : []); app.innerHTML = '<p>Não há cadastro de funcionário ativo para esta conta.</p>'; return; }
  const e = await run(db.from('employees').select('*,companies(*)').eq('id', id).single());
  header(e.companies, [['/' + e.companies.slug, 'Mural']]);
  app.innerHTML = `<h1>Minha Escala</h1><p>${esc(e.name)}, matrícula ${esc(e.code)}<br>${esc(e.email)}</p><div id="w"></div>`;
  await month($('#w'), id, today());
}

const tabs = { Dashboard: dash, Avisos: notices, Empresas: companies, 'Funcionários': employees, 'Importar escala': importer, Escalas: schedules, Administradores: admins };
let tab = 'Dashboard';
async function panel() {
  header(null);
  app.innerHTML = `<nav>${Object.keys(tabs).map(t => `<button class="${t === tab ? 'on' : ''}">${t}</button>`).join('')}</nav><div id="v"></div>`;
  app.querySelectorAll('nav button').forEach(b => b.onclick = () => { tab = b.textContent; panel().catch(fail); });
  await tabs[tab]($('#v'));
}
const allCompanies = () => run(db.from('companies').select().order('name'));
const reload = () => panel();
const remove = (t, r) => async () => { if (confirm('Excluir definitivamente?')) { await run(db.from(t).delete().eq('id', r.id)); await reload(); } };
const save = (t, id, v) => run(id ? db.from(t).update(v).eq('id', id) : db.from(t).insert(v));

async function dash(el) {
  const counts = await Promise.all([['companies', 'Empresas'], ['notices', 'Avisos'], ['employees', 'Funcionários'], ['imports', 'Importações']].map(async ([t, l]) => {
    const { count, error } = await db.from(t).select('*', { count: 'exact', head: true }); if (error) throw error; return `<article><h2>${count}</h2>${l}</article>`;
  }));
  el.innerHTML = `<div class="week">${counts.join('')}</div>`;
}
async function companies(el) {
  const list = await allCompanies();
  el.innerHTML = '<div id="f"></div><div id="t"></div>';
  const edit = (r = {}) => form($('#f'), [['name', 'Nome', 'text', 'req'], ['cnpj', 'CNPJ'], ['slug', 'Endereço (slug)', 'text', 'req'], ['color', 'Cor', 'color'], ['logo', 'Logotipo (até 2 MB)', 'file']],
    { color: '#0c3c84', ...r }, r.id ? 'Salvar empresa' : 'Cadastrar empresa', async v => {
      const file = v.logo; delete v.logo; v.cnpj = v.cnpj || null; v.slug = v.slug.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9-]/g, '');
      if (file?.size) { v.logo_path = `${crypto.randomUUID()}.${file.type.split('/')[1]}`; await run(db.storage.from('logos').upload(v.logo_path, file)); }
      await save('companies', r.id, v); await reload();
    }, r.id && reload);
  edit();
  table($('#t'), [['Nome', r => r.name, r => r.logo_path ? `<img class="mini" src="${esc(logo(r.logo_path))}" alt="">` : '<span class="mini"></span>'], ['CNPJ', r => r.cnpj], ['Endereço', r => '/' + r.slug], ['Cor', r => r.color]], list,
    [['Editar', edit], ['Mural', r => go('/' + r.slug)], ['Excluir', r => remove('companies', r)()]]);
}
const local = d => d ? new Date(new Date(d) - new Date(d).getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '';
async function notices(el) {
  const cs = await allCompanies(), list = await run(db.from('notices').select().order('publish_at', { ascending: false }).limit(200));
  el.innerHTML = '<div id="f"></div><div id="p"></div><div id="t"></div>';
  const edit = (r = {}) => {
    const f = form($('#f'), [['company_id', 'Destino', 'select', [['', 'Todas as empresas'], ...cs.map(c => [c.id, c.name])]], ['title', 'Título', 'text', 'req'], ['body', 'Mensagem', 'textarea'], ['link', 'Link (https://)', 'url'], ['publish_at', 'Publicar em', 'datetime-local', 'req'], ['expires_at', 'Expira em (opcional)', 'datetime-local'], ['important', 'Importante', 'checkbox']],
      { ...r, publish_at: local(r.publish_at || new Date()), expires_at: local(r.expires_at) }, r.id ? 'Salvar aviso' : 'Publicar aviso', async v => {
        await save('notices', r.id, { ...v, company_id: v.company_id || null, link: v.link || null, important: !!v.important, publish_at: new Date(v.publish_at).toISOString(), expires_at: v.expires_at ? new Date(v.expires_at).toISOString() : null });
        await reload();
      }, r.id && reload);
    const preview = () => { const v = Object.fromEntries(new FormData(f)); $('#p').innerHTML = '<small>Pré-visualização</small>' + card({ ...v, publish_at: v.publish_at || new Date() }); };
    f.oninput = preview; preview();
  };
  edit();
  table($('#t'), [['Título', r => r.title], ['Destino', r => cs.find(c => c.id === r.company_id)?.name || 'Todas'], ['Publicação', r => fmt(r.publish_at)], ['Expira', r => r.expires_at ? fmt(r.expires_at) : '']], list,
    [['Editar', edit], ['Excluir', r => remove('notices', r)()]]);
}
// Lê o relatório "Relação de Empregados - Pessoal": empresa, código, nome e e-mail
function parseStaff(matrix) {
  const clean = v => String(v ?? '').trim();
  const mails = new Set(), out = [];
  let company = '', cols = null;
  matrix.forEach(r => {
    const cells = r.map(clean);
    if (cells.some(c => c.startsWith('Página'))) { company = cells[0]; return; } // cabeçalho de cada empresa
    if (['Código', 'Nome', 'Email'].every(t => cells.includes(t))) { cols = ['Código', 'Nome', 'Email'].map(t => cells.indexOf(t)); return; }
    if (!cols) return;
    const [code, name, mail] = cols.map(i => cells[i] ?? ''), email = mail.toLowerCase();
    if (!/^\d+$/.test(code) || !name) return;
    let error = '';
    if (!/^[^@\s]+@opcaonet\.com\.br$/.test(email)) error = 'sem e-mail @opcaonet.com.br';
    else if (mails.has(email)) error = 'e-mail repetido';
    if (!error) mails.add(email);
    out.push({ company, code, name, email, error });
  });
  if (!out.length) throw Error('Nenhum funcionário encontrado. Confira o modelo da planilha.');
  return out;
}
// O sistema que gera o relatório grava o .xls com o ponteiro da aba errado; aqui ele é corrigido em memória
function readStaff(data) {
  const toRows = wb => XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
  const rows = toRows(XLSX.read(data, { type: 'array' }));
  if (rows.length) return rows;
  const b = Uint8Array.from(XLSX.CFB.find(XLSX.CFB.read(data, { type: 'array' }), 'Workbook').content);
  const view = new DataView(b.buffer);
  let sheet = -1, bound = -1;
  for (let i = 4; i + 8 < b.length && sheet < 0; i++)
    if (view.getUint32(i, true) === 0x00100809 && view.getUint16(i + 4, true) === 0x0600 && view.getUint16(i + 6, true) === 0x10) sheet = i;
  for (let o = 0; o + 4 <= b.length; o += 4 + view.getUint16(o + 2, true))
    if (view.getUint16(o, true) === 0x85) { bound = o; break; }
  if (sheet < 0 || bound < 0) return rows;
  // remove o bloco inválido entre o fim dos dados gerais e o início real da aba
  let end = 0;
  while (end + 4 <= sheet && view.getUint16(end, true) !== 0x0a) end += 4 + view.getUint16(end + 2, true);
  end += 4;
  view.setUint32(bound + 4, end, true);
  const fixed = new Uint8Array(end + b.length - sheet);
  fixed.set(b.subarray(0, end));
  fixed.set(b.subarray(sheet), end);
  return toRows(XLSX.read(fixed, { type: 'array' }));
}
const slugify = v => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function staffImport(el, cs) {
  el.innerHTML = '<h2>Importar planilha de funcionários</h2><div id="sf"></div><div id="sp"></div>';
  const f = form($('#sf'), [['staff', 'Arquivo .xls ou .xlsx', 'file']], {}, 'Pré-visualizar', async v => {
    $('#sp').innerHTML = '';
    if (!/\.xlsx?$/i.test(v.staff.name) || v.staff.size > 2e6) throw Error('Envie um arquivo .xls ou .xlsx de até 2 MB.');
    const rows = parseStaff(readStaff(new Uint8Array(await v.staff.arrayBuffer())));
    const good = rows.filter(r => !r.error), names = [...new Set(good.map(r => r.company))];
    $('#sp').innerHTML = `<p>${good.length} prontos, ${rows.length - good.length} serão ignorados. Escolha o destino de cada empresa da planilha:</p><form>${names.map((n, i) => {
      const found = cs.find(c => slugify(c.name) === slugify(n));
      return `<label>${esc(n)} (${good.filter(r => r.company === n).length})<select name="c${i}"><option value="">Não importar</option><option value="new">Criar empresa com este nome</option>${cs.map(c => `<option value="${c.id}" ${c === found ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>`;
    }).join('')}<button>Confirmar importação</button></form><div id="st"></div>`;
    table($('#st'), [['Empresa', r => r.company], ['Matrícula', r => r.code], ['Nome', r => r.name], ['E-mail', r => r.email], ['Problema', r => r.error]], [...rows].sort((a, b) => !!b.error - !!a.error));
    const map = $('#sp form');
    map.onsubmit = async e => {
      e.preventDefault();
      const button = map.querySelector('button'); button.disabled = true;
      try {
        const data = [];
        for (const [i, n] of names.entries()) {
          let id = map[`c${i}`].value;
          if (!id) continue;
          if (id === 'new') {
            const found = (await allCompanies()).find(c => c.slug === slugify(n));
            id = found ? found.id : (await run(db.from('companies').insert({ name: n, slug: slugify(n) }).select().single())).id;
          }
          good.filter(r => r.company === n).forEach(({ code, name, email }) => data.push({ company_id: id, code, name, email }));
        }
        if (!data.length) throw Error('Escolha ao menos uma empresa.');
        // quem já tem o mesmo e-mail é atualizado, sem duplicar
        await run(db.from('employees').upsert(data, { onConflict: 'email' }));
        alert(`${data.length} funcionários importados.`); await reload();
      } catch (x) { fail(x); button.disabled = false; }
    };
  });
  f.staff.accept = '.xls,.xlsx';
}
async function employees(el) {
  const cs = await allCompanies(), list = await run(db.from('employees').select().order('name'));
  el.innerHTML = '<div id="f"></div><div id="s"></div><h2 id="total"></h2><div id="t"></div>';
  staffImport($('#s'), cs);
  const edit = (r = {}) => { const f = form($('#f'), [['company_id', 'Empresa', 'select', cs.map(c => [c.id, c.name])], ['name', 'Nome', 'text', 'req'], ['email', 'E-mail @opcaonet.com.br', 'email', 'req'], ['code', 'Matrícula', 'text', 'req'], ['active', 'Acesso ativo', 'checkbox']],
    { active: true, ...r }, r.id ? 'Salvar funcionário' : 'Cadastrar funcionário', async v => {
      v.email = v.email.trim().toLowerCase(); v.code = v.code.trim(); v.active = !!v.active;
      await save('employees', r.id, v); await reload();
    }, r.id && reload);
    // a lista acompanha a empresa selecionada no formulário
    f.company_id.onchange = () => show(f.company_id.value);
    show(f.company_id.value);
  };
  const show = id => {
    const mine = list.filter(e => e.company_id === id);
    $('#total').textContent = `${mine.length} funcionário(s) nesta empresa`;
    table($('#t'), [['Nome', r => r.name], ['E-mail', r => r.email], ['Matrícula', r => r.code], ['Empresa', r => cs.find(c => c.id === r.company_id)?.name], ['Acesso', r => r.active ? 'Ativo' : 'Inativo']], mine, [
    ['Editar', r => { edit(r); window.scrollTo(0, 0); }],
    ['Convidar', async r => { const { data } = await db.auth.getSession(); const res = await fetch('/.netlify/functions/invite', { method: 'POST', headers: { authorization: 'Bearer ' + data.session.access_token }, body: JSON.stringify({ email: r.email }) }); alert(await res.text()); }],
    ['Excluir', r => remove('employees', r)()]]);
  };
  edit();
}

const DAYS = ['SEGUNDA', 'TERÇA', 'QUARTA', 'QUINTA', 'SEXTA', 'SÁBADO', 'DOMINGO'];
// Aceita: FOLGA | 08:00-18:00 | 08:00-12:00 13:00-18:00 | outro texto (férias, atestado) como folga com observação
function parseCell(value) {
  const text = String(value ?? '').trim();
  if (!text) return null;
  const none = { start_time: null, end_time: null, break_start: null, break_end: null };
  if (!/\d/.test(text)) return { ...none, is_off: true, note: /^folga$/i.test(text) ? '' : text.slice(0, 300) };
  const re = /(\d{1,2})(?:[:h](\d{2})?)?/gi, t = [...text.matchAll(re)].map(m => [+m[1], +(m[2] || 0)]);
  if (![2, 4].includes(t.length) || t.some(([h, m]) => h > 23 || m > 59)) return { error: true };
  const v = t.map(([h, m]) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
  return { is_off: false, note: '', start_time: v[0], end_time: v[v.length - 1], break_start: v.length === 4 ? v[1] : null, break_end: v.length === 4 ? v[2] : null };
}
// sheets = [{ name, rows }]: coluna A = nome, B a H = segunda a domingo
function parseScale(sheets, emps, companies) {
  const people = [], problems = [];
  sheets.forEach(({ name: sheet, rows }) => rows.slice(1).forEach(r => {
    const name = String(r[0] ?? '').trim(), week = [1, 2, 3, 4, 5, 6, 7].map(i => parseCell(r[i]));
    if (!name || week.every(c => !c)) return; // linha sem preenchimento é ignorada
    let found = emps.filter(e => slugify(e.name) === slugify(name));
    if (found.length > 1) found = found.filter(e => slugify(companies.find(c => c.id === e.company_id)?.name || '').startsWith(slugify(sheet).split('-')[0]));
    const bad = DAYS.filter((_, i) => week[i]?.error);
    if (bad.length) problems.push({ sheet, name, error: 'horário não entendido: ' + bad.join(', ') });
    else if (found.length !== 1) problems.push({ sheet, name, error: found.length ? 'nome repetido no sistema' : 'não cadastrado no sistema' });
    else if (!found[0].active) problems.push({ sheet, name, error: 'funcionário inativo' });
    else people.push({ sheet, name, id: found[0].id, week });
  }));
  return { people, problems };
}
function expandMonth(people, ym) {
  const rows = [];
  people.forEach(p => {
    for (let d = ym + '-01'; d.startsWith(ym); d = addDays(d, 1)) {
      const c = p.week[(new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7];
      if (c) rows.push({ employee_id: p.id, day: d, ...c });
    }
  });
  return rows;
}
async function importer(el) {
  const emps = await run(db.from('employees').select().order('name')), cs = await allCompanies();
  const history = await run(db.from('imports').select().order('created_at', { ascending: false }).limit(30));
  el.innerHTML = `<p>Uma aba por empresa: nome na coluna A e um dia da semana em cada coluna. Escreva <b>FOLGA</b>, <b>08:00-18:00</b> ou <b>08:00-12:00 13:00-18:00</b>. A semana se repete no mês inteiro.</p>
    <button class="alt" id="m">Baixar planilha com os funcionários</button><div id="f"></div><div id="p"></div><h2>Histórico</h2><div id="t"></div>`;
  $('#m').onclick = () => {
    const wb = XLSX.utils.book_new(), used = new Set();
    cs.forEach(c => {
      const names = emps.filter(e => e.company_id === c.id && e.active).map(e => [e.name]);
      if (!names.length) return;
      const base = c.name.replace(/[\\\/?*\[\]:]/g, ' ').slice(0, 28).trim();
      let title = base;
      for (let i = 2; used.has(title.toLowerCase()); i++) title = `${base} ${i}`;
      used.add(title.toLowerCase());
      const ws = XLSX.utils.aoa_to_sheet([['NOME', ...DAYS], ...names]);
      ws['!cols'] = [{ wch: 42 }, ...DAYS.map(() => ({ wch: 24 }))];
      XLSX.utils.book_append_sheet(wb, ws, title);
    });
    XLSX.writeFile(wb, 'escala.xlsx');
  };
  const f = form($('#f'), [['month', 'Mês da escala', 'month', 'req'], ['xlsx', 'Planilha .xlsx', 'file']], { month: today().slice(0, 7) }, 'Pré-visualizar', async v => {
    const file = v.xlsx; $('#p').innerHTML = '';
    if (!/\.xlsx$/i.test(file.name) || file.size > 2e6) throw Error('Envie um arquivo .xlsx de até 2 MB.');
    if (!/^\d{4}-\d{2}$/.test(v.month)) throw Error('Informe o mês.');
    const wb = XLSX.read(await file.arrayBuffer());
    const sheets = wb.SheetNames.map(name => ({ name, rows: XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '' }) }));
    const { people, problems } = parseScale(sheets, emps, cs), rows = expandMonth(people, v.month);
    $('#p').innerHTML = `<p>${people.length} funcionários prontos (${rows.length} dias). ${problems.length} linhas com problema, que não serão importadas.</p>${rows.length ? '<button id="ok">Confirmar importação</button>' : ''}<div id="pp"></div><h2>Prontos</h2><div id="pt"></div>`;
    if (problems.length) table($('#pp'), [['Aba', r => r.sheet], ['Nome', r => r.name], ['Problema', r => r.error]], problems);
    table($('#pt'), [['Nome', r => r.name], ...DAYS.map((d, i) => [d.slice(0, 3), r => { const c = r.week[i]; return !c ? '' : c.is_off ? c.note || 'Folga' : `${c.start_time} ${c.end_time}`; }])], people);
    if (rows.length) $('#ok').onclick = async () => {
      if (!confirm('Importar? Dias já preenchidos neste mês serão substituídos.')) return;
      $('#ok').disabled = true;
      try {
        const imp = await run(db.from('imports').insert({ file_name: file.name, week_start: v.month + '-01', row_count: rows.length, created_by: me.id }).select().single());
        for (let i = 0; i < rows.length; i += 500)
          await run(db.from('shifts').upsert(rows.slice(i, i + 500).map(r => ({ ...r, import_id: imp.id })), { onConflict: 'employee_id,day' }));
        alert('Escala importada.'); await reload();
      } catch (x) { fail(x); $('#ok').disabled = false; }
    };
  });
  f.xlsx.accept = '.xlsx';
  table($('#t'), [['Arquivo', r => r.file_name], ['Início', r => fmt(r.week_start + 'T12:00')], ['Dias', r => r.row_count], ['Enviado em', r => fmt(r.created_at)]], history);
}
async function schedules(el) {
  const list = await run(db.from('employees').select().order('name'));
  el.innerHTML = '<div id="t"></div>';
  table($('#t'), [['Nome', r => r.name], ['Matrícula', r => r.code]], list, [['Ver escala', async (r, button) => {
    // abre o calendário logo abaixo da pessoa; clicar de novo fecha
    const tr = button.closest('tr'), open = tr.nextElementSibling?.classList.contains('drop');
    $('#t').querySelectorAll('.drop').forEach(x => x.remove());
    $('#t').querySelectorAll('[data-a]').forEach(x => x.textContent = 'Ver escala');
    if (open) return;
    tr.insertAdjacentHTML('afterend', '<tr class="drop"><td colspan="3"><div>Carregando…</div></td></tr>');
    button.textContent = 'Fechar';
    await month(tr.nextElementSibling.querySelector('div'), r.id, today());
  }]]);
}
async function admins(el) {
  const list = await run(db.from('admins').select());
  el.innerHTML = '<p>Máximo de 4 administradores.</p><div id="f"></div><div id="t"></div>';
  form($('#f'), [['email', 'E-mail', 'email', 'req'], ['password', 'Senha inicial (mínimo 8)', 'password', 'req']], {}, 'Adicionar administrador', async v => {
    const { data } = await db.auth.getSession();
    const res = await fetch('/.netlify/functions/create-admin', { method: 'POST', headers: { authorization: 'Bearer ' + data.session.access_token }, body: JSON.stringify(v) });
    alert(await res.text());
    if (res.ok) await reload();
  });
  table($('#t'), [['E-mail', r => r.email]], list, [['Remover', async r => { if (confirm('Remover este administrador?')) { await run(db.rpc('remove_admin', { p_id: r.user_id })); await reload(); } }]]);
}

async function session() {
  me = (await db.auth.getSession()).data.session?.user || null;
  admin = me ? await run(db.rpc('is_admin')) : false;
}
async function route() {
  try {
    const p = location.pathname.replace(/^\/|\/$/g, '');
    app.innerHTML = '<p>Carregando…</p>';
    if (linkError || (p === 'nova-senha' && !me)) {
      linkError = false; history.replaceState({}, '', '/login'); login(); app.insertAdjacentHTML('afterbegin', '<p class="err">Este link venceu ou já foi usado. Digite seu e-mail e peça um novo em "Esqueci ou quero criar minha senha".</p>'); return;
    }
    if ((recovering || me?.user_metadata?.trocar_senha) && me) return newPassword();
    if (p === 'login') return login();
    if ((p === 'admin' || p === 'escala' || !p) && !me) return login();
    if (p === 'admin') return admin ? await panel() : go('/escala');
    if (p === 'escala' || !p) return !p && admin ? go('/admin') : await myArea();
    await mural(p.toLowerCase());
  } catch (e) { app.innerHTML = `<p class="err">${esc(e.message)}</p>`; }
}
window.onpopstate = route;
session().then(route);
