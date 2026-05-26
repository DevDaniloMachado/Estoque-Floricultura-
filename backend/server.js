const http = require("http");
const fs = require("fs");
const path = require("path");
const url = require("url");

const ROOT = path.resolve(__dirname, "..");
const FRONTEND_DIR = path.join(ROOT, "frontend");
const DB_DIR = path.join(ROOT, "database");
const REPORTS_DIR = path.join(ROOT, "reports");
const DB_FILE = path.join(DB_DIR, "floricultura-db.json");
const SEED_FILE = path.join(DB_DIR, "seed.json");
const BACKUP_DIR = path.join(DB_DIR, "backups");
const PORT = Number(process.env.PORT || 3000);

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

function ensureStorage() {
  fs.mkdirSync(DB_DIR, { recursive: true });
  fs.mkdirSync(REPORTS_DIR, { recursive: true });
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    fs.copyFileSync(SEED_FILE, DB_FILE);
  }
}

function readDb() {
  ensureStorage();
  return JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
}

function writeDb(db) {
  db.meta = db.meta || {};
  db.meta.updatedAt = new Date().toISOString();
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), "utf8");
}

function createAutomaticBackup() {
  ensureStorage();
  const stamp = new Date().toISOString().slice(0, 10);
  const backupFile = path.join(BACKUP_DIR, `backup-${stamp}.json`);
  if (!fs.existsSync(backupFile) && fs.existsSync(DB_FILE)) {
    fs.copyFileSync(DB_FILE, backupFile);
  }
}

function sendJson(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

function sendText(res, status, text, contentType = "text/plain; charset=utf-8") {
  res.writeHead(status, { "Content-Type": contentType });
  res.end(text);
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", chunk => {
      body += chunk;
      if (body.length > 2_000_000) {
        reject(new Error("Dados enviados excedem o limite permitido."));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error("JSON inválido."));
      }
    });
  });
}

function nextId(db, collection) {
  db.sequences = db.sequences || {};
  db.sequences[collection] = db.sequences[collection] || 1;
  const id = db.sequences[collection];
  db.sequences[collection] += 1;
  return id;
}

function sanitizeNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function getCollectionName(resource) {
  const map = {
    products: "products",
    composites: "composites",
    suppliers: "suppliers",
    customers: "customers"
  };
  return map[resource];
}

function validateProduct(payload) {
  const required = ["name", "category", "sku", "unit"];
  for (const field of required) {
    if (!String(payload[field] || "").trim()) {
      throw new Error("Preencha nome, categoria, SKU e unidade do produto.");
    }
  }
  return {
    name: String(payload.name).trim(),
    category: String(payload.category).trim(),
    sku: String(payload.sku).trim(),
    description: String(payload.description || "").trim(),
    stock: sanitizeNumber(payload.stock),
    unit: String(payload.unit).trim(),
    costPrice: sanitizeNumber(payload.costPrice),
    salePrice: sanitizeNumber(payload.salePrice),
    supplier: String(payload.supplier || "").trim(),
    createdAt: payload.createdAt || new Date().toISOString().slice(0, 10),
    photo: String(payload.photo || "").trim(),
    minStock: sanitizeNumber(payload.minStock),
    location: String(payload.location || "").trim()
  };
}

function validateComposite(payload, db) {
  if (!String(payload.name || "").trim()) {
    throw new Error("Informe o nome do produto composto.");
  }
  const items = Array.isArray(payload.items) ? payload.items : [];
  if (!items.length) {
    throw new Error("Adicione ao menos um item à composição.");
  }
  const normalizedItems = items.map(item => {
    const productId = Number(item.productId);
    const quantity = sanitizeNumber(item.quantity);
    if (!db.products.some(product => product.id === productId) || quantity <= 0) {
      throw new Error("A composição contém item inválido ou quantidade zerada.");
    }
    return { productId, quantity };
  });
  return {
    name: String(payload.name).trim(),
    type: String(payload.type || "Produto composto").trim(),
    description: String(payload.description || "").trim(),
    sku: String(payload.sku || "").trim(),
    salePrice: sanitizeNumber(payload.salePrice),
    createdAt: payload.createdAt || new Date().toISOString().slice(0, 10),
    items: normalizedItems
  };
}

