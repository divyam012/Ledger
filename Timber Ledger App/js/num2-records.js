window.Num2Records = (() => {
  const $ = (selector) => document.querySelector(selector);
  const money = (amount) => `₹ ${Number(amount || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  const today = () => new Date().toISOString().slice(0, 10);
  const clean = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[character]));
  const trimNumber = (value) => Number(value || 0).toFixed(3).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");

  const dimension = (inches, unit) => {
    const value = unit === "soot" ? Number(inches) * 8 : unit === "feet" ? Number(inches) / 12 : Number(inches);
    return `${trimNumber(value)} ${unit === "soot" ? "st" : unit === "feet" ? "ft" : "in"}`;
  };
  const itemText = (item) => item.kind === "sawdust"
    ? `Saw Dust — ${trimNumber(item.weight)} Qtl @ ₹ ${money(item.rate).replace("₹ ", "")}`
    : `${dimension(item.lengthInches, item.lengthUnit)} × ${dimension(item.breadthInches, item.breadthUnit)} × ${dimension(item.thicknessInches, item.thicknessUnit)}, ${item.pieces} pcs`;

  const tabs = (active) => `<div class="tabs"><a href="#/num2/dashboard">Dashboard</a><a class="${active === "customers" ? "active" : ""}" href="#/num2/customers">Customers</a><a class="${active === "ledger" ? "active" : ""}" href="#/num2/ledger">Ledger</a><a href="#/num2/analytics">Analytics</a><a href="#/num2/billing">Local Billing</a></div>`;

  function closeModal() { document.getElementById("recordModal")?.remove(); }
  function openModal(title, body) {
    closeModal();
    document.body.insertAdjacentHTML("beforeend", `<div class="modal-overlay" id="recordModal"><section class="modal-card" role="dialog" aria-modal="true" aria-label="${clean(title)}"><div class="modal-head"><h2>${clean(title)}</h2><button class="icon-btn" id="closeModal" title="Close" aria-label="Close">×</button></div>${body}</section></div>`);
    $("#closeModal").onclick = closeModal;
    $("#recordModal").onclick = (event) => { if (event.target.id === "recordModal") closeModal(); };
  }

  async function findInvoice(data, customer, invoiceId) {
    const folders = await TimberStorage.customerFolders(data.branch.folder, customer);
    const history = await TimberStorage.readJson(folders.analytics, "invoice-history.json", { invoices: [] });
    return (history.invoices || []).find((invoice) => invoice.id === invoiceId);
  }

  function invoiceMarkup(invoice) {
    const gst = Number(invoice.taxRate || 0);
    const selectedTax = !gst ? "" : invoice.taxType === "igst"
      ? `<div class="invoice-total-row"><span>IGST (${gst}%)</span><strong>${money(invoice.taxAmount)}</strong></div>`
      : `<div class="invoice-total-row"><span>CGST (${gst / 2}%)</span><strong>${money(Number(invoice.taxAmount) / 2)}</strong></div><div class="invoice-total-row"><span>SGST (${gst / 2}%)</span><strong>${money(Number(invoice.taxAmount) / 2)}</strong></div>`;
    return `<div class="invoice-preview"><div class="invoice-preview-head"><div><strong>Chintu / ${clean(invoice.customerName)}</strong><div class="muted">Local sales invoice</div></div><div>Date: ${clean(invoice.date || new Date(invoice.createdAt).toLocaleDateString("en-GB"))}</div></div><table class="table"><thead><tr><th>Particulars</th><th>Rate</th><th>Amount</th></tr></thead><tbody>${(invoice.items || []).map((item) => `<tr><td>${clean(itemText(item))}</td><td>${money(item.rate)}</td><td>${money(item.total)}</td></tr>`).join("")}${Number(invoice.bundles) > 0 ? `<tr><td>Bundles (${invoice.bundles} × ₹4)</td><td>—</td><td>${money(Number(invoice.bundles) * 4)}</td></tr>` : ""}</tbody></table><div class="invoice-totals"><div class="invoice-total-row"><span>Taxable amount</span><strong>${money(invoice.taxableAmount)}</strong></div>${selectedTax}<div class="invoice-total-row final"><span>Grand total</span><strong>${money(invoice.total)}</strong></div></div></div>`;
  }

  async function viewInvoice(invoiceId, customerId) {
    const data = await Ledger.data("num2");
    const customer = data.customers.find((entry) => entry.id === customerId);
    if (!customer) return alert("Customer record not found.");
    const invoice = await findInvoice(data, customer, invoiceId);
    if (!invoice) return alert("The saved invoice details could not be found.");
    openModal(`Invoice — ${customer.name}`, invoiceMarkup(invoice));
  }

  async function renderCustomerPage(customerId) {
    const data = await Ledger.data("num2");
    const customer = data.customers.find((entry) => entry.id === customerId);
    if (!customer) { location.hash = "#/num2/customers"; return; }
    const entries = data.transactions.filter((entry) => entry.customerId === customerId && !entry.deletedAt)
      .sort((a, b) => `${a.date}|${a.createdAt}`.localeCompare(`${b.date}|${b.createdAt}`));
    let running = 0;
    const rows = entries.map((entry) => {
      running += entry.kind === "invoice" ? Number(entry.amount) : -Number(entry.amount);
      const detail = entry.kind === "payment" ? `${entry.mode || "Payment"}${entry.note ? ` — ${entry.note}` : ""}` : "Invoice record";
      return `<tr class="statement-entry" data-kind="${entry.kind}" data-date="${clean(entry.date)}"><td>${clean(entry.date)}</td><td>${entry.kind === "invoice" ? "Invoice" : "Payment"}</td><td class="${entry.kind === "invoice" ? "negative" : "positive"}">${entry.kind === "invoice" ? "+" : "−"}${money(entry.amount)}</td><td>${clean(detail)}</td><td>${money(running)}</td><td>${entry.kind === "invoice" ? `<button class="icon-btn view-invoice" data-invoice="${entry.invoiceId}" title="View invoice" aria-label="View invoice">👁</button>` : ""}</td></tr>`;
    }).join("");
    $("#app").innerHTML = `<div class="page-head"><div><a class="back-link" href="#/num2/customers">← Back to customers</a><h1>${clean(customer.name)}</h1><p class="muted">Customer statement</p></div></div><section class="card"><div class="statement-summary"><span>Phone: ${clean(customer.phone || "—")}</span><strong>Current pending: ${money(running)}</strong></div><div class="statement-filters"><label>Entry type<select id="statementType"><option value="all">All entries</option><option value="invoice">Invoices only</option><option value="payment">Payments only</option></select></label><label>From date<input id="statementFrom" type="date"></label><label>To date<input id="statementTo" type="date"></label><button class="secondary" id="clearStatementFilters" type="button">Clear filters</button></div><div class="table-wrap"><table class="table statement-table"><thead><tr><th>Date</th><th>Type</th><th>Amount</th><th>Details</th><th>Balance</th><th></th></tr></thead><tbody>${rows || `<tr><td colspan="6" class="muted">No invoices or payments yet.</td></tr>`}</tbody></table></div><p class="muted filter-empty" id="filterEmpty" hidden>No entries match these filters.</p></section>`;
    document.querySelectorAll(".view-invoice").forEach((button) => button.onclick = () => viewInvoice(button.dataset.invoice, customerId));
    const filterEntries = () => {
      const kind = $("#statementType").value;
      const from = $("#statementFrom").value;
      const to = $("#statementTo").value;
      let visible = 0;
      document.querySelectorAll(".statement-entry").forEach((row) => {
        const matches = (kind === "all" || row.dataset.kind === kind) && (!from || row.dataset.date >= from) && (!to || row.dataset.date <= to);
        row.hidden = !matches;
        if (matches) visible += 1;
      });
      $("#filterEmpty").hidden = visible > 0 || !entries.length;
    };
    ["#statementType", "#statementFrom", "#statementTo"].forEach((selector) => $(selector).onchange = filterEntries);
    $("#clearStatementFilters").onclick = () => { $("#statementType").value = "all"; $("#statementFrom").value = ""; $("#statementTo").value = ""; filterEntries(); };
  }

  async function renderCustomers() {
    const data = await Ledger.data("num2");
    $("#app").innerHTML = `<div class="page-head"><div><h1>Num 2 — Customers</h1><p class="muted">Customer profiles and their complete sales/payment statements.</p></div></div>${tabs("customers")}<section class="card"><h2>Add customer</h2><form id="customerForm" class="form-grid"><label>Name<input name="name" required></label><label>Phone<input name="phone"></label><button>Add customer</button></form></section><section class="card" style="margin-top:18px"><h2>Customers</h2><div class="table-wrap"><table class="table"><thead><tr><th>Name</th><th>Phone</th><th>Pending</th><th class="actions-column"></th></tr></thead><tbody>${data.customers.map((customer) => `<tr><td><button class="link-button open-customer" data-customer="${customer.id}">${clean(customer.name)}</button></td><td>${clean(customer.phone || "—")}</td><td>${money(Ledger.balance(data.transactions, customer.id))}</td><td class="row-actions"><button class="icon-btn open-customer" data-customer="${customer.id}" title="View statement" aria-label="View ${clean(customer.name)} statement">👁</button><button class="icon-btn edit-customer" data-customer="${customer.id}" title="Edit customer" aria-label="Edit ${clean(customer.name)}">✎</button></td></tr>`).join("") || `<tr><td colspan="4" class="muted">Add your first customer to begin.</td></tr>`}</tbody></table></div></section>`;
    $("#customerForm").onsubmit = async (event) => { event.preventDefault(); await Ledger.upsertCustomer("num2", Object.fromEntries(new FormData(event.target))); renderCustomers(); };
    document.querySelectorAll(".open-customer").forEach((button) => button.onclick = () => { location.hash = `#/num2/customer/${button.dataset.customer}`; });
    document.querySelectorAll(".edit-customer").forEach((button) => button.onclick = async () => {
      const customer = data.customers.find((entry) => entry.id === button.dataset.customer);
      const name = prompt("Customer name:", customer.name);
      if (name === null) return;
      const phone = prompt("Phone number:", customer.phone || "");
      if (phone === null) return;
      await Ledger.upsertCustomer("num2", { ...customer, name, phone });
      renderCustomers();
    });
  }

  async function renderLedger() {
    const data = await Ledger.data("num2");
    const entries = data.transactions.filter((entry) => !entry.deletedAt)
      .sort((a, b) => `${b.date}|${b.createdAt}`.localeCompare(`${a.date}|${a.createdAt}`));
    $("#app").innerHTML = `<div class="page-head"><div><h1>Num 2 — Ledger</h1><p class="muted">Invoices add to a customer's pending amount; payments reduce it.</p></div></div>${tabs("ledger")}<section class="card"><h2>Record payment</h2><form id="paymentForm" class="form-grid"><label>Customer<select name="customerId" required><option value="">Select recipient</option>${data.customers.map((customer) => `<option value="${customer.id}">${clean(customer.name)}</option>`).join("")}</select></label><label>Date<input type="date" name="date" value="${today()}" required></label><label>Amount<input type="number" name="amount" min="0" step="any" required></label><label>Mode<select name="mode"><option>Cash</option><option>UPI</option><option>Bank transfer</option><option>Cheque</option></select></label><label>Note<input name="note"></label><button>Record payment</button></form></section><section class="card" style="margin-top:18px"><h2>All entries</h2><div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Recipient</th><th>Type</th><th>Amount</th><th>Details</th><th class="actions-column"></th></tr></thead><tbody>${entries.map((entry) => { const customer = data.customers.find((item) => item.id === entry.customerId); return `<tr><td>${clean(entry.date)}</td><td><button class="link-button open-customer" data-customer="${entry.customerId}">${clean(customer?.name || "Unknown")}</button></td><td>${entry.kind === "invoice" ? "Invoice" : "Payment"}</td><td class="${entry.kind === "invoice" ? "negative" : "positive"}">${entry.kind === "invoice" ? "+" : "−"}${money(entry.amount)}</td><td>${entry.kind === "invoice" ? "Invoice record" : `${clean(entry.mode || "Payment")}${entry.note ? ` — ${clean(entry.note)}` : ""}`}</td><td class="row-actions">${entry.kind === "invoice" ? `<button class="icon-btn view-invoice" data-customer="${entry.customerId}" data-invoice="${entry.invoiceId}" title="View invoice" aria-label="View invoice">👁</button>` : ""}</td></tr>`; }).join("") || `<tr><td colspan="6" class="muted">No entries yet.</td></tr>`}</tbody></table></div></section>`;
    $("#paymentForm").onsubmit = async (event) => { event.preventDefault(); const value = Object.fromEntries(new FormData(event.target)); await Ledger.payment("num2", value.customerId, value); renderLedger(); };
    document.querySelectorAll(".open-customer").forEach((button) => button.onclick = () => { location.hash = `#/num2/customer/${button.dataset.customer}`; });
    document.querySelectorAll(".view-invoice").forEach((button) => button.onclick = () => viewInvoice(button.dataset.invoice, button.dataset.customer));
  }

  return { renderCustomers, renderLedger, renderCustomerPage };
})();
