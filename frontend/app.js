import { api, download } from "./services/api.js";
import { dateTime, emptyState, escapeHtml, field, money, number, optionList, textarea, toast } from "./components/ui.js";

const app = document.querySelector("#app");

const state = {
  data: null,
  route: "dashboard",
  user: JSON.parse(localStorage.getItem("floricultura_user") || "null"),
  filters: {
    products: "",
    category: "",
    saleSearch: ""
  },
  cart: [],
  editing: null
};

const routes = [
  ["dashboard", "Início", "⌂"],
  ["products", "Produtos", "□"],
  ["stock", "Estoque", "↕"],
  ["composites", "Compostos", "◇"],
  ["sales", "Vendas", "＋"],
  ["people", "Pessoas", "♢"],
  ["reports", "Relatórios", "▤"],
  ["settings", "Ajustes", "⚙"]
];

async function load() {
  state.data = await api.state();
  document.documentElement.dataset.theme = state.data.settings.theme || "light";
}

function setRoute(route) {
  state.route = route;
  render();
}

function pageTitle() {
  return routes.find(([key]) => key === state.route)?.[1] || "Inicio";
}

function layout(content, actions = "") {
  const user = state.user;
  app.innerHTML = `
    <div class="shell">
      <aside class="sidebar">
        <div class="brand">
          <div class="brand-mark">FL</div>
          <div>
            <strong>${escapeHtml(state.data.settings.storeName || "Floricultura")}</strong>
            <span>Controle local/offline</span>
          </div>
        </div>
        <nav class="nav">
          ${routes.map(([key, label, icon]) => `
            <button class="${state.route === key ? "active" : ""}" data-route="${key}" title="${label}">
              <span>${icon}</span><span>${label}</span>
            </button>
          `).join("")}
        </nav>
      </aside>
      <main class="main">
        <div class="topbar">
          <div>
            <h1>${pageTitle()}</h1>
            <p>${escapeHtml(user.name)} · ${escapeHtml(user.role)}</p>
          </div>
          <div class="actions">${actions}<button class="btn ghost" data-action="logout">Sair</button></div>
        </div>
        ${content}
      </main>
    </div>
    <div id="modal-root"></div>
    <div id="print-root" class="print-area"></div>
  `;
}

function renderLogin() {
  app.innerHTML = `
    <section class="login-screen">
      <form class="login-card" id="login-form">
        <div class="brand" style="padding-left:0">
          <div class="brand-mark">FL</div>
          <div>
            <strong>Estoque Floricultura</strong>
            <span>ERP local para sua loja</span>
          </div>
        </div>
        <h1>Entrar</h1>
        <p>Use o acesso local inicial: admin / admin123.</p>
        ${field("Usuário", "username", "admin", "text", "required autocomplete='username'")}
        ${field("Senha", "password", "admin123", "password", "required autocomplete='current-password'")}
        <button class="btn primary" style="width:100%;justify-content:center;margin-top:14px">Entrar</button>
      </form>
    </section>
  `;
}

function render() {
  if (!state.user) return renderLogin();
  const content = {
    dashboard: renderDashboard,
    products: renderProducts,
    stock: renderStock,
    composites: renderComposites,
    sales: renderSales,
    people: renderPeople,
    reports: renderReports,
    settings: renderSettings
  }[state.route]();
  layout(content.html, content.actions || "");
  bindCommon();
  content.bind?.();
}

function bindCommon() {
  document.querySelectorAll("[data-route]").forEach(button => {
    button.addEventListener("click", () => setRoute(button.dataset.route));
  });
  document.querySelector("[data-action='logout']")?.addEventListener("click", () => {
    localStorage.removeItem("floricultura_user");
    state.user = null;
    render();
  });
}

