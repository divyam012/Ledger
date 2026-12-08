window.TimberStorage = (() => {
  const DB_NAME = "timber-ledger-app";
  const STORE = "handles";
  let rootHandle = null;

  function openDb() { return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }); }
  async function saveHandle(handle) { const db = await openDb(); await new Promise((resolve,reject) => { const tx=db.transaction(STORE,"readwrite"); tx.objectStore(STORE).put(handle,"root"); tx.oncomplete=resolve; tx.onerror=()=>reject(tx.error); }); db.close(); }
  async function getRoot() { if (rootHandle) return rootHandle; try { const db=await openDb(); rootHandle=await new Promise((resolve,reject)=>{const r=db.transaction(STORE).objectStore(STORE).get("root");r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>reject(r.error);});db.close();return rootHandle;} catch { return null; } }
  async function chooseRoot() { if (!window.showDirectoryPicker) throw new Error("Use Chrome or Edge to choose an invoice folder."); rootHandle=await window.showDirectoryPicker({mode:"readwrite"}); await saveHandle(rootHandle); return rootHandle; }
  async function writable(handle) { const options={mode:"readwrite"}; return (await handle.queryPermission(options))==="granted" || (await handle.requestPermission(options))==="granted"; }
  async function branchFolder(branch) { const root=await getRoot(); if (!root) throw new Error("Choose the Timber Ledger root folder first."); if (!await writable(root)) throw new Error("Folder permission was not granted."); return root.getDirectoryHandle(branch,{create:true}); }
  async function readJson(folder, name, fallback) { try { const h=await folder.getFileHandle(name); return JSON.parse(await (await h.getFile()).text()); } catch { return fallback; } }
  async function writeJson(folder, name, value) { const h=await folder.getFileHandle(name,{create:true}); const w=await h.createWritable(); await w.write(JSON.stringify(value,null,2)); await w.close(); }
  function safeFolderName(value) { return String(value).replace(/[<>:"/\\|?*\u0000-\u001F]/g, " ").replace(/\s+/g, " ").trim() || "Recipient"; }
  async function customerFolders(branch, customer) {
    const branchHandle = await branchFolder(branch);
    const customers = await branchHandle.getDirectoryHandle("Customers", { create: true });
    // folderName is set once and never changes when the customer is renamed.
    const folderName = typeof customer === "string" ? safeFolderName(customer) : safeFolderName(customer.folderName || customer.name);
    const customerFolder = await customers.getDirectoryHandle(folderName, { create: true });
    return {
      customer: customerFolder,
      invoices: await customerFolder.getDirectoryHandle("Invoices", { create: true }),
      invoiceJson: await customerFolder.getDirectoryHandle("Invoice JSON", { create: true }),
      analytics: await customerFolder.getDirectoryHandle("Analytics", { create: true }),
    };
  }
  async function writeFile(folder, name, value) { const h=await folder.getFileHandle(name,{create:true}); const w=await h.createWritable(); await w.write(value); await w.close(); }
  async function deletedFolder(branch, category) { const folder=await branchFolder(branch); const deleted=await folder.getDirectoryHandle("_Deleted",{create:true}); return deleted.getDirectoryHandle(category,{create:true}); }
  return { getRoot, chooseRoot, branchFolder, readJson, writeJson, customerFolders, writeFile, deletedFolder };
})();
