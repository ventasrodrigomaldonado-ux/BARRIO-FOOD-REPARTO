import './style.css';

const app = document.querySelector('#app');

const state = {
  role: 'restaurant',
  view: 'overview',
  services: []
};

const money = value => new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  maximumFractionDigits: 0
}).format(value);

function render() {
  const restaurant = state.role === 'restaurant';
  const nav = restaurant
    ? [['overview', 'Resumen'], ['publish', 'Publicar servicio'], ['active', 'Servicios activos'], ['history', 'Historial']]
    : [['overview', 'Resumen'], ['available', 'Disponibles'], ['assigned', 'Mis entregas'], ['history', 'Historial']];

  app.innerHTML = `
    <div class="shell">
      <aside class="sidebar">
        <a class="brand" href="#" aria-label="Barrio Food Reparto">
          <span class="brand-mark">B</span>
          <span><strong>BARRIO FOOD</strong><small>REPARTO</small></span>
        </a>
        <div class="workspace-label">ESPACIO DE TRABAJO</div>
        <div class="role-switch" aria-label="Cambiar espacio">
          <button class="${restaurant ? 'selected' : ''}" data-role="restaurant">Restaurante</button>
          <button class="${!restaurant ? 'selected' : ''}" data-role="courier">Repartidor</button>
        </div>
        <nav class="navigation">
          <span class="nav-caption">MENÚ PRINCIPAL</span>
          ${nav.map(([id, label]) => `
            <button class="nav-link ${state.view === id ? 'active' : ''}" data-view="${id}">
              <span class="nav-dot"></span><span>${label}</span>
            </button>
          `).join('')}
        </nav>
        <div class="sidebar-bottom">
          <div class="status-line"><span></span> Plataforma en preparación</div>
          <small>Barrio Digital · Reparto</small>
        </div>
      </aside>
      <main class="main">
        <header class="topbar">
          <div class="mobile-brand">BARRIO FOOD <span>/ REPARTO</span></div>
          <div class="topbar-right"><span class="environment">VISTA DE DISEÑO</span><div class="avatar">${restaurant ? 'R' : 'D'}</div></div>
        </header>
        <section class="content">
          ${renderView(restaurant)}
        </section>
      </main>
    </div>
  `;

  app.querySelectorAll('[data-role]').forEach(button => button.addEventListener('click', () => {
    state.role = button.dataset.role;
    state.view = 'overview';
    render();
  }));

  app.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => {
    state.view = button.dataset.view;
    render();
  }));

  const form = app.querySelector('#service-form');
  if (form) form.addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(form);
    state.services.unshift({
      id: Date.now(),
      destination: data.get('destination'),
      details: data.get('details'),
      payment: Number(data.get('payment')),
      status: 'Disponible'
    });
    state.view = 'active';
    render();
  });
}

function renderView(restaurant) {
  if (state.view === 'publish' && restaurant) return publishView();
  if (state.view === 'active' && restaurant) return serviceList('Servicios activos', 'Servicios que tu restaurante publicó.', state.services);
  if (state.view === 'available' && !restaurant) return serviceList('Servicios disponibles', 'Oportunidades de entrega publicadas por restaurantes.', state.services.filter(item => item.status === 'Disponible'));
  if (state.view === 'assigned' && !restaurant) return emptyView('Aún no tienes entregas asignadas', 'Cuando aceptes un servicio, aparecerá en esta sección.');
  if (state.view === 'history') return emptyView('Tu historial aparecerá aquí', 'Las entregas finalizadas se conservarán para consulta.');
  return overviewView(restaurant);
}