function renderDashboard() {
  const dash = state.data.dashboard;
  const lowStockRows = dash.lowStock.slice(0, 8).map(product => `
    <tr>
      <td>${escapeHtml(product.name)}</td>
      <td><span class="badge low">${number(product.stock)} ${escapeHtml(product.unit)}</span></td>
      <td>${number(product.minStock)}</td>
      <td>${escapeHtml(product.location || "-")}</td>
    </tr>
  `).join("");

  return {
    html: `
      <section class="grid cards">
        <div class="panel metric"><span>Produtos cadastrados</span><strong>${dash.totalProducts}</strong></div>
        <div class="panel metric"><span>Itens em estoque</span><strong>${number(dash.totalStockItems)}</strong></div>
        <div class="panel metric"><span>Valor de custo em estoque</span><strong>${money(dash.totalStockCost)}</strong></div>
        <div class="panel metric"><span>Vendas do dia</span><strong>${money(dash.todaysSalesTotal)}</strong></div>
      </section>
      <section class="split" style="margin-top:16px">
        <div class="panel">
          <div class="cart-line"><h2>Estoque baixo</h2><span class="badge ${dash.lowStockCount ? "low" : ""}">${dash.lowStockCount} itens</span></div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Produto</th><th>Atual</th><th>Mínimo</th><th>Local</th></tr></thead>
              <tbody>${lowStockRows || `<tr><td colspan="4">${emptyState("Tudo em ordem", "Nenhum produto abaixo do mínimo.")}</td></tr>`}</tbody>
            </table>
          </div>
        </div>
        <div class="panel">
          <h2>Mais vendidos</h2>
          <div class="grid">
            ${dash.topSold.length ? dash.topSold.map(item => `
              <div class="list-item">
                <div class="cart-line"><strong>${escapeHtml(item.name)}</strong><span class="badge">${number(item.quantity)} vendidos</span></div>
              </div>
            `).join("") : emptyState("Sem vendas ainda", "Finalize uma venda para ver o ranking.")}
          </div>
        </div>
      </section>
    `
  };
}

function productRows() {
  const term = state.filters.products.toLowerCase();
  const category = state.filters.category;
  return state.data.products
    .filter(product => !category || product.category === category)
    .filter(product => [product.name, product.sku, product.supplier, product.location].join(" ").toLowerCase().includes(term))
    .map(product => `
      <tr>
        <td>
          <strong>${escapeHtml(product.name)}</strong><br>
          <span class="muted">${escapeHtml(product.sku)}</span>
        </td>
        <td>${escapeHtml(product.category)}</td>
        <td><span class="badge ${product.stock <= product.minStock ? "low" : ""}">${number(product.stock)} ${escapeHtml(product.unit)}</span></td>
        <td>${money(product.costPrice)}</td>
        <td>${money(product.salePrice)}</td>
        <td>${escapeHtml(product.location || "-")}</td>
        <td>
          <div class="row-actions">
            <button class="btn ghost" data-edit-product="${product.id}" title="Editar">✎</button>
            <button class="btn danger" data-delete-product="${product.id}" title="Excluir">×</button>
          </div>
        </td>
      </tr>
    `).join("");
}

function renderProducts() {
  return {
    actions: `<button class="btn primary" data-new-product>＋ Produto</button>`,
    html: `
      <section class="panel">
        <div class="toolbar">
          <input class="search" data-filter-products placeholder="Buscar por nome, SKU, fornecedor ou local" value="${escapeHtml(state.filters.products)}">
          <select class="select" data-filter-category>
            <option value="">Todas as categorias</option>
            ${optionList(state.data.categories, state.filters.category)}
          </select>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Produto</th><th>Categoria</th><th>Estoque</th><th>Custo</th><th>Venda</th><th>Local</th><th>Ações</th></tr></thead>
            <tbody>${productRows() || `<tr><td colspan="7">${emptyState("Nenhum produto encontrado", "Ajuste os filtros ou cadastre um novo produto.")}</td></tr>`}</tbody>
          </table>
        </div>
      </section>
    `,
    bind() {
      document.querySelector("[data-new-product]").addEventListener("click", () => openProductModal());
      document.querySelector("[data-filter-products]").addEventListener("input", event => {
        state.filters.products = event.target.value;
        render();
      });
      document.querySelector("[data-filter-category]").addEventListener("change", event => {
        state.filters.category = event.target.value;
        render();
      });
      document.querySelectorAll("[data-edit-product]").forEach(button => {
        button.addEventListener("click", () => openProductModal(state.data.products.find(product => product.id === Number(button.dataset.editProduct))));
      });
      document.querySelectorAll("[data-delete-product]").forEach(button => {
        button.addEventListener("click", () => removeRecord("products", Number(button.dataset.deleteProduct)));
      });
    }
  };
}

