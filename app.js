import { Product } from './product.js';

const base = 'https://services.odata.org/V4/Northwind/Northwind.svc/';
const byId = id => document.getElementById(id);
const money = new Intl.NumberFormat('uk-UA', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const table = document.querySelector('table');
const labels = Array.from(table.querySelectorAll('th'), th => th.textContent);
let products = [];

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

function render() {
  const term = byId('search').value.trim().toLocaleLowerCase();
  const category = byId('category').value;
  const [key, direction] = byId('sort').value.split(':');
  const visible = products.filter(p => (!category || String(p.CategoryID) === category)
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
    const status = low ? 'Потребує дозамовлення' : p.Discontinued ? 'Знято з продажу' : 'Достатньо';
    const values = [p.ProductName, p.categoryName, p.supplierName, money.format(p.UnitPrice), p.UnitsInStock, status];
    values.forEach((value, index) => {
      const cell = row.insertCell();
      cell.dataset.label = labels[index];
      const span = document.createElement('span');
      span.textContent = value;
      cell.append(span);
    });
  }
  table.hidden = !visible.length;
  byId('notice').textContent = visible.length ? '' : 'За цими умовами товарів не знайдено.';
  byId('notice').hidden = Boolean(visible.length);
}

async function load() {
  const controls = document.querySelectorAll('input, select');
  controls.forEach(control => control.disabled = true);
  byId('retry').hidden = true;
  byId('notice').textContent = 'Завантажуємо каталог…';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);
  try {
    const [rows, categories, suppliers] = await Promise.all([
      readAll('Products', 'ProductID,ProductName,SupplierID,CategoryID,UnitPrice,UnitsInStock,ReorderLevel,Discontinued', controller.signal),
      readAll('Categories', 'CategoryID,CategoryName', controller.signal),
      readAll('Suppliers', 'SupplierID,CompanyName', controller.signal)
    ]);
    const categoryNames = new Map(categories.map(c => [c.CategoryID, c.CategoryName]));
    const supplierNames = new Map(suppliers.map(s => [s.SupplierID, s.CompanyName]));
    const loadedProducts = rows.map(p => new Product(p, categoryNames.get(p.CategoryID) ?? '—', supplierNames.get(p.SupplierID) ?? '—'));
    const options = document.createDocumentFragment();
    for (const c of categories.sort((a,b) => a.CategoryName.localeCompare(b.CategoryName))) {
      options.append(new Option(c.CategoryName, c.CategoryID));
    }
    products = loadedProducts;
    byId('category').append(options);
    render();
    controls.forEach(control => control.disabled = false);
  } catch {
    controller.abort();
    byId('notice').textContent = 'Не вдалося завантажити каталог Northwind. Повторіть спробу.';
    byId('retry').hidden = false;
  } finally {
    clearTimeout(timeout);
  }
}

byId('search').addEventListener('input', render);
for (const id of ['sort', 'category']) byId(id).addEventListener('change', render);
byId('retry').addEventListener('click', load);
load();