function calculateCompositeCost(composite, db) {
  return composite.items.reduce((total, item) => {
    const product = db.products.find(entry => entry.id === item.productId);
    return total + (product ? product.costPrice * item.quantity : 0);
  }, 0);
}

function buildDashboard(db) {
  const today = new Date().toISOString().slice(0, 10);
  const lowStock = db.products.filter(product => product.stock <= product.minStock);
  const todaysSales = db.sales.filter(sale => sale.createdAt.slice(0, 10) === today);
  const totalStockCost = db.products.reduce((sum, product) => sum + product.stock * product.costPrice, 0);
  const totalStockItems = db.products.reduce((sum, product) => sum + product.stock, 0);
  const soldMap = new Map();
  for (const sale of db.sales) {
    for (const item of sale.items) {
      const key = `${item.type}:${item.id}`;
      soldMap.set(key, (soldMap.get(key) || 0) + item.quantity);
    }
  }
  const topSold = [...soldMap.entries()]
    .map(([key, quantity]) => {
      const [type, idText] = key.split(":");
      const source = type === "composite" ? db.composites : db.products;
      const item = source.find(entry => entry.id === Number(idText));
      return { name: item ? item.name : "Item removido", quantity };
    })
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 5);

  return {
    totalProducts: db.products.length,
    totalStockItems,
    totalStockCost,
    lowStockCount: lowStock.length,
    lowStock,
    todaysSalesCount: todaysSales.length,
    todaysSalesTotal: todaysSales.reduce((sum, sale) => sum + sale.total, 0),
    topSold
  };
}

function validateStockAvailability(db, saleItems) {
  const required = new Map();
  for (const item of saleItems) {
    const quantity = sanitizeNumber(item.quantity);
    if (quantity <= 0) throw new Error("A venda contém item com quantidade inválida.");
    if (item.type === "product") {
      required.set(item.id, (required.get(item.id) || 0) + quantity);
    } else if (item.type === "composite") {
      const composite = db.composites.find(entry => entry.id === Number(item.id));
      if (!composite) throw new Error("Produto composto não encontrado.");
      for (const component of composite.items) {
        required.set(component.productId, (required.get(component.productId) || 0) + component.quantity * quantity);
      }
    } else {
      throw new Error("Tipo de item inválido na venda.");
    }
  }

  const missing = [];
  for (const [productId, quantity] of required.entries()) {
    const product = db.products.find(entry => entry.id === productId);
    if (!product || product.stock < quantity) {
      missing.push({
        productId,
        name: product ? product.name : "Produto removido",
        available: product ? product.stock : 0,
        required: quantity
      });
    }
  }
  return { ok: missing.length === 0, missing, required };
}

function finalizeSale(payload, db) {
  const items = Array.isArray(payload.items) ? payload.items.map(item => ({
    id: Number(item.id),
    type: item.type,
    quantity: sanitizeNumber(item.quantity)
  })) : [];
  if (!items.length) throw new Error("Adicione itens ao carrinho antes de finalizar.");

  const stockCheck = validateStockAvailability(db, items);
  if (!stockCheck.ok) {
    const error = new Error("Estoque insuficiente para finalizar a venda.");
    error.details = stockCheck.missing;
    throw error;
  }

  const saleItems = items.map(item => {
    const source = item.type === "composite" ? db.composites : db.products;
    const data = source.find(entry => entry.id === item.id);
    if (!data) throw new Error("Item de venda não encontrado.");
    return {
      id: item.id,
      type: item.type,
      name: data.name,
      sku: data.sku || "",
      quantity: item.quantity,
      unitPrice: sanitizeNumber(data.salePrice),
      total: sanitizeNumber(data.salePrice) * item.quantity
    };
  });

  const saleId = nextId(db, "sales");
  const createdAt = new Date().toISOString();
  for (const [productId, quantity] of stockCheck.required.entries()) {
    const product = db.products.find(entry => entry.id === productId);
    product.stock = Number((product.stock - quantity).toFixed(3));
    db.stockMovements.push({
      id: nextId(db, "stockMovements"),
      productId,
      productName: product.name,
      type: "Saída por venda",
      quantity,
      previousStock: Number((product.stock + quantity).toFixed(3)),
      currentStock: product.stock,
      reason: `Venda #${saleId}`,
      createdAt
    });
  }

  const sale = {
    id: saleId,
    createdAt,
    customerId: payload.customerId ? Number(payload.customerId) : null,
    customerName: String(payload.customerName || "Cliente balcão").trim(),
    paymentMethod: String(payload.paymentMethod || "Dinheiro").trim(),
    items: saleItems,
    subtotal: saleItems.reduce((sum, item) => sum + item.total, 0),
    discount: sanitizeNumber(payload.discount),
    total: Math.max(0, saleItems.reduce((sum, item) => sum + item.total, 0) - sanitizeNumber(payload.discount)),
    notes: String(payload.notes || "").trim()
  };
  db.sales.push(sale);
  return sale;
}