function productForm(product = {}) {
  return `
    <form id="product-form" class="form-grid">
      ${field("Nome", "name", product.name || "", "text", "required")}
      <label class="field"><span>Categoria</span><select name="category" required>${optionList(state.data.categories, product.category)}</select></label>
      ${field("Código/SKU", "sku", product.sku || "", "text", "required")}
      ${field("Unidade", "unit", product.unit || "unidade", "text", "required")}
      ${field("Quantidade em estoque", "stock", product.stock ?? 0, "number", "step='0.001' min='0' required")}
      ${field("Estoque mínimo", "minStock", product.minStock ?? 0, "number", "step='0.001' min='0'")}
      ${field("Valor de custo", "costPrice", product.costPrice ?? 0, "number", "step='0.01' min='0'")}
      ${field("Valor de venda", "salePrice", product.salePrice ?? 0, "number", "step='0.01' min='0'")}
      ${field("Fornecedor", "supplier", product.supplier || "")}
      ${field("Localização no estoque", "location", product.location || "")}
      ${field("Foto do produto", "photo", product.photo || "", "url", "placeholder='Caminho local ou URL opcional'")}
      ${textarea("Descrição", "description", product.description || "")}
    </form>
  `;
}

function openModal(title, body, footer) {
  document.querySelector("#modal-root").innerHTML = `
    <div class="modal-backdrop">
      <section class="modal">
        <header><h2>${title}</h2><button class="btn ghost" data-close-modal title="Fechar">×</button></header>
        <div class="modal-body">${body}</div>
        <footer>${footer}</footer>
      </section>
    </div>
  `;
  document.querySelector("[data-close-modal]").addEventListener("click", closeModal);
}

function closeModal() {
  document.querySelector("#modal-root").innerHTML = "";
  state.editing = null;
}

function formData(form) {
  return Object.fromEntries(new FormData(form).entries());
}

async function refresh(message) {
  await load();
  render();
  if (message) toast(message);
}

function openProductModal(product = null) {
  openModal(product ? "Editar produto" : "Novo produto", productForm(product || {}), `
    <button class="btn ghost" data-close-modal>Cancelar</button>
    <button class="btn primary" form="product-form">Salvar</button>
  `);
  document.querySelectorAll("[data-close-modal]").forEach(button => button.addEventListener("click", closeModal));
  document.querySelector("#product-form").addEventListener("submit", async event => {
    event.preventDefault();
    const payload = formData(event.currentTarget);
    try {
      if (product) await api.update("products", product.id, payload);
      else await api.create("products", payload);
      closeModal();
      await refresh("Produto salvo com sucesso.");
    } catch (error) {
      toast(error.message, "error");
    }
  });
}

async function removeRecord(resource, id) {
  if (!confirm("Deseja excluir este registro?")) return;
  try {
    await api.remove(resource, id);
    await refresh("Registro excluído.");
  } catch (error) {
    toast(error.message, "error");
  }
}

