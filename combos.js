/* CRISS’ STORE · Combos (lado del cliente): una sección con los combos y su pedido, que reutiliza la ventana de compra de los productos.
   Solo define funciones: la tienda llama a cbMontar() al arrancar y a cbCargar() cuando cambia el local o el inventario. */
const CB = { lista: [] };
const cbq = id => document.getElementById(id);
const cbMoney = n => '$' + Number(n || 0).toFixed(2);
const cbAhorro = c => Math.max(0, Number(c.normal || 0) - Number(c.precio || 0));
const cbContenido = c => (c.items || []).map(i => `${i.cantidad} × ${i.nombre}`).join(' + ');

function cbMontar() {
  if (!cbq('cb-css')) {
    const st = document.createElement('style'); st.id = 'cb-css';
    st.textContent = `.tag.ahorro{background:#2f9e44;color:#fff}.tile .sub s{color:#8b97a4}#combosbox{margin:6px 0 4px}#combosbox h2{margin:12px 0 8px}`;
    document.head.appendChild(st);
  }
  const box = cbq('combosbox');
  if (box) box.addEventListener('click', e => { const t = e.target.closest('[data-cb]'); if (t) abrirCombo(Number(t.dataset.cb)); });
}

async function cbCargar() {
  const { data, error } = await sb.rpc('combos_tienda', { p_sucursal: LOCINFO ? LOCINFO.id : LOCAL });
  CB.lista = (!error && Array.isArray(data)) ? data : [];
  cbPintar();
  if (typeof cat !== 'undefined' && cat.length) renderMenu(secciones());
}

function cbPintar() {
  const box = cbq('combosbox'); if (!box) return;
  if (!CB.lista.length) { box.classList.add('hide'); box.innerHTML = ''; return; }
  box.classList.remove('hide');
  box.innerHTML = `<h2>🎁 Combos</h2><div class="tiles">${CB.lista.map(c => {
    const ahorro = cbAhorro(c), agotado = !(c.max > 0);
    const sub = `${ahorro > 0.004 ? `<s>${cbMoney(c.normal)}</s> · ` : ''}${esc(cbContenido(c))}`;
    return `<button class="tile" data-cb="${c.id}" ${agotado ? 'disabled' : ''}>
      ${agotado ? '<span class="tag">Agotado</span>' : ahorro > 0.004 ? `<span class="tag ahorro">Ahorras ${cbMoney(ahorro)}</span>` : ''}
      <span class="tph">${c.imagen_url ? `<img src="${esc(c.imagen_url)}" alt="" loading="lazy">` : '<span class="ph">🎁</span>'}<span class="pr">${cbMoney(c.precio)}</span></span>
      <span class="nm">${esc(c.nombre)}</span><span class="sub">${sub}</span></button>`;
  }).join('')}</div>`;
}

// elemento del menú lateral
function cbItemMenu() {
  return CB.lista.length ? `<button class="sitem" data-go="combos"><span>🎁 Combos</span><small class="cnt">${CB.lista.length}</small></button>` : '';
}
function cbIrASeccion() { const b = cbq('combosbox'); if (b) b.scrollIntoView({ behavior: 'smooth', block: 'start' }); }

// abre la misma ventana de compra de los productos, con el combo como si fuera un producto
function abrirCombo(id) {
  if (!$('cl').value) { say('bm', 'Primero elige tu nombre.', true); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  const c = CB.lista.find(x => x.id === id); if (!c) return;
  if (!(c.max > 0)) { say('bm', c.nombre + ' está agotado por ahora.', true); return; }
  cur = { combo: true, id: c.id, codigo: null, categoria: 'otro', nombre: '🎁 ' + c.nombre, marca: '', especificacion: cbContenido(c), imagen_url: c.imagen_url, precio: Number(c.precio), disponible: true };
  qty = 1; $('sq').textContent = 1; actualizaTotal();
  $('sn').textContent = cur.nombre;
  const ahorro = cbAhorro(c);
  $('ss').innerHTML = esc(cbContenido(c)) + (c.descripcion ? `<br>${esc(c.descripcion)}` : '') + (ahorro > 0.004 ? `<br><b style="color:var(--ok)">Ahorras ${cbMoney(ahorro)}</b> <span class="mu">(normal ${cbMoney(c.normal)})</span>` : '');
  $('si').classList.toggle('hide', !c.imagen_url); if (c.imagen_url) $('si').src = c.imagen_url;
  renderMods();
  $('sheet').classList.remove('hide');
}