function toCsv(rows) {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]);
  const escape = value => `"${String(value ?? "").replace(/"/g, '""')}"`;
  return [headers.join(";"), ...rows.map(row => headers.map(header => escape(row[header])).join(";"))].join("\n");
}

function serveStatic(req, res, pathname) {
  const safePath = pathname === "/" ? "/index.html" : decodeURIComponent(pathname);
  const filePath = path.normalize(path.join(FRONTEND_DIR, safePath));
  if (!filePath.startsWith(FRONTEND_DIR)) return sendText(res, 403, "Acesso negado.");
  fs.readFile(filePath, (error, content) => {
    if (error) return sendText(res, 404, "Arquivo não encontrado.");
    const contentType = mimeTypes[path.extname(filePath).toLowerCase()] || "application/octet-stream";
    res.writeHead(200, { "Content-Type": contentType });
    res.end(content);
  });
}

async function handleApi(req, res, pathname, query) {
  try {
    const db = readDb();
    const segments = pathname.split("/").filter(Boolean);
    const resource = segments[1];
    const id = segments[2] ? Number(segments[2]) : null;

    if (req.method === "GET" && pathname === "/api/state") {
      const enrichedComposites = db.composites.map(item => ({
        ...item,
        costPrice: calculateCompositeCost(item, db)
      }));
      return sendJson(res, 200, { ...db, composites: enrichedComposites, dashboard: buildDashboard(db) });
    }

    if (req.method === "POST" && pathname === "/api/login") {
      const body = await parseBody(req);
      const user = db.users.find(entry => entry.username === body.username && entry.password === body.password);
      if (!user) return sendJson(res, 401, { error: "Usuário ou senha inválidos." });
      return sendJson(res, 200, { user: { id: user.id, name: user.name, role: user.role } });
    }

    const collection = getCollectionName(resource);
    if (collection && req.method === "POST" && !id) {
      const body = await parseBody(req);
      let record;
      if (collection === "products") record = validateProduct(body);
      else if (collection === "composites") record = validateComposite(body, db);
      else record = { ...body, name: String(body.name || "").trim() };
      if (!record.name) throw new Error("O nome é obrigatório.");
      record.id = nextId(db, collection);
      db[collection].push(record);
      writeDb(db);
      return sendJson(res, 201, record);
    }

    if (collection && req.method === "PUT" && id) {
      const body = await parseBody(req);
      const index = db[collection].findIndex(entry => entry.id === id);
      if (index < 0) return sendJson(res, 404, { error: "Registro não encontrado." });
      let record;
      if (collection === "products") record = validateProduct(body);
      else if (collection === "composites") record = validateComposite(body, db);
      else record = { ...db[collection][index], ...body, name: String(body.name || "").trim() };
      record.id = id;
      db[collection][index] = record;
      writeDb(db);
      return sendJson(res, 200, record);
    }

    if (collection && req.method === "DELETE" && id) {
      const index = db[collection].findIndex(entry => entry.id === id);
      if (index < 0) return sendJson(res, 404, { error: "Registro não encontrado." });
      if (collection === "products" && db.composites.some(comp => comp.items.some(item => item.productId === id))) {
        return sendJson(res, 409, { error: "Este produto está em uma composição. Remova-o da composição antes de excluir." });
      }
      const removed = db[collection].splice(index, 1)[0];
      writeDb(db);
      return sendJson(res, 200, removed);
    }

    if (req.method === "POST" && pathname === "/api/stock-movements") {
      const body = await parseBody(req);
      const product = db.products.find(entry => entry.id === Number(body.productId));
      if (!product) return sendJson(res, 404, { error: "Produto não encontrado." });
      const quantity = sanitizeNumber(body.quantity);
      if (quantity < 0) throw new Error("Quantidade inválida.");
      const previousStock = product.stock;
      if (body.type === "Entrada") product.stock += quantity;
      else if (body.type === "Saída manual") {
        if (product.stock < quantity) return sendJson(res, 409, { error: "Estoque insuficiente para saída manual." });
        product.stock -= quantity;
      } else if (body.type === "Inventário") product.stock = quantity;
      else throw new Error("Tipo de movimentação inválido.");
      product.stock = Number(product.stock.toFixed(3));
      const movement = {
        id: nextId(db, "stockMovements"),
        productId: product.id,
        productName: product.name,
        type: body.type,
        quantity,
        previousStock,
        currentStock: product.stock,
        reason: String(body.reason || "").trim(),
        createdAt: new Date().toISOString()
      };
      db.stockMovements.push(movement);
      writeDb(db);
      return sendJson(res, 201, movement);
    }

    if (req.method === "POST" && pathname === "/api/sales") {
      const body = await parseBody(req);
      try {
        const sale = finalizeSale(body, db);
        writeDb(db);
        return sendJson(res, 201, sale);
      } catch (error) {
        return sendJson(res, error.details ? 409 : 400, { error: error.message, details: error.details || [] });
      }
    }

    if (req.method === "POST" && pathname === "/api/backup") {
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const backupFile = path.join(BACKUP_DIR, `backup-manual-${stamp}.json`);
      fs.copyFileSync(DB_FILE, backupFile);
      return sendJson(res, 201, { path: backupFile, name: path.basename(backupFile) });
    }

    if (req.method === "GET" && pathname === "/api/export/products.csv") {
      const rows = db.products.map(product => ({
        Nome: product.name,
        Categoria: product.category,
        SKU: product.sku,
        Estoque: product.stock,
        Unidade: product.unit,
        Custo: product.costPrice,
        Venda: product.salePrice,
        Fornecedor: product.supplier,
        Localizacao: product.location
      }));
      return sendText(res, 200, toCsv(rows), "text/csv; charset=utf-8");
    }

    if (req.method === "GET" && pathname === "/api/export/sales.csv") {
      const rows = db.sales.map(sale => ({
        Numero: sale.id,
        Data: new Date(sale.createdAt).toLocaleString("pt-BR"),
        Cliente: sale.customerName,
        Pagamento: sale.paymentMethod,
        Itens: sale.items.map(item => `${item.quantity}x ${item.name}`).join(" | "),
        Total: sale.total
      }));
      return sendText(res, 200, toCsv(rows), "text/csv; charset=utf-8");
    }

    if (req.method === "PUT" && pathname === "/api/settings") {
      const body = await parseBody(req);
      db.settings = { ...db.settings, ...body };
      writeDb(db);
      return sendJson(res, 200, db.settings);
    }

    return sendJson(res, 404, { error: "Rota não encontrada." });
  } catch (error) {
    return sendJson(res, 400, { error: error.message || "Erro inesperado." });
  }
}

function createServer() {
  ensureStorage();
  createAutomaticBackup();
  return http.createServer((req, res) => {
    const parsed = url.parse(req.url, true);
    if (parsed.pathname.startsWith("/api/")) {
      return handleApi(req, res, parsed.pathname, parsed.query);
    }
    return serveStatic(req, res, parsed.pathname);
  });
}

if (process.argv.includes("--seed-only")) {
  ensureStorage();
  fs.copyFileSync(SEED_FILE, DB_FILE);
  console.log(`Banco recriado em ${DB_FILE}`);
} else {
  createServer().listen(PORT, () => {
    console.log(`Estoque Floricultura rodando em http://localhost:${PORT}`);
    console.log(`Banco local: ${DB_FILE}`);
  });
}