function renderStock() {
  const movements = [...state.data.stockMovements].reverse().slice(0, 120);
  return {
    actions: `<button class="btn primary" data-new-movement>↕ Movimentar</button>`,
    html: `
      <section class="split">
        <div class="panel">
          <h2>Histórico de movimentações</h2>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Data</th><th>Produto</th><th>Tipo</th><th>Qtd.</th><th>Antes</th><th>Depois</th><th>Motivo</th></tr></thead>
              <tbody>${movements.map(item => `
                <tr>
                  <td>${dateTime(item.createdAt)}</td>
                  <td>${escapeHtml(item.productName)}</td>
                  <td>${escapeHtml(item.type)}</td>
                  <td>${number(item.quantity)}</td>
                  <td>${number(item.previousStock)}</td>
                  <td>${number(item.currentStock)}</td>
                  <td>${escapeHtml(item.reason || "-")}</td>
                </tr>
              `).join("") || `<tr><td colspan="7">${emptyState("Sem movimentações", "Entradas, saídas e vendas aparecerão aqui.")}</td></tr>`}</tbody>
            </table>
          </div>
        </div>
        <div class="panel">
          <h2>Inventário rápido</h2>
          <p style="color:var(--muted)">Use a movimentação para entrada, saída manual ou ajuste de inventário. O histórico permanece salvo no banco local.</p>
          ${state.data.dashboard.lowStock.length ? `<div class="grid">${state.data.dashboard.lowStock.slice(0, 6).map(product => `
            <div class="list-item">
              <div class="cart-line"><strong>${escapeHtml(product.name)}</strong><span class="badge low">${number(product.stock)} ${escapeHtml(product.unit)}</span></div>
            </div>
          `).join("")}</div>` : emptyState("Sem alertas", "Nenhum produto abaixo do estoque mínimo.")}
        </div>
      </section>
    `,
    bind() {
      document.querySelector("[data-new-movement]").addEventListener("click", openStockModal);
    }
  };
}

function openStockModal() {
  openModal("Movimentar estoque", `
    <form id="stock-form" class="form-grid">
      <label class="field field-wide"><span>Produto</span><select name="productId" required>${state.data.products.map(product => `<option value="${product.id}">${escapeHtml(product.name)} · ${number(product.stock)} ${escapeHtml(product.unit)}</option>`).join("")}</select></label>
      <label class="field"><span>Tipo</span><select name="type"><option>Entrada</option><option>Saída manual</option><option>Inventário</option></select></label>
      ${field("Quantidade", "quantity", 1, "number", "step='0.001' min='0' required")}
      ${textarea("Motivo/observação", "reason", "")}
    </form>
  `, `
    <button class="btn ghost" data-close-modal>Cancelar</button>
    <button class="btn primary" form="stock-form">Salvar movimentação</button>
  `);
  document.querySelectorAll("[data-close-modal]").forEach(button => button.addEventListener("click", closeModal));
  document.querySelector("#stock-form").addEventListener("submit", async event => {
    event.preventDefault();
    try {
      await api.stockMovement(formData(event.currentTarget));
      closeModal();
      await refresh("Estoque atualizado.");
    } catch (error) {
      toast(error.message, "error");
    }
  });
}

function renderComposites() {
  return {
    actions: `<button class="btn primary" data-new-composite>＋ Produto composto</button>`,
    html: `
      <section class="grid">
        ${state.data.composites.map(composite => `
          <article class="panel">
            <div class="cart-line">
              <div>
                <h2>${escapeHtml(composite.name)}</h2>
                <span class="badge">${escapeHtml(composite.type)}</span>
              </div>
              <div class="row-actions">
                <button class="btn ghost" data-edit-composite="${composite.id}" title="Editar">✎</button>
                <button class="btn danger" data-delete-composite="${composite.id}" title="Excluir">×</button>
              </div>
            </div>
            <p style="color:var(--muted)">${escapeHtml(composite.description || "")}</p>
            <div class="cart-line"><span>Custo calculado</span><strong>${money(composite.costPrice)}</strong></div>
            <div class="cart-line"><span>Valor de venda</span><strong>${money(composite.salePrice)}</strong></div>
            <div class="grid" style="margin-top:10px">
              ${composite.items.map(item => {
                const product = state.data.products.find(product => product.id === item.productId);
                return `<div class="list-item"><div class="cart-line"><span>${escapeHtml(product?.name || "Produto removido")}</span><strong>${number(item.quantity)} ${escapeHtml(product?.unit || "")}</strong></div></div>`;
              }).join("")}
            </div>
          </article>
        `).join("") || emptyState("Nenhum composto cadastrado", "Crie buquês, cestas, kits e combinações personalizadas.")}
      </section>
    `,
    bind() {
      document.querySelector("[data-new-composite]").addEventListener("click", () => openCompositeModal());
      document.querySelectorAll("[data-edit-composite]").forEach(button => {
        button.addEventListener("click", () => openCompositeModal(state.data.composites.find(item => item.id === Number(button.dataset.editComposite))));
      });
      document.querySelectorAll("[data-delete-composite]").forEach(button => {
        button.addEventListener("click", () => removeRecord("composites", Number(button.dataset.deleteComposite)));
      });
    }
  };
}

