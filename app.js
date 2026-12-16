import { Product } from './product.js';

const base = 'https://services.odata.org/V4/Northwind/Northwind.svc/';
const byId = id => document.getElementById(id);
const money = new Intl.NumberFormat('uk-UA', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const table = document.querySelector('table');
const labels = Array.from(table.querySelectorAll('th'), th => th.textContent);
const cacheKey = 'northwind-stock-monitor.catalog.v1';
const controls = document.querySelectorAll('.panel input, .panel select');
let products = [];
let savedAt;

async function readAll(entity, fields, signal) {
  let url = new URL(entity, base);
  url.searchParams.set('$select', fields);
  url.searchParams.set('$format', 'json');
  const records = [];
  const visited = new Set();
  while (url) {
    if (visited.has(url.href)) throw new Error('Повторна сторінка OData.');
    visited.add(url.href);
    const response = await fetch(url, {signal, headers: {Accept: 'application/json'}});
    if (!response.ok) throw new Error(String(response.status));
    const page = await response.json();
    if (!Array.isArray(page.value)) throw new Error('Некоректна сторінка OData.');
    records.push(...page.value);
    const next = page['@odata.nextLink'];
    url = next ? new URL(next, response.url) : null;
  }
  return records;
}

function openDetails(product) {
  byId('detail-name').textContent = product.ProductName;
  byId('detail-category').textContent = product.categoryName;
  byId('detail-status').textContent = product.status;
  const fields = [
    ['Залишок', product.UnitsInStock],
    ['Поріг дозамовлення', product.ReorderLevel],
    ['Уже замовлено', product.UnitsOnOrder ?? 'Немає даних'],
    ['Постачальник', product.supplierName],
    ['Країна постачальника', product.country ?? 'Немає даних'],
    ['Ціна за одиницю', money.format(product.UnitPrice)],
    ['Вартість залишку', money.format(product.stockValue)]
  ];
  const list = byId('detail-fields');
  list.replaceChildren();
  for (const [label, value] of fields) {
    const term = document.createElement('dt');
    const description = document.createElement('dd');
    term.textContent = label;
    description.textContent = value;
    list.append(term, description);
  }
  byId('details').showModal();
}

function render() {
  const term = byId('search').value.trim().toLocaleLowerCase();
  const category = byId('category').value;
  const [key, direction] = byId('sort').value.split(':');
  const onlyReorder = byId('only-reorder').checked;
  byId('reset').hidden = !(term || category || onlyReorder);
  const activeOptions = Number(Boolean(category)) + Number(byId('sort').selectedIndex > 0);
  byId('filter-toggle').textContent = activeOptions ? `Фільтри (${activeOptions})` : 'Фільтри';
  const visible = products.filter(p => (!category || String(p.CategoryID) === category)
    && (!onlyReorder || p.needsReorder())
    && p.ProductName.toLocaleLowerCase().includes(term));
  visible.sort((a,b) => direction * (a[key] - b[key]) || a.ProductID - b.ProductID);
  byId('count').textContent = visible.length;
  byId('low').textContent = visible.filter(p => p.needsReorder()).length;
  byId('value').textContent = money.format(visible.reduce((sum,p) => sum + p.stockValue, 0));
  const body = table.tBodies[0];
  body.replaceChildren();
  for (const p of visible) {
    const row = body.insertRow();
    const low = p.needsReorder();
    row.classList.toggle('reorder', low);
    const values = [p.ProductName, p.categoryName, p.supplierName, money.format(p.UnitPrice), p.UnitsInStock, p.status];
    values.forEach((value, index) => {
      const cell = row.insertCell();
      cell.dataset.label = labels[index];
      if (index === 0) {
        const button = document.createElement('button');
        button.className = 'product-name';
        button.textContent = value;
        button.setAttribute('aria-haspopup', 'dialog');
        button.addEventListener('click', () => openDetails(p));
        cell.append(button);
      } else {
        const span = document.createElement('span');
        span.textContent = value;
        cell.append(span);
      }
    });
  }
  table.hidden = !visible.length;
  byId('notice').textContent = visible.length ? '' : 'За цими умовами товарів не знайдено.';
  byId('notice').hidden = Boolean(visible.length);
}

function showCatalog({ rows, categories, suppliers, timestamp }) {
  const date = new Date(timestamp);
  if (!Number.isFinite(date.getTime())) throw new Error('Некоректна дата каталогу.');
  const categoryNames = new Map(categories.map(c => [c.CategoryID, c.CategoryName]));
  const supplierById = new Map(suppliers.map(s => [s.SupplierID, s]));
  const loadedProducts = rows.map(p => new Product(p,
    categoryNames.get(p.CategoryID) ?? '—', supplierById.get(p.SupplierID)?.CompanyName ?? '—',
    supplierById.get(p.SupplierID)?.Country));

  const select = byId('category');
  const selected = select.value;
  const options = categories.slice().sort((a, b) => a.CategoryName.localeCompare(b.CategoryName))
    .map(c => new Option(c.CategoryName, c.CategoryID));
  select.replaceChildren(new Option('Усі категорії', ''), ...options);
  if (options.some(option => option.value === selected)) select.value = selected;

  products = loadedProducts;
  savedAt = date.toLocaleString('uk-UA', {dateStyle: 'short', timeStyle: 'short'});
  controls.forEach(control => control.disabled = false);
  render();
}

function restoreCatalog() {
  try {
    const stored = localStorage.getItem(cacheKey);
    if (stored) showCatalog(JSON.parse(stored));
  } catch {
    // A blocked store or invalid snapshot does not prevent a fresh load.
  }
}

// First-time visitors can browse a dated Northwind snapshot while the live request runs.
async function restoreBundledCatalog() {
  try {
    const response = await fetch('./catalog-snapshot.json');
    if (!response.ok) return;
    const snapshot = await response.json();
    if (savedAt) return;
    showCatalog(snapshot);
    showSyncStatus(!byId('retry').hidden);
  } catch {
    // An unavailable bundled copy does not interrupt the live request.
  }
}

function showSyncStatus(failed) {
  const message = failed ? 'Не вдалося оновити каталог.' : 'Оновлюємо каталог…';
  byId('sync').textContent = savedAt
    ? `Показано збережені дані станом на ${savedAt}. ${message}`
    : failed ? 'Не вдалося завантажити каталог Northwind. Повторіть спробу.' : 'Завантажуємо каталог…';
}

async function load() {
  byId('retry').hidden = true;
  byId('sync').hidden = false;
  showSyncStatus(false);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);
  try {
    const [rows, categories, suppliers] = await Promise.all([
      readAll('Products', 'ProductID,ProductName,SupplierID,CategoryID,UnitPrice,UnitsInStock,UnitsOnOrder,ReorderLevel,Discontinued', controller.signal),
      readAll('Categories', 'CategoryID,CategoryName', controller.signal),
      readAll('Suppliers', 'SupplierID,CompanyName,Country', controller.signal)
    ]);
    const catalog = {rows, categories, suppliers, timestamp: Date.now()};
    showCatalog(catalog);
    byId('sync').hidden = true;
    try {
      localStorage.setItem(cacheKey, JSON.stringify(catalog));
    } catch {
      // The live catalog remains usable when browser storage is unavailable.
    }
  } catch {
    controller.abort();
    showSyncStatus(true);
    byId('retry').hidden = false;
  } finally {
    clearTimeout(timeout);
  }
}

byId('search').addEventListener('input', render);
for (const id of ['sort', 'category', 'only-reorder']) byId(id).addEventListener('change', render);
byId('filter-toggle').addEventListener('click', event => {
  const button = event.currentTarget;
  button.setAttribute('aria-expanded', String(button.getAttribute('aria-expanded') !== 'true'));
});

byId('reset').addEventListener('click', () => {
  byId('search').value = '';
  byId('category').value = '';
  byId('only-reorder').checked = false;
  render();
  byId('search').focus();
});
byId('retry').addEventListener('click', load);
controls.forEach(control => control.disabled = true);
restoreCatalog();
if (!savedAt) restoreBundledCatalog();
load();
