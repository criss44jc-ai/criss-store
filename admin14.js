/* CRISS’ STORE · Administrador (parte 14): combos con precio especial e inventario con códigos QR */
const FALTA24 = '<div class="mu">Falta ejecutar supabase_v24.sql en Supabase.</div>';

/* ================= COMBOS ================= */
let combosAd = [], itemsComboAd = [];
async function loadCombos() {
  const [c, it] = await Promise.all([sb.from('combos').select('*').order('id', { ascending: false }), sb.from('combo_items').select('*')]);
  if (c.error) { $('cb-list').innerHTML = FALTA24; return; }
  combosAd = c.data || []; itemsComboAd = it.data || [];
  llenarSelectorCombos(); renderCombosAd();
}
function llenarSelectorCombos() {
  const locs = typeof locales !== 'undefined' ? locales : [], v = $('cb-loc').value;
  $('cb-loc').innerHTML = '<option value="">Todos los locales</option>' + locs.map(l => `<option value="${l.id}">${esc(l.nombre)}</option>`).join(''); if (v) $('cb-loc').value = v;
  const marcado = {};                                                       // se conserva lo que ya se marcó al buscar
  document.querySelectorAll('#cb-prods [data-cbp]').forEach(c => { if (c.checked) marcado[c.dataset.cbp] = $('cb-prods').querySelector(`[data-cbq="${c.dataset.cbp}"]`).value; });
  const q = ($('cb-bus').value || '').toLowerCase();
  $('cb-prods').innerHTML = prods.filter(p => p.activo !== false && (!q || marcado[p.id] || (p.nombre + ' ' + (p.marca || '')).toLowerCase().includes(q))).map(p =>
    `<label class="line" style="gap:8px;align-items:center;cursor:pointer"><input type="checkbox" data-cbp="${p.id}" ${marcado[p.id] ? 'checked' : ''} style="width:22px;height:22px;flex:none">
      <span style="flex:1;min-width:0">${esc(p.nombre)}<span class="mu"> · ${esc(p.marca || '')} · ${money(p.precio)}</span></span>
      <input type="number" data-cbq="${p.id}" min="1" max="50" value="${marcado[p.id] || 1}" style="width:64px" aria-label="Cantidad de ${esc(p.nombre)}"></label>`).join('') || '<div class="mu">No hay productos.</div>';
  resumenCombo();
}
function seleccionCombo() {
  return [...document.querySelectorAll('#cb-prods [data-cbp]:checked')].map(c => ({
    p: prods.find(x => x.id == c.dataset.cbp), q: Math.max(1, Math.min(50, parseInt($('cb-prods').querySelector(`[data-cbq="${c.dataset.cbp}"]`).value, 10) || 1))
  })).filter(x => x.p);
}
const normalCombo = sel => sel.reduce((s, x) => s + Number(x.p.precio || 0) * x.q, 0);
function resumenCombo() {
  const sel = seleccionCombo();
  if (!sel.length) { $('cb-resumen').textContent = 'Elige los productos del combo y cuántos lleva de cada uno.'; return; }
  const normal = normalCombo(sel), precio = parseFloat($('cb-precio').value);
  let t = `${sel.map(x => `${x.q} × ${esc(x.p.nombre)}`).join(' + ')}<br>Comprados sueltos cuestan <b>${money(normal)}</b>`;
  if (precio >= 0) { const ah = normal - precio; t += ` · Combo a <b>${money(precio)}</b> · ${ah > 0.004 ? `el cliente ahorra <b style="color:#2b8a3e">${money(ah)}</b> (${Math.round(ah / normal * 100)}%)` : ah < -0.004 ? '<b class="low">¡Sale más caro que comprarlos sueltos!</b>' : 'sin descuento'}`; }
  else t += ` · Con 10% menos: <b>${money(Math.round(normal * 90) / 100)}</b>`;
  $('cb-resumen').innerHTML = t;
}
$('cb-prods').addEventListener('input', resumenCombo); $('cb-prods').addEventListener('change', resumenCombo);
$('cb-precio').oninput = resumenCombo; $('cb-bus').oninput = llenarSelectorCombos;
$('cb-sug').onclick = () => { const sel = seleccionCombo(); if (!sel.length) { say('cb-msg', 'Primero elige los productos.', true); return; } $('cb-precio').value = (Math.round(normalCombo(sel) * 90) / 100).toFixed(2); say('cb-msg', ''); resumenCombo(); };