function compositeItemsEditor(items = []) {
  const rows = items.length ? items : [{ productId: state.data.products[0]?.id, quantity: 1 }];
  return rows.map((item, index) => `
    <div class="cart-item composition-row">
      <div class="form-grid">
        <label class="field"><span>Item</span><select name="productId">${state.data.products.map(product => `<option value="${product.id}" ${product.id === item.productId ? "selected" : ""}>${escapeHtml(product.name)}</option>`).join("")}</select></label>
        ${field("Quantidade usada", "quantity", item.quantity || 1, "number", "step='0.001' min='0.001' required")}
      </div>
      <button class="btn danger" type="button" data-remove-composition-row="${index}">Remover item</button>
    </div>
  `).join("");
}

function openCompositeModal(composite = null) {
  state.editing = composite ? [...composite.items] : [{ productId: state.data.products[0]?.id, quantity: 1 }];
  const renderEditor = () => {
    document.querySelector("#composition-items").innerHTML = compositeItemsEditor(state.editing);
    document.querySelectorAll("[data-remove-composition-row]").forEach(button => {
      button.addEventListener("click", () => {
        state.editing.splice(Number(button.dataset.removeCompositionRow), 1);
        renderEditor();
      });
    });
  };
  openModal(composite ? "Editar produto composto" : "Novo produto composto", `
    <form id="composite-form" class="form-grid">
      ${field("Nome", "name", composite?.name || "", "text", "required")}
      <label class="field"><span>Tipo</span><select name="type">${optionList(["Buquê", "Cesta personalizada", "Kit", "Arranjo", "Planta + cachepô + embalagem", "Produto composto"], composite?.type)}</select></label>
      ${field("Código/SKU", "sku", composite?.sku || "")}
      ${field("Valor de venda", "salePrice", composite?.salePrice || 0, "number", "step='0.01' min='0'")}
      ${textarea("Descrição", "description", composite?.description || "")}
      <div class="field-wide">
        <div class="cart-line"><h3>Itens da composição</h3><button class="btn ghost" type="button" data-add-composition-row>＋ Item</button></div>
        <div id="composition-items" class="grid"></div>
      </div>
    </form>
  `, `
    <button class="btn ghost" data-close-modal>Cancelar</button>
    <button class="btn primary" form="composite-form">Salvar composição</button>
  `);
  renderEditor();
  document.querySelectorAll("[data-close-modal]").forEach(button => button.addEventListener("click", closeModal));
  document.querySelector("[data-add-composition-row]").addEventListener("click", () => {
    captureCompositionRows();
    state.editing.push({ productId: state.data.products[0]?.id, quantity: 1 });
    renderEditor();
  });
  document.querySelector("#composite-form").addEventListener("submit", async event => {
    event.preventDefault();
    captureCompositionRows();
    const payload = { ...formData(event.currentTarget), items: state.editing };
    try {
      if (composite) await api.update("composites", composite.id, payload);
      else await api.create("composites", payload);
      closeModal();
      await refresh("Produto composto salvo.");
    } catch (error) {
      toast(error.message, "error");
    }
  });
}

function captureCompositionRows() {
  state.editing = [...document.querySelectorAll(".composition-row")].map(row => ({
    productId: Number(row.querySelector("[name='productId']").value),
    quantity: Number(row.querySelector("[name='quantity']").value)
  }));
}

function catalogItems() {
  const term = state.filters.saleSearch.toLowerCase();
  const products = state.data.products.map(item => ({ ...item, kind: "product", label: "Produto" }));
  const composites = state.data.composites.map(item => ({ ...item, kind: "composite", label: "Composto", stock: null }));
  return [...products, ...composites].filter(item => [item.name, item.sku, item.label].join(" ").toLowerCase().includes(term));
}

