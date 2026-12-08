window.Num2Analytics = (() => {
  const $ = (s) => document.querySelector(s);
  const money = (n) => `₹ ${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  const dimension = (valueInches, selectedUnit) => {
    const value = selectedUnit === "soot"
      ? Number(valueInches) * 8
      : selectedUnit === "feet"
        ? Number(valueInches) / 12
        : Number(valueInches);
    const unit = selectedUnit === "soot" ? "st" : selectedUnit === "feet" ? "ft" : "in";
    return `${value.toFixed(3).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "")} ${unit}`;
  };
  const measure = (item) => item.kind === "sawdust"
    ? "Saw Dust"
    : `${dimension(item.lengthInches, item.lengthUnit)} × ${dimension(item.breadthInches, item.breadthUnit)} × ${dimension(item.thicknessInches, item.thicknessUnit)}`;
  async function loadInvoices() {
    const data = await Ledger.data("num2");
    const invoices = [];
    for (const customer of data.customers) {
      const folders = await TimberStorage.customerFolders(data.branch.folder, customer);
      const history = await TimberStorage.readJson(folders.analytics, "invoice-history.json", { invoices: [] });
      for (const invoice of history.invoices || []) invoices.push(invoice);
    }
    return invoices;
  }
  function filter(invoices, range) {
    if (range === "all") return invoices;
    const now = new Date();
    const start = new Date(now); start.setHours(0,0,0,0);
    if (range === "7days") start.setDate(start.getDate() - 6);
    if (range === "month") start.setDate(1);
    return invoices.filter((invoice) => new Date(invoice.createdAt || invoice.date) >= start);
  }
  async function render() {
    const all = await loadInvoices();
    $("#app").innerHTML = `<div class="page-head"><div><h1>Num 2 — Analytics</h1><p class="muted">Local sales only; independent from both Num1 branches.</p></div></div><div class="tabs"><a href="#/num2/dashboard">Dashboard</a><a href="#/num2/customers">Customers</a><a href="#/num2/ledger">Ledger</a><a class="active" href="#/num2/analytics">Analytics</a><a href="#/num2/billing">Local Billing</a></div><div class="row" style="margin-bottom:18px"><select id="range" class="other"><option value="today">Today</option><option value="7days">Last 7 days</option><option value="month">This month</option><option value="all">All time</option></select></div><div id="analytics"></div>`;
    const draw = () => {
      const invoices = filter(all, $("#range").value);
      const totals = {};
      for (const invoice of invoices) for (const item of invoice.items || []) {
        const key = item.kind === "sawdust" ? `dust|${item.rate}` : `${item.lengthInches}|${item.breadthInches}|${item.thicknessInches}|${item.sootLess || "none"}`;
        if (!totals[key]) totals[key] = { label: measure(item), unit: item.kind === "sawdust" ? "Qtl" : "pcs", quantity: 0, amount: 0, last: invoice.createdAt || invoice.date };
        totals[key].quantity += item.kind === "sawdust" ? Number(item.weight) : Number(item.pieces);
        totals[key].amount += Number(item.total) || 0;
        const orderedAt = invoice.createdAt || invoice.date;
        if (new Date(orderedAt) > new Date(totals[key].last || 0)) totals[key].last = orderedAt;
      }
      const sales = invoices.reduce((sum, invoice) => sum + Number(invoice.total || 0), 0);
      $("#analytics").innerHTML = `<div class="card-grid"><div class="card"><div class="muted">Invoices</div><div class="metric">${invoices.length}</div></div><div class="card"><div class="muted">Invoice value</div><div class="metric">${money(sales)}</div></div><div class="card"><div class="muted">Different items</div><div class="metric">${Object.keys(totals).length}</div></div></div><section class="card" style="margin-top:18px"><h2>Item totals</h2>${Object.keys(totals).length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Measurement / item</th><th>Quantity</th><th>Pre-tax total</th><th>Last ordered</th></tr></thead><tbody>${Object.values(totals).sort((a,b)=>b.quantity-a.quantity).map(item => `<tr><td>${item.label}</td><td>${item.quantity} ${item.unit}</td><td>${money(item.amount)}</td><td>${new Date(item.last).toLocaleDateString("en-GB")}</td></tr>`).join("")}</tbody></table></div>` : `<div class="empty">No saved invoices in this period.</div>`}</section>`;
    };
    $("#range").onchange = draw; draw();
  }
  return { render };
})();