$('cb-add').onclick = async () => {
  const nombre = $('cb-nom').value.trim(), sel = seleccionCombo(), precio = parseFloat($('cb-precio').value);
  if (!nombre) { say('cb-msg', 'Escribe el nombre del combo.', true); return; }
  if (!sel.length || sel.reduce((s, x) => s + x.q, 0) < 2) { say('cb-msg', 'Un combo necesita al menos 2 productos (o 2 unidades del mismo).', true); return; }
  if (!(precio >= 0)) { say('cb-msg', 'Escribe el precio del combo.', true); return; }
  if ($('cb-ini').value && $('cb-fin').value && $('cb-ini').value > $('cb-fin').value) { say('cb-msg', 'La fecha final es anterior a la inicial.', true); return; }
  if (precio > normalCombo(sel) + 0.004 && !confirm('El combo sale MÁS CARO que comprar los productos sueltos. ¿Crearlo así?')) return;
  $('cb-add').disabled = true; say('cb-msg', 'Creando el combo…');
  try {
    const f = $('cb-img').files[0], imagen_url = f ? await subir(f, 'combo', 700, 0.85) : null;
    const { data, error } = await sb.from('combos').insert({
      nombre, descripcion: $('cb-des').value.trim() || null, imagen_url, precio: Math.round(precio * 100) / 100,
      sucursal_id: $('cb-loc').value ? Number($('cb-loc').value) : null, inicia: $('cb-ini').value || null, termina: $('cb-fin').value || null
    }).select().single();
    if (error) throw error;
    const r = await sb.from('combo_items').insert(sel.map(x => ({ combo_id: data.id, producto_id: x.p.id, cantidad: x.q })));
    if (r.error) { await sb.from('combos').delete().eq('id', data.id); throw r.error; }
    ['cb-nom', 'cb-des', 'cb-img', 'cb-precio', 'cb-bus', 'cb-ini', 'cb-fin'].forEach(i => $(i).value = '');
    document.querySelectorAll('#cb-prods [data-cbp]').forEach(c => { c.checked = false; });
    say('cb-msg', 'Combo creado. Los clientes ya lo ven en la tienda, en la sección “Combos”.'); await loadCombos();
  } catch (e) { say('cb-msg', /combos|combo_items/.test((e && e.message) || '') ? 'Falta ejecutar supabase_v24.sql en Supabase.' : 'No se pudo crear: ' + ((e && e.message) || e), true); }
  $('cb-add').disabled = false;
};
function renderCombosAd() {
  $('cb-list').innerHTML = combosAd.length ? combosAd.map(c => {
    const its = itemsComboAd.filter(i => i.combo_id === c.id), normal = its.reduce((s, i) => s + Number((prods.find(p => p.id === i.producto_id) || {}).precio || 0) * i.cantidad, 0), ah = normal - Number(c.precio);
    const [txt, cls] = estadoCamp(c);
    return `<div class="line" style="align-items:flex-start;gap:10px">${c.imagen_url ? `<img src="${esc(c.imagen_url)}" alt="" style="width:56px;height:56px;object-fit:cover;border-radius:10px;flex:none">` : '<div style="width:56px;height:56px;border-radius:10px;background:#dde3ea;display:grid;place-items:center;flex:none">🎁</div>'}
      <div style="flex:1;min-width:0"><b>${esc(c.nombre)}</b> <span class="badge ${cls}">${txt}</span>
        <div class="mu">${its.map(i => `${i.cantidad} × ${esc((prods.find(p => p.id === i.producto_id) || {}).nombre || 'producto')}`).join(' + ')}</div>
        <div><b>${money(c.precio)}</b> <span class="mu">· suelto ${money(normal)}${ah > 0.004 ? ` · ahorra ${money(ah)} (${Math.round(ah / normal * 100)}%)` : ''} · ${esc(nomLocalAd(c.sucursal_id))}</span></div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px"><button class="btn sm" data-cbpre="${c.id}">Cambiar precio</button>
          <button class="btn sm" data-cba="${c.id}">${c.activo ? 'Pausar' : 'Activar'}</button><button class="btn sm" data-cbx="${c.id}">Quitar</button></div></div></div>`;
  }).join('') : '<div class="mu">Todavía no hay combos.</div>';
}
$('cb-list').onclick = async e => {
  const p = e.target.closest('[data-cbpre]'), a = e.target.closest('[data-cba]'), x = e.target.closest('[data-cbx]');
  if (p) { const c = combosAd.find(z => z.id == p.dataset.cbpre), v = prompt('Nuevo precio del combo ($):', Number(c.precio).toFixed(2)); if (v === null) return; const n = parseFloat(v);
    if (!(n >= 0)) { say('cb-msg', 'Precio no válido.', true); return; } await sb.from('combos').update({ precio: Math.round(n * 100) / 100 }).eq('id', c.id); say('cb-msg', 'Precio actualizado. Los pedidos nuevos usan el precio nuevo.'); await loadCombos(); }
  else if (a) { const c = combosAd.find(z => z.id == a.dataset.cba); await sb.from('combos').update({ activo: !c.activo }).eq('id', c.id); await loadCombos(); }
  else if (x && confirm('¿Quitar este combo? Los pedidos que ya se hicieron no cambian.')) { await sb.from('combos').delete().eq('id', Number(x.dataset.cbx)); await loadCombos(); }
};

