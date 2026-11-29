/* CRISS’ STORE · Administrador (parte 13): avisos de pago, recordatorios por WhatsApp y fotos del menú */
const FALTA23 = '<div class="mu">Falta ejecutar supabase_v23.sql en Supabase.</div>';

/* ================= AVISOS DE PAGO EN LA APP ================= */
function cargarAvisosPago() {
  $('av-act').checked = ajustes.aviso_pago_activo !== 'no';
  const d = String(ajustes.aviso_pago_dias || '3'); $('av-dias').value = ['1', '2', '3', '5', '7'].includes(d) ? d : '3';
  if ($('rem-dias').dataset.listo !== '1') { $('rem-dias').value = $('av-dias').value; $('rem-dias').dataset.listo = '1'; }
}
$('av-sv').onclick = async () => {
  $('av-sv').disabled = true; say('av-msg', 'Guardando…');
  const { error } = await sb.from('ajustes').upsert([{ clave: 'aviso_pago_activo', valor: $('av-act').checked ? 'si' : 'no' }, { clave: 'aviso_pago_dias', valor: $('av-dias').value }]);
  $('av-sv').disabled = false;
  if (error) { say('av-msg', error.message, true); return; }
  ajustes.aviso_pago_activo = $('av-act').checked ? 'si' : 'no'; ajustes.aviso_pago_dias = $('av-dias').value;
  say('av-msg', $('av-act').checked ? `Listo. Los clientes verán un aviso cuando falten ${$('av-dias').value} día(s) o menos, el día del pago y si está vencido.` : 'Listo. Los clientes ya no verán avisos de pago.');
};