function addToCart(type, id) {
  const existing = state.cart.find(item => item.type === type && item.id === id);
  if (existing) existing.quantity += 1;
  else state.cart.push({ type, id, quantity: 1 });
  render();
}

function cartItemData(item) {
  const source = item.type === "composite" ? state.data.composites : state.data.products;
  return source.find(entry => entry.id === item.id);
}

function cartTotal() {
  return state.cart.reduce((sum, item) => sum + (cartItemData(item)?.salePrice || 0) * item.quantity, 0);
}

function renderSales() {
  const items = catalogItems();
  return {
    html: `
      <section class="split">
        <div class="panel">
          <div class="toolbar">
            <input class="search" data-sale-search placeholder="Buscar produtos e compostos" value="${escapeHtml(state.filters.saleSearch)}">
          </div>
          <div class="grid">
            ${items.map(item => `
              <div class="list-item">
                <div class="cart-line">
                  <div>
                    <strong>${escapeHtml(item.name)}</strong><br>
                    <span class="badge">${item.label}</span>
                    ${item.kind === "product" ? `<span class="badge ${item.stock <= item.minStock ? "low" : ""}">${number(item.stock)} ${escapeHtml(item.unit)}</span>` : ""}
                  </div>
                  <div class="row-actions">
                    <strong>${money(item.salePrice)}</strong>
                    <button class="btn primary" data-add-cart="${item.kind}:${item.id}">Adicionar</button>
                  </div>
                </div>
              </div>
            `).join("") || emptyState("Nenhum item encontrado", "Use outro termo de busca.")}
          </div>
        </div>
        <aside class="panel">
          <h2>Carrinho</h2>
          <div class="cart">
            ${state.cart.map((item, index) => {
              const data = cartItemData(item);
              return `
                <div class="cart-item">
                  <div class="cart-line"><strong>${escapeHtml(data?.name || "Item removido")}</strong><button class="btn danger" data-remove-cart="${index}">×</button></div>
                  <div class="cart-line">
                    <input class="input" style="width:96px" data-cart-qty="${index}" type="number" min="0.001" step="0.001" value="${item.quantity}">
                    <span>${money((data?.salePrice || 0) * item.quantity)}</span>
                  </div>
                </div>
              `;
            }).join("") || emptyState("Carrinho vazio", "Adicione produtos ou compostos para vender.")}
          </div>
          <hr style="border:0;border-top:1px solid var(--line);margin:16px 0">
          <form id="sale-form" class="grid">
            <label class="field"><span>Cliente</span><select name="customerId">
              <option value="">Cliente balcão</option>
              ${state.data.customers.map(customer => `<option value="${customer.id}">${escapeHtml(customer.name)}</option>`).join("")}
            </select></label>
            <label class="field"><span>Forma de pagamento</span><select name="paymentMethod">${optionList(["Dinheiro", "Pix", "Cartão de débito", "Cartão de crédito", "Transferência", "Outro"])}</select></label>
            ${field("Desconto", "discount", 0, "number", "step='0.01' min='0'")}
            <div class="cart-line"><span>Total</span><strong style="font-size:24px">${money(cartTotal())}</strong></div>
            <button class="btn primary" ${state.cart.length ? "" : "disabled"}>Finalizar venda</button>
          </form>
        </aside>
      </section>
    `,
    bind() {
      document.querySelector("[data-sale-search]").addEventListener("input", event => {
        state.filters.saleSearch = event.target.value;
        render();
      });
      document.querySelectorAll("[data-add-cart]").forEach(button => {
        button.addEventListener("click", () => {
          const [type, id] = button.dataset.addCart.split(":");
          addToCart(type, Number(id));
        });
      });
      document.querySelectorAll("[data-remove-cart]").forEach(button => {
        button.addEventListener("click", () => {
          state.cart.splice(Number(button.dataset.removeCart), 1);
          render();
        });
      });
      document.querySelectorAll("[data-cart-qty]").forEach(input => {
        input.addEventListener("change", () => {
          state.cart[Number(input.dataset.cartQty)].quantity = Number(input.value);
          render();
        });
      });
      document.querySelector("#sale-form").addEventListener("submit", async event => {
        event.preventDefault();
        const payload = formData(event.currentTarget);
        const customer = state.data.customers.find(item => item.id === Number(payload.customerId));
        payload.customerName = customer?.name || "Cliente balcão";
        payload.items = state.cart;
        try {
          await api.sale(payload);
          state.cart = [];
          await refresh("Venda finalizada e estoque atualizado.");
        } catch (error) {
          const details = error.details?.length ? ` ${error.details.map(item => `${item.name}: precisa ${number(item.required)}, tem ${number(item.available)}`).join("; ")}` : "";
          toast(error.message + details, "error");
        }
      });
    }
  };
}