/* ================= INVENTARIO CON CÓDIGOS QR ================= */
function enlaceProductoQR(codigo, lid) {
  const madre = ((typeof locales !== 'undefined' ? locales : []).find(l => l.es_madre) || {}).id;
  return location.origin + '/?p=' + encodeURIComponent(codigo) + (lid && lid !== madre ? '&l=' + lid : '');
}
const IQ_CSS = `
  .iq-hoja{background:#fff;border:1px dashed #b8c2cc;border-radius:10px;padding:10px;margin:0 0 14px}
  .iq-cab{display:flex;justify-content:space-between;gap:8px;align-items:baseline;flex-wrap:wrap;border-bottom:2px solid #12263a;padding-bottom:4px;margin-bottom:8px;font-size:13px}
  .iq-grid{display:grid;gap:8px;grid-template-columns:repeat(auto-fill,minmax(var(--iqmin,150px),1fr))}
  .iq-card{border:1px solid #cfd6de;border-radius:12px;padding:8px;text-align:center;overflow:hidden;break-inside:avoid;page-break-inside:avoid}
  .iq-nm{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:14px;line-height:1.2;margin-top:6px}
  @page{size:letter portrait;margin:10mm}
  @media print{
    .iq-hoja{break-after:page;page-break-after:always;border:0;border-radius:0;padding:0;margin:0;height:256mm;overflow:hidden;display:flex;flex-direction:column}
    .iq-hoja:last-child{break-after:auto;page-break-after:auto}
    .iq-grid{flex:1;gap:4mm;grid-template-columns:repeat(var(--iqcols),1fr)!important;grid-template-rows:repeat(var(--iqrows),1fr)}
    .iq-card{display:flex;flex-direction:column;justify-content:center;align-items:center}
    .hs-tab th{position:static}
  }`;
// cuántos caben por hoja de papel: etiquetas con foto (2 columnas), etiquetas sin foto (3 columnas) y lista
const iqOpciones = (lay, fo) => lay === 'etq' ? (fo ? { op: [4, 6, 8], def: 8, cols: 2 } : { op: [6, 9, 12], def: 12, cols: 3 }) : { op: [6, 8, 10], def: 10, cols: 1 };