function overviewView(restaurant) {
  const count = state.services.length;
  return `
    <div class="eyebrow">PANEL DE CONTROL</div>
    <div class="page-heading">
      <div><h1>${restaurant ? 'Panel del restaurante' : 'Panel del repartidor'}</h1>
      <p>${restaurant ? 'Publica entregas y mantén el control de cada servicio.' : 'Encuentra servicios de entrega y organiza tus recorridos.'}</p></div>
      ${restaurant ? '<button class="primary-button" data-view="publish">Publicar un servicio <span>＋</span></button>' : '<button class="primary-button" data-view="available">Ver servicios <span>→</span></button>'}
    </div>
    <div class="stats-grid">
      <article class="stat-card"><span class="stat-label">${restaurant ? 'Servicios publicados' : 'Servicios disponibles'}</span><strong>${count}</strong><small>En esta sesión de diseño</small></article>
      <article class="stat-card"><span class="stat-label">${restaurant ? 'En proceso' : 'Entregas asignadas'}</span><strong>0</strong><small>Sin actividad todavía</small></article>
      <article class="stat-card"><span class="stat-label">Entregas completadas</span><strong>0</strong><small>Este periodo</small></article>
    </div>
    <div class="section-heading"><div><h2>${restaurant ? 'Actividad reciente' : 'Servicios recientes'}</h2><p>Consulta el movimiento más reciente de tu cuenta.</p></div><button class="text-button" data-view="${restaurant ? 'active' : 'available'}">Ver todos <span>→</span></button></div>
    ${count ? serviceRows(state.services.slice(0, 4)) : emptyPanel(restaurant ? 'Todavía no hay servicios publicados' : 'No hay servicios disponibles por ahora', restaurant ? 'Cuando publiques una entrega, podrás darle seguimiento desde aquí.' : 'Los nuevos servicios aparecerán aquí para que puedas revisarlos y aceptarlos.')}
    <div class="notice"><strong>Una operación sencilla y directa.</strong><span>El restaurante publica el servicio. Un repartidor lo acepta y, al completar la entrega, queda registrado en el historial.</span></div>
  `;
}

function publishView() {
  return `
    <div class="eyebrow">RESTAURANTE / NUEVO SERVICIO</div>
    <div class="page-heading"><div><h1>Publicar servicio</h1><p>Comparte los datos de la entrega para que un repartidor pueda tomarla.</p></div></div>
    <form class="form-panel" id="service-form">
      <div class="form-title"><h2>Datos de la entrega</h2><p>Completa la información principal del servicio.</p></div>
      <label>Destino o zona de entrega<input name="destination" placeholder="Ej. Zona Centro, Tepic" required maxlength="120"></label>
      <label>Detalles e indicaciones<textarea name="details" rows="4" placeholder="Referencia, pedido o indicaciones para el repartidor." maxlength="500"></textarea></label>
      <label>Pago ofrecido al repartidor<div class="money-input"><span>$</span><input name="payment" type="number" min="1" step="1" placeholder="0" required></div></label>
      <div class="form-actions"><span>Podrás revisar quién acepta el servicio.</span><button class="primary-button" type="submit">Publicar servicio <span>→</span></button></div>
    </form>
  `;
}

function serviceList(title, subtitle, items) {
  return `
    <div class="eyebrow">GESTIÓN DE ENTREGAS</div>
    <div class="page-heading"><div><h1>${title}</h1><p>${subtitle}</p></div></div>
    ${items.length ? serviceRows(items) : emptyPanel('No hay servicios para mostrar', 'Cuando existan servicios en esta sección, aparecerán aquí con sus datos y estado.')}
  `;
}

function serviceRows(items) {
  return `<div class="service-list">${items.map(item => `
    <article class="service-row">
      <div class="service-main"><span class="service-kicker">SERVICIO #${String(item.id).slice(-5)}</span><strong>${escapeHtml(item.destination)}</strong><small>${escapeHtml(item.details || 'Sin indicaciones adicionales')}</small></div>
      <div class="service-payment"><small>Pago ofrecido</small><strong>${money(item.payment)}</strong></div>
      <span class="service-status">${item.status}</span>
    </article>
  `).join('')}</div>`;
}

function emptyView(title, subtitle) {
  return `<div class="eyebrow">GESTIÓN DE ENTREGAS</div><div class="page-heading"><div><h1>${title}</h1><p>${subtitle}</p></div></div>${emptyPanel(title, subtitle)}`;
}

function emptyPanel(title, subtitle) {
  return `<div class="empty-panel"><div class="empty-symbol">—</div><strong>${title}</strong><p>${subtitle}</p></div>`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
  })[character]);
}

render();