function renderPeople() {
  const personPanel = (title, resource, records) => `
    <div class="panel">
      <div class="cart-line"><h2>${title}</h2><button class="btn primary" data-new-person="${resource}">＋ Novo</button></div>
      <div class="grid">
        ${records.map(record => `
          <div class="list-item">
            <div class="cart-line">
              <div><strong>${escapeHtml(record.name)}</strong><br><span style="color:var(--muted)">${escapeHtml(record.phone || "")} ${escapeHtml(record.email || "")}</span></div>
              <button class="btn danger" data-delete-person="${resource}:${record.id}">×</button>
            </div>
            <span>${escapeHtml(record.notes || "")}</span>
          </div>
        `).join("") || emptyState("Nenhum cadastro", "Adicione registros para facilitar vendas e compras.")}
      </div>
    </div>
  `;
  return {
    html: `<section class="split">${personPanel("Fornecedores", "suppliers", state.data.suppliers)}${personPanel("Clientes", "customers", state.data.customers)}</section>`,
    bind() {
      document.querySelectorAll("[data-new-person]").forEach(button => button.addEventListener("click", () => openPersonModal(button.dataset.newPerson)));
      document.querySelectorAll("[data-delete-person]").forEach(button => button.addEventListener("click", () => {
        const [resource, id] = button.dataset.deletePerson.split(":");
        removeRecord(resource, Number(id));
      }));
    }
  };
}

function openPersonModal(resource) {
  const label = resource === "suppliers" ? "fornecedor" : "cliente";
  openModal(`Novo ${label}`, `
    <form id="person-form" class="form-grid">
      ${field("Nome", "name", "", "text", "required")}
      ${field("Telefone", "phone", "")}
      ${field("E-mail", "email", "email")}
      ${textarea("Observações", "notes", "")}
    </form>
  `, `
    <button class="btn ghost" data-close-modal>Cancelar</button>
    <button class="btn primary" form="person-form">Salvar</button>
  `);
  document.querySelectorAll("[data-close-modal]").forEach(button => button.addEventListener("click", closeModal));
  document.querySelector("#person-form").addEventListener("submit", async event => {
    event.preventDefault();
    try {
      await api.create(resource, formData(event.currentTarget));
      closeModal();
      await refresh("Cadastro salvo.");
    } catch (error) {
      toast(error.message, "error");
    }
  });
}