function abrirInventarioQR() {
  const locs = typeof locales !== 'undefined' ? locales : [];
  const css = document.createElement('style'); css.id = 'iq-css'; css.textContent = IQ_CSS; document.head.appendChild(css);        // solo mientras esta ventana está abierta
  const ov = hsOverlay(`<h2 class="hs-no" style="margin:0 0 4px">📥 Inventario con códigos QR</h2>
    <div class="mu hs-no">Elige el local y cómo lo quieres. El QR de cada producto lleva a la tienda de ese local con el producto ya abierto. Al imprimir o guardar en PDF, <b>cada hoja de papel</b> sale con su encabezado y su número.</div>
    <div class="hs-filtros hs-no"><select data-iq="loc">${locs.map(l => `<option value="${l.id}">${esc(l.nombre)}</option>`).join('')}</select>
      <select data-iq="lay"><option value="etq">Etiquetas para pegar</option><option value="lis">Lista con QR</option></select>
      <select data-iq="pp"></select></div>
    <label class="hs-no" style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-iq="fo" checked style="width:auto"> Con la foto de cada producto</label>
    <label class="hs-no" style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-iq="st" style="width:auto"> Solo productos con existencia</label>
    <div id="iq-area" style="margin-top:10px"></div>
    <div class="hs-no" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button class="btn go" data-iq-print>🖨️ Imprimir / PDF</button><button class="btn" data-iq-img>🖼️ Imagen (JPG)</button><button class="btn" data-iq-csv>⬇️ CSV</button><button class="btn" data-hs-cerrar>Cerrar</button></div>
    <div class="mu hs-no" style="margin-top:6px">Para guardar en PDF: toca <b>Imprimir / PDF</b> y en “Destino” elige <b>Guardar como PDF</b>.</div>`);
  const obs = new MutationObserver(() => { if (!document.getElementById('iq-area')) { css.remove(); obs.disconnect(); } }); obs.observe(document.body, { childList: true });
  const val = q => ov.querySelector(`[data-iq="${q}"]`);
  const sincronizarPP = () => {                                              // las opciones de "por hoja" dependen del formato
    const lay = val('lay').value, fo = val('fo').checked, o = iqOpciones(lay, fo), sel = val('pp'), clave = lay + (fo ? 'f' : 'n');
    if (sel.dataset.clave !== clave) { sel.innerHTML = o.op.map(n => `<option value="${n}" ${n === o.def ? 'selected' : ''}>${n} por hoja</option>`).join(''); sel.dataset.clave = clave; }
  };
  const est = () => { sincronizarPP(); return { lid: Number(val('loc').value), lay: val('lay').value, st: val('st').checked, fo: val('fo').checked, pp: Number(val('pp').value) }; };
  const items = () => { const e = est(); return prods.filter(p => p.activo !== false && !estaOculto(e.lid, p.id) && (!e.st || disponibleEn(e.lid, p.id) > 0)).sort((a, b) => a.nombre.localeCompare(b.nombre)); };
  // la foto, el QR y los datos de cada tarjeta salen del mismo producto, así siempre concuerdan
  const urlImg = u => /^https?:/i.test(u) ? u + (u.includes('?') ? '&' : '?') + 'cors=1' : u;            // evita usar una copia guardada sin permiso para la imagen
  const cajaFoto = (p, tam) => `<div data-foto="${esc(p.codigo)}" style="width:${tam}px;height:${tam}px;border-radius:10px;background:#e9edf2;display:grid;place-items:center;overflow:hidden;position:relative;flex:none;font-size:${Math.round(tam / 2.6)}px">🛍️${p.imagen_url ? `<img src="${esc(urlImg(p.imagen_url))}" crossorigin="anonymous" alt="${esc(p.nombre)}" onerror="this.remove()" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">` : ''}</div>`;
  const nombreEspec = p => esc([p.marca, p.especificacion].filter(Boolean).join(' · '));
  const dibujar = () => {
    const e = est(), lista = items(), o = iqOpciones(e.lay, e.fo), nombreLocal = nomLocalAd(e.lid), area = ov.querySelector('#iq-area'), fecha = new Date().toLocaleDateString('es');
    const hojas = []; for (let i = 0; i < lista.length; i += e.pp) hojas.push(lista.slice(i, i + e.pp));
    const cuerpo = tr => e.lay === 'etq'
      ? `<div class="iq-grid" style="--iqmin:${e.fo ? 230 : 150}px;--iqcols:${o.cols};--iqrows:${Math.ceil(e.pp / o.cols)}">${tr.map(p => `<div class="iq-card" data-tarjeta="${esc(p.codigo)}"><div style="display:flex;gap:8px;justify-content:center;align-items:center">${e.fo ? cajaFoto(p, 96) : ''}<div data-qr="${esc(p.codigo)}" style="display:flex;justify-content:center"></div></div><b class="iq-nm">${esc(p.nombre)}</b><div class="mu" style="font-size:12px">${nombreEspec(p)}</div><div style="font:600 12px monospace;color:#5d6b7a">${esc(p.codigo)}</div><b style="font-size:17px">${money(p.precio)}</b></div>`).join('')}</div>`
      : `<div style="overflow-x:auto"><table class="hs-tab"><tr>${e.fo ? '<th>Foto</th>' : ''}<th>QR</th><th>Código</th><th>Producto</th><th>Marca · Espec.</th><th>Precio</th><th>Existencia</th></tr>${tr.map(p => `<tr data-tarjeta="${esc(p.codigo)}">${e.fo ? `<td>${cajaFoto(p, 56)}</td>` : ''}<td><div data-qr="${esc(p.codigo)}"></div></td><td style="font-family:monospace">${esc(p.codigo)}</td><td><b>${esc(p.nombre)}</b></td><td>${nombreEspec(p)}</td><td>${money(p.precio)}</td><td>${disponibleEn(e.lid, p.id)}</td></tr>`).join('')}</table></div>`;
    area.innerHTML = lista.length
      ? `<div class="mu hs-no" style="margin-bottom:8px">${lista.length} producto(s) en <b>${hojas.length} hoja(s)</b>. Cada recuadro punteado es una hoja de papel.</div>` +
        hojas.map((tr, k) => `<section class="iq-hoja"><div class="iq-cab"><b>CRISS’ STORE · Inventario</b><span>${esc(nombreLocal)} · ${fecha}</span><span><b>Hoja ${k + 1} de ${hojas.length}</b></span></div>${cuerpo(tr)}</section>`).join('')
      : '<div class="mu">No hay productos con esas condiciones.</div>';
    const tam = e.lay === 'etq' ? 96 : 64;
    area.querySelectorAll('[data-qr]').forEach(d => { try { new QRCode(d, { text: enlaceProductoQR(d.dataset.qr, e.lid), width: tam, height: tam, correctLevel: QRCode.CorrectLevel.M }); } catch (err) { d.textContent = '(QR)'; } });
  };
  const esperarFotos = area => Promise.all([...area.querySelectorAll('img')].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; })));
  ov.addEventListener('change', e => { if (e.target.dataset.iq) dibujar(); });
  ov.addEventListener('click', async e => {
    if (e.target.closest('[data-iq-print]')) { await esperarFotos(ov.querySelector('#iq-area')); window.print(); }
    if (e.target.closest('[data-iq-csv]')) {
      const el = est();
      descargarCSV(`inventario-qr-${nomLocalAd(el.lid).replace(/[^\wáéíóúñ]+/gi, '_')}.csv`, [['Código', 'Producto', 'Marca', 'Especificación', 'Categoría', 'Precio', 'Costo', 'Existencia', 'Enlace del QR', 'Foto (enlace)']]
        .concat(items().map(p => [p.codigo, p.nombre, p.marca || '', p.especificacion || '', p.categoria || '', Number(p.precio || 0).toFixed(2), Number(p.costo || 0).toFixed(2), disponibleEn(el.lid, p.id), enlaceProductoQR(p.codigo, el.lid), p.imagen_url || ''])));
    }
    if (e.target.closest('[data-iq-img]')) {
      if (typeof html2canvas !== 'function') { alert('No se pudo cargar la herramienta de imágenes. Usa Imprimir / PDF.'); return; }
      if (items().length > 60 && !confirm('La lista es larga y la imagen puede salir muy grande. Para listas largas conviene Imprimir / PDF. ¿Seguir?')) return;
      const b = e.target.closest('button'); b.disabled = true; b.textContent = 'Generando…';
      try { await esperarFotos(ov.querySelector('#iq-area'));
        const cv = await html2canvas(ov.querySelector('#iq-area'), { scale: 2, backgroundColor: '#ffffff', useCORS: true });
        cv.toBlob(bl => { const a = document.createElement('a'); a.href = URL.createObjectURL(bl); a.download = 'inventario-qr.jpg'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }, 'image/jpeg', 0.92); }
      catch (err) { alert('No se pudo generar la imagen: ' + (err.message || err)); }
      b.disabled = false; b.textContent = '🖼️ Imagen (JPG)';
    }
  });
  dibujar();
}
$('iq-abrir').onclick = abrirInventarioQR;
