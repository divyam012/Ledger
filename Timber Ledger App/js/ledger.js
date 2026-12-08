window.Ledger = (() => {
  function displayDimension(inches, unit) {
    const value = unit === "soot" ? Number(inches) * 8 : unit === "feet" ? Number(inches) / 12 : Number(inches);
    const suffix = unit === "soot" ? "st" : unit === "feet" ? "ft" : "in";
    return `${value.toFixed(3).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "")} ${suffix}`;
  }
  const BRANCHES = {
    num2: { folder:"Num2 - Local Sales", title:"Num 2 — Local Sales", type:"local" },
    num1p: { folder:"Num1_P - Shri Ram Saw Mill", title:"Num 1_P — Shri Ram Saw Mill", type:"gst" },
    num1r: { folder:"Num1_R - Eakansh Traders", title:"Num 1_R — Eakansh Traders", type:"gst" },
  };
  async function data(branchId) { const branch=BRANCHES[branchId]; const folder=await TimberStorage.branchFolder(branch.folder); const customers=await TimberStorage.readJson(folder,"customers.json",[]); const transactions=await TimberStorage.readJson(folder,"ledger.json",[]); let changed=false; for(const customer of customers){ if(!customer.folderName){ customer.folderName=String(customer.name||"Recipient").replace(/[<>:"/\\|?*\u0000-\u001F]/g," ").replace(/\s+/g," ").trim()||"Recipient"; changed=true; } } if(changed) await TimberStorage.writeJson(folder,"customers.json",customers); return {branch,folder,customers,transactions}; }
  async function save(folder, customers, transactions) { await TimberStorage.writeJson(folder,"customers.json",customers); await TimberStorage.writeJson(folder,"ledger.json",transactions); }
  function balance(transactions, id) { return transactions.filter(t=>t.customerId===id&&!t.deletedAt).reduce((total,t)=>total+(t.kind==="invoice"?t.amount:-t.amount),0); }
  async function upsertCustomer(branchId, customer) { const d=await data(branchId); const name=customer.name.trim(); if(!name) throw new Error("Customer name is required."); const existing=d.customers.find(c=>c.id===customer.id || c.name.toLowerCase()===name.toLowerCase()); if(existing) Object.assign(existing,customer,{id:existing.id,name,folderName:existing.folderName,updatedAt:new Date().toISOString()}); else d.customers.push({...customer,id:crypto.randomUUID(),name,folderName:name.replace(/[<>:"/\\|?*\u0000-\u001F]/g," ").replace(/\s+/g," ").trim()||"Recipient",createdAt:new Date().toISOString()}); await save(d.folder,d.customers,d.transactions); return existing || d.customers.at(-1); }
  async function payment(branchId, customerId, entry) { const amount=Number(entry.amount); if(!Number.isFinite(amount)||amount<=0) throw new Error("Payment amount must be greater than zero."); const d=await data(branchId); d.transactions.push({id:crypto.randomUUID(),customerId,kind:"payment",amount,date:entry.date,mode:entry.mode,note:entry.note||"",createdAt:new Date().toISOString()}); await save(d.folder,d.customers,d.transactions); }
  async function updatePayment(branchId, entryId, changes) { const d=await data(branchId); const entry=d.transactions.find(t=>t.id===entryId&&t.kind==="payment"&&!t.deletedAt); if(!entry) throw new Error("Payment not found."); Object.assign(entry,{amount:Number(changes.amount),date:changes.date,mode:changes.mode,note:changes.note||"",updatedAt:new Date().toISOString()}); await save(d.folder,d.customers,d.transactions); }
  async function archivePayment(branchId, entryId) { const d=await data(branchId); const entry=d.transactions.find(t=>t.id===entryId&&t.kind==="payment"&&!t.deletedAt); if(!entry) throw new Error("Payment not found."); entry.deletedAt=new Date().toISOString(); await save(d.folder,d.customers,d.transactions); const archive=await TimberStorage.deletedFolder(d.branch.folder,"Ledger records"); const records=await TimberStorage.readJson(archive,"deleted-payments.json",[]); records.push({...entry,archivedAt:entry.deletedAt}); await TimberStorage.writeJson(archive,"deleted-payments.json",records); }
  async function invoice(branchId, customerId, invoice, suppliedPdf = null) {
    const d=await data(branchId);
    const customer=d.customers.find(entry=>entry.id===customerId);
    const total=Number(invoice.total);
    if(!customer) throw new Error("Customer record not found.");
    if(!invoice?.id || !Array.isArray(invoice.items) || !invoice.items.length || !Number.isFinite(total) || total<0) throw new Error("Invoice data is incomplete or invalid.");
    const folders = await TimberStorage.customerFolders(d.branch.folder, customer);
    const stamp = new Date(invoice.createdAt || Date.now()).toISOString().replace(/[:.]/g, "-");
    await TimberStorage.writeJson(folders.invoiceJson, `${stamp}.json`, invoice);
    if (invoice.kind !== "gst") {
    const history = await TimberStorage.readJson(folders.analytics, "invoice-history.json", {
      recipientName: invoice.customerName,
      invoices: [],
    });
    if (!history.invoices.some((entry) => entry.id === invoice.id)) {
      history.invoices.push(invoice);
    }
    history.updatedAt = new Date().toISOString();
    await TimberStorage.writeJson(folders.analytics, "invoice-history.json", history);

    const itemTotals = {};
    for (const savedInvoice of history.invoices) {
      for (const item of savedInvoice.items || []) {
        const key = item.kind === "sawdust" ? "sawdust" : [item.lengthInches, item.breadthInches, item.thicknessInches, item.sootLess || "none"]
          .map((value) => Number(value || 0).toFixed(6))
          .join("|");
        if (!itemTotals[key]) {
          itemTotals[key] = {
            key,
            lengthInches: item.lengthInches,
            breadthInches: item.breadthInches,
            thicknessInches: item.thicknessInches,
            sootLess: item.sootLess || "none",
            pieces: 0,
            weight: 0,
            preTaxTotal: 0,
            lastOrderedAt: savedInvoice.createdAt,
          };
        }
        itemTotals[key].pieces += Number(item.pieces) || 0;
        itemTotals[key].weight += Number(item.weight) || 0;
        itemTotals[key].preTaxTotal += Number(item.total) || 0;
        if (new Date(savedInvoice.createdAt || savedInvoice.date) > new Date(itemTotals[key].lastOrderedAt || 0)) itemTotals[key].lastOrderedAt = savedInvoice.createdAt || savedInvoice.date;
      }
    }
    await TimberStorage.writeJson(folders.analytics, "item-totals.json", {
      recipientName: invoice.customerName,
      updatedAt: new Date().toISOString(),
      items: Object.values(itemTotals),
    });
    }
    if (window.jspdf) {
      if (suppliedPdf) await TimberStorage.writeFile(folders.invoices, `${stamp}.pdf`, suppliedPdf);
      else {
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF();
      doc.setFontSize(13);
      doc.text(`Chintu / ${invoice.customerName}`, 20, 22);
      doc.text(`Date: ${new Date(invoice.createdAt || Date.now()).toLocaleDateString("en-GB")}`, 155, 22);
      doc.line(20, 30, 190, 30);
      doc.text("PARTICULARS", 20, 40);
      doc.text("Rate", 140, 40);
      doc.text("Amount (Rs)", 165, 40);
      let y = 52;
      for (const item of invoice.items || []) {
        const description = item.kind === "sawdust"
          ? `Saw Dust — ${item.weight} Qtl @ ₹ ${item.rate}`
          : `${displayDimension(item.lengthInches, item.lengthUnit)} x ${displayDimension(item.breadthInches, item.breadthUnit)} x ${displayDimension(item.thicknessInches, item.thicknessUnit)}, ${item.pieces} pcs`;
        doc.text(description, 20, y);
        doc.text(String(item.rate), 140, y);
        doc.text(String(item.total), 165, y);
        y += 9;
      }
      if (invoice.bundles > 0) {
        doc.text(`Bundles (${invoice.bundles} x 4)`, 20, y);
        doc.text(String(invoice.bundles * 4), 165, y);
        y += 9;
      }
      doc.line(20, y, 190, y);
      y += 9;
      doc.text("Taxable amount", 120, y);
      doc.text(String(invoice.taxableAmount), 165, y);
      y += 8;
      if (invoice.taxRate > 0) {
        if (invoice.taxType === "igst") {
          doc.text(`IGST (${invoice.taxRate}%)`, 120, y);
          doc.text(String(invoice.taxAmount), 165, y);
          y += 8;
        } else {
          doc.text(`CGST (${invoice.taxRate / 2}%)`, 120, y);
          doc.text(String(invoice.taxAmount / 2), 165, y);
          y += 8;
          doc.text(`SGST (${invoice.taxRate / 2}%)`, 120, y);
          doc.text(String(invoice.taxAmount / 2), 165, y);
          y += 8;
        }
      }
      doc.line(20, y, 190, y);
      y += 9;
      doc.setFont("times", "bold");
      doc.text("Total", 140, y);
      doc.text(String(invoice.total), 165, y);
      await TimberStorage.writeFile(folders.invoices, `${stamp}.pdf`, doc.output("blob"));
      }
    }
    // The ledger is deliberately the last write: a failed file save never creates a ledger-only invoice.
    d.transactions.push({id:crypto.randomUUID(),customerId,kind:"invoice",amount:total,date:invoice.date,invoiceId:invoice.id,note:invoice.note||"",createdAt:new Date().toISOString()});
    await save(d.folder,d.customers,d.transactions);
  }
  return { BRANCHES, data, balance, upsertCustomer, payment, updatePayment, archivePayment, invoice };
})();