function renderReports() {
  const totalSales = state.data.sales.reduce((sum, sale) => sum + sale.total, 0);
  const totalCost = state.data.sales.reduce((sum, sale) => {
    return sum + sale.items.reduce((itemSum, saleItem) => {
      if (saleItem.type === "product") {
        const product = state.data.products.find(product => product.id === saleItem.id);
        return itemSum + (product?.costPrice || 0) * saleItem.quantity;
      }
      const composite = state.data.composites.find(comp => comp.id === saleItem.id);
      return itemSum + (composite?.costPrice || 0) * saleItem.quantity;
    }, 0);
  }, 0);
  return {
    actions: `<button class="btn ghost" data-export-products>Exportar produtos CSV</button><button class="btn ghost" data-export-sales>Exportar vendas CSV</button><button class="btn primary" data-print-labels>Imprimir etiquetas</button>`,
    html: `
      <section class="grid cards">
        <div class="panel metric"><span>Total vendido</span><strong>${money(totalSales)}</strong></div>
        <div class="panel metric"><span>Custo estimado</span><strong>${money(totalCost)}</strong></div>
        <div class="panel metric"><span>Lucro bruto estimado</span><strong>${money(totalSales - totalCost)}</strong></div>
        <div class="panel metric"><span>Vendas registradas</span><strong>${state.data.sales.length}</strong></div>
      </section>
      <section class="panel" style="margin-top:16px">
        <h2>Relatório de vendas</h2>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Nº</th><th>Data</th><th>Cliente</th><th>Pagamento</th><th>Itens</th><th>Total</th></tr></thead>
            <tbody>${[...state.data.sales].reverse().map(sale => `
              <tr>
                <td>#${sale.id}</td>
                <td>${dateTime(sale.createdAt)}</td>
                <td>${escapeHtml(sale.customerName)}</td>
                <td>${escapeHtml(sale.paymentMethod)}</td>
                <td>${escapeHtml(sale.items.map(item => `${item.quantity}x ${item.name}`).join(" | "))}</td>
                <td>${money(sale.total)}</td>
              </tr>
            `).join("") || `<tr><td colspan="6">${emptyState("Sem vendas", "As vendas finalizadas aparecerão aqui.")}</td></tr>`}</tbody>
          </table>
        </div>
      </section>
    `,
    bind() {
      document.querySelector("[data-export-products]").addEventListener("click", () => download("/api/export/products.csv"));
      document.querySelector("[data-export-sales]").addEventListener("click", () => download("/api/export/sales.csv"));
      document.querySelector("[data-print-labels]").addEventListener("click", printLabels);
    }
  };
}

function printLabels() {
  document.querySelector("#print-root").innerHTML = state.data.products.map(product => `
    <div class="label-card">
      <strong>${escapeHtml(product.name)}</strong><br>
      SKU: ${escapeHtml(product.sku)}<br>
      ${money(product.salePrice)}<br>
      Estoque: ${number(product.stock)} ${escapeHtml(product.unit)}
    </div>
  `).join("");
  window.print();
}

function renderSettings() {
  return {
    html: `
      <section class="split">
        <div class="panel">
          <h2>Preferências</h2>
          <form id="settings-form" class="form-grid">
            ${field("Nome da loja", "storeName", state.data.settings.storeName || "")}
            <label class="field"><span>Tema</span><select name="theme">${optionList(["light", "dark"], state.data.settings.theme || "light")}</select></label>
            <button class="btn primary">Salvar ajustes</button>
          </form>
        </div>
        <div class="panel">
          <h2>Backup local</h2>
          <p style="color:var(--muted)">O sistema cria um backup automático diário em <strong>database/backups</strong>. Você também pode gerar uma cópia manual.</p>
          <button class="btn primary" data-backup>Gerar backup agora</button>
        </div>
      </section>
    `,
    bind() {
      document.querySelector("#settings-form").addEventListener("submit", async event => {
        event.preventDefault();
        try {
          await api.settings(formData(event.currentTarget));
          await refresh("Ajustes salvos.");
        } catch (error) {
          toast(error.message, "error");
        }
      });
      document.querySelector("[data-backup]").addEventListener("click", async () => {
        try {
          const backup = await api.backup();
          toast(`Backup gerado: ${backup.name}`);
        } catch (error) {
          toast(error.message, "error");
        }
      });
    }
  };
}

document.addEventListener("submit", async event => {
  if (event.target.id !== "login-form") return;
  event.preventDefault();
  try {
    const result = await api.login(formData(event.target));
    state.user = result.user;
    localStorage.setItem("floricultura_user", JSON.stringify(result.user));
    await load();
    render();
  } catch (error) {
    toast(error.message, "error");
  }
});

load()
  .then(render)
  .catch(error => {
    app.innerHTML = `<div class="login-screen"><div class="login-card"><h1>Erro ao iniciar</h1><p>${escapeHtml(error.message)}</p></div></div>`;
  });