/* ================= RECORDATORIOS DE PAGO (WhatsApp) ================= */
const hoyAd13 = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Panama' });
const ddmmAd = s => { const d = new Date(s + 'T00:00:00'); return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'); };
const diasAd = (a, b) => Math.round((new Date(a + 'T00:00:00') - new Date(b + 'T00:00:00')) / 86400000);
let telefonosAd = {};
function enlaceWhatsApp(cid, texto) {
  let t = String((telefonosAd[cid] || '')).replace(/\D/g, '');
  if (t.length === 8) t = '507' + t;                                        // números de Panamá sin código de país
  return 'https://wa.me/' + t + '?text=' + encodeURIComponent(texto);
}
function textoRecordatorio(r) {
  const url = new URL('index.html', location.href).href, nombre = r.nombre.split(' ')[0];
  if (r.nivel === 'venc') return `Hola ${nombre} 👋 Te escribo de CRISS’ STORE. Tienes ${money(r.monto)} vencido (${r.n} pedido${r.n === 1 ? '' : 's'}). ¿Me confirmas cuándo puedes pagar? Puedes pagar desde la app: ${url} ¡Gracias!`;
  if (r.nivel === 'hoy') return `Hola ${nombre} 👋 Hoy toca pagar ${money(r.monto)} en CRISS’ STORE. Puedes pagar desde la app: ${url} ¡Gracias!`;
  return `Hola ${nombre} 👋 Te recordamos que tu pago de ${money(r.monto)} en CRISS’ STORE vence el ${ddmmAd(r.vence)}${r.dias === 1 ? ' (mañana)' : ` (en ${r.dias} días)`}. Puedes pagar desde la app: ${url} ¡Gracias!`;
}
async function renderRecordatorios() {
  const cont = $('rem-lista'); if (!cont) return;
  const hoy = hoyAd13(), ventana = Number($('rem-dias').value) || 3, debe = p => Math.max(0, Number(p.monto) - Number(p.pagado || 0));
  const por = {};
  (pend || []).filter(p => !p.pagada && p.vence).forEach(p => { (por[p.cliente_id] = por[p.cliente_id] || []).push(p); });
  const filas = [];
  Object.keys(por).forEach(cid => {
    const ps = por[cid], venc = ps.filter(p => p.vence < hoy), hoyP = ps.filter(p => p.vence === hoy), prox = ps.filter(p => p.vence > hoy && diasAd(p.vence, hoy) <= ventana);
    const grupo = venc.length ? ['venc', venc] : hoyP.length ? ['hoy', hoyP] : prox.length ? ['prox', prox] : null; if (!grupo) return;
    const lista = grupo[1], vence = lista.map(p => p.vence).sort()[0];
    filas.push({ cid, nombre: nombreDe(cid), nivel: grupo[0], monto: lista.reduce((s, p) => s + debe(p), 0), n: lista.length, vence, dias: diasAd(vence, hoy) });
  });
  if (!filas.length) { cont.innerHTML = '<div class="jg-ok" style="color:#0b7a75;font-weight:700">✅ No hay pagos vencidos ni por vencer en ese plazo.</div>'; return; }
  try { const { data } = await sb.from('perfiles').select('cliente_id,telefono'); telefonosAd = {}; (data || []).forEach(p => { telefonosAd[p.cliente_id] = p.telefono; }); } catch (e) {}
  const orden = { venc: 0, hoy: 1, prox: 2 }, TIT = { venc: ['🔴 Vencidos', 'low'], hoy: ['🟠 Vencen hoy', 'gold'], prox: ['🟡 Vencen pronto', ''] };
  filas.sort((a, b) => orden[a.nivel] - orden[b.nivel] || a.vence.localeCompare(b.vence));
  cont.innerHTML = ['venc', 'hoy', 'prox'].map(n => {
    const fs = filas.filter(f => f.nivel === n); if (!fs.length) return '';
    return `<div style="margin-top:8px"><b>${TIT[n][0]}</b> <span class="mu">(${fs.length}) · ${money(fs.reduce((s, f) => s + f.monto, 0))}</span>` + fs.map(f => `
      <div class="line" style="align-items:center"><div style="min-width:0"><b>${esc(f.nombre)}</b>
        <div class="mu">${f.n} pedido${f.n === 1 ? '' : 's'} · ${n === 'venc' ? `venció el ${ddmmAd(f.vence)} (hace ${-f.dias} d)` : n === 'hoy' ? 'vence hoy' : `vence el ${ddmmAd(f.vence)} (en ${f.dias} d)`}${telefonosAd[f.cid] ? '' : ' · sin teléfono guardado'}</div></div>
        <div style="text-align:right;flex:none"><b class="${n === 'venc' ? 'low' : ''}">${money(f.monto)}</b><div style="display:flex;gap:6px;margin-top:4px;justify-content:flex-end">
          <a class="btn sm go" href="${enlaceWhatsApp(f.cid, textoRecordatorio(f))}" target="_blank" rel="noopener" style="margin:0;text-decoration:none">💬 WhatsApp</a>
          <button class="btn sm" data-remcp="${esc(f.cid)}" style="margin:0">Copiar</button></div></div></div>`).join('') + '</div>';
  }).join('');
  cont._filas = filas;
}
$('rem-dias').onchange = renderRecordatorios;
$('rem-lista').addEventListener('click', async e => {
  const b = e.target.closest('[data-remcp]'); if (!b) return;
  const f = ($('rem-lista')._filas || []).find(x => x.cid === b.dataset.remcp); if (!f) return;
  try { await navigator.clipboard.writeText(textoRecordatorio(f)); b.textContent = 'Copiado ✓'; } catch (err) { b.textContent = 'No se pudo'; }
  setTimeout(() => { b.textContent = 'Copiar'; }, 1800);
});

/* ================= FOTOS DEL MENÚ ================= */
const FM_CATS = [['bebida', '🥤 Bebidas'], ['snack', '🍿 Snacks'], ['comida', '🍽️ Comidas'], ['otro', '🛍️ Otros']];
function cargarFotosMenuAd() {
  const fila = (clave, titulo, nota) => {
    const url = ajustes[clave];
    return `<div class="line" style="align-items:center;gap:10px;flex-wrap:wrap">${url ? `<img src="${esc(url)}" alt="" style="width:${clave === 'menu_portada' ? 84 : 48}px;height:48px;border-radius:10px;object-fit:cover;flex:none">` : '<div style="width:48px;height:48px;border-radius:10px;background:#dde3ea;display:grid;place-items:center;flex:none">📷</div>'}
      <div style="flex:1;min-width:130px"><b>${titulo}</b>${nota ? `<div class="mu">${nota}</div>` : ''}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end"><label class="btn sm" style="cursor:pointer;margin:0">📷 ${url ? 'Cambiar' : 'Foto'}<input type="file" data-fmf="${clave}" accept="image/*" hidden></label>${url ? `<button class="btn sm" data-fmq="${clave}" style="margin:0">Quitar</button>` : ''}</div></div>`;
  };
  $('fm-list').innerHTML = fila('menu_portada', '🖼️ Portada del menú', 'Imagen ancha arriba del menú lateral') + FM_CATS.map(([k, n]) => fila('foto_cat_' + k, n, 'Cuando no usas grupos')).join('');
}
async function guardarAjusteFoto(clave, valor) {
  const { error } = await sb.from('ajustes').upsert({ clave, valor });
  if (error) { say('fm-msg', /ajustes/.test(error.message) ? error.message : error.message, true); return false; }
  ajustes[clave] = valor; return true;
}
$('fm-list').addEventListener('change', async e => {
  const inp = e.target.closest('[data-fmf]'); if (!inp || !inp.files[0]) return;
  const clave = inp.dataset.fmf, ancho = clave === 'menu_portada' ? 900 : 400;
  say('fm-msg', 'Subiendo la foto…');
  try {
    const url = await subir(inp.files[0], 'seccion', ancho, 0.85);
    if (await guardarAjusteFoto(clave, url)) { say('fm-msg', 'Foto guardada. Ya se ve en el menú de la tienda.'); cargarFotosMenuAd(); }
  } catch (err) { say('fm-msg', 'No se pudo subir la foto: ' + (err.message || err), true); }
});
$('fm-list').addEventListener('click', async e => {
  const q = e.target.closest('[data-fmq]'); if (!q) return;
  if (await guardarAjusteFoto(q.dataset.fmq, '')) { say('fm-msg', 'Foto quitada.'); cargarFotosMenuAd(); }
});

/* ================= FOTO DE CADA GRUPO ================= */
$('gplist').addEventListener('change', async e => {
  const inp = e.target.closest('[data-gfoto]'); if (!inp || !inp.files[0]) return;
  say('gpmsg', 'Subiendo la foto…');
  try {
    const url = await subir(inp.files[0], 'seccion', 400, 0.85);
    const { error } = await sb.from('grupos').update({ imagen_url: url }).eq('id', Number(inp.dataset.gfoto));
    if (error) throw error;
    say('gpmsg', 'Foto guardada. Ya se ve en el menú de la tienda.'); await loadGrupos();
  } catch (err) { say('gpmsg', /imagen_url/.test(err.message || '') ? 'Falta ejecutar supabase_v23.sql en Supabase.' : 'No se pudo subir la foto: ' + (err.message || err), true); }
});
$('gplist').addEventListener('click', async e => {
  const q = e.target.closest('[data-gfq]'); if (!q) return;
  await sb.from('grupos').update({ imagen_url: null }).eq('id', Number(q.dataset.gfq)); await loadGrupos();
});
