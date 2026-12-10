import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { INITIAL_PRODUCTS } from '../constants';
import type { CashOperation, CashSession, Product, Purchase, PurchaseItem, RegisterSession, Sale, SaleItem, SalePayment, SaleReturn, SaleReturnItem, SaleVoid, StockMovement, Supplier, SupplierPayment } from '../types';
import { getCashPaymentAmount, getSalePaymentBreakdown, roundMoney } from '../utils/payments';

interface MetaRecord {
  key: string;
  value: unknown;
}

interface KioskDB extends DBSchema {
  products: { key: string; value: Product };
  sales: { key: string; value: Sale };
  registers: { key: string; value: RegisterSession };
  voids: { key: string; value: SaleVoid };
  saleReturns: { key: string; value: SaleReturn };
  movements: { key: string; value: StockMovement };
  suppliers: { key: string; value: Supplier };
  purchases: { key: string; value: Purchase };
  supplierPayments: { key: string; value: SupplierPayment };
  cashSessions: { key: string; value: CashSession };
  cashOperations: { key: string; value: CashOperation };
  meta: { key: string; value: MetaRecord };
}

export interface KioskData {
  products: Product[];
  sales: Sale[];
  registers: RegisterSession[];
  voids: SaleVoid[];
  saleReturns: SaleReturn[];
  movements: StockMovement[];
  suppliers: Supplier[];
  purchases: Purchase[];
  supplierPayments: SupplierPayment[];
  cashSessions: CashSession[];
  cashOperations: CashOperation[];
}

export interface KioskBackup extends KioskData {
  format: 'luxekiosko-backup';
  version: number;
  createdAt: string;
}

const DB_NAME = 'luxekiosko-local';
const DB_VERSION = 6;
const LEGACY_KEYS = {
  products: 'kiosk_products',
  sales: 'kiosk_sales',
  registers: 'kiosk_registers',
} as const;

const INITIAL_REGISTERS: RegisterSession[] = [
  { id: '1', name: 'Terminal 01', cart: [], balance: 0 },
  { id: '2', name: 'Terminal 02', cart: [], balance: 0 },
  { id: '3', name: 'Terminal 03', cart: [], balance: 0 },
  { id: '4', name: 'Terminal 04', cart: [], balance: 0 },
  { id: '5', name: 'Terminal 05', cart: [], balance: 0 },
];

let dbPromise: Promise<IDBPDatabase<KioskDB>> | undefined;

function getDB() {
  if (!dbPromise) {
    dbPromise = openDB<KioskDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('products')) db.createObjectStore('products', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('sales')) db.createObjectStore('sales', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('registers')) db.createObjectStore('registers', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('voids')) db.createObjectStore('voids', { keyPath: 'saleId' });
        if (!db.objectStoreNames.contains('saleReturns')) db.createObjectStore('saleReturns', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('movements')) db.createObjectStore('movements', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('suppliers')) db.createObjectStore('suppliers', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('purchases')) db.createObjectStore('purchases', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('supplierPayments')) db.createObjectStore('supplierPayments', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('cashSessions')) db.createObjectStore('cashSessions', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('cashOperations')) db.createObjectStore('cashOperations', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
      },
    });
  }
  return dbPromise;
}

function readLegacy<T>(key: string): T[] | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const value = JSON.parse(raw);
    return Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

async function initializeDatabase(db: IDBPDatabase<KioskDB>) {
  const legacyProducts = readLegacy<Product>(LEGACY_KEYS.products);
  const legacySales = readLegacy<Sale>(LEGACY_KEYS.sales)?.map((sale: any) => ({
    ...sale,
    timestamp: new Date(sale.timestamp),
  }));
  const legacyRegisters = readLegacy<RegisterSession>(LEGACY_KEYS.registers);
  const tx = db.transaction(['products', 'sales', 'registers', 'meta'], 'readwrite');
  const migrated = await tx.objectStore('meta').get('legacy-data-migrated-v1');

  if (!migrated) {
    const productsStore = tx.objectStore('products');
    const salesStore = tx.objectStore('sales');
    const registersStore = tx.objectStore('registers');
    const [productCount, saleCount, registerCount] = await Promise.all([
      productsStore.count(), salesStore.count(), registersStore.count(),
    ]);

    if (productCount === 0 && legacyProducts) {
      for (const record of legacyProducts) productsStore.put(record);
    }
    if (saleCount === 0 && legacySales) {
      for (const record of legacySales) salesStore.put(record);
    }
    if (registerCount === 0 && legacyRegisters) {
      for (const record of legacyRegisters) registersStore.put(record);
    }
    tx.objectStore('meta').put({ key: 'legacy-data-migrated-v1', value: true });
  }
  await tx.done;

  const reconcileTx = db.transaction(['sales', 'registers', 'meta'], 'readwrite');
  const reconciled = await reconcileTx.objectStore('meta').get('cash-balance-reconciled-v2');
  if (!reconciled) {
    const [allSales, allRegisters] = await Promise.all([
      reconcileTx.objectStore('sales').getAll(),
      reconcileTx.objectStore('registers').getAll(),
    ]);
    const cashTotals = new Map<string, number>();
    for (const sale of allSales) {
      const cashPaid = getCashPaymentAmount(sale);
      if (cashPaid > 0) cashTotals.set(sale.registerId, (cashTotals.get(sale.registerId) || 0) + cashPaid);
    }
    for (const register of allRegisters) {
      await reconcileTx.objectStore('registers').put({ ...register, balance: cashTotals.get(register.id) || 0 });
    }
    await reconcileTx.objectStore('meta').put({ key: 'cash-balance-reconciled-v2', value: true });
  }
  await reconcileTx.done;

  const seedTx = db.transaction(['products', 'registers', 'meta'], 'readwrite');
  const alreadySeeded = await seedTx.objectStore('meta').get('initial-data-seeded-v1');
  if (!alreadySeeded) {
    const [productCount, registerCount] = await Promise.all([
      seedTx.objectStore('products').count(), seedTx.objectStore('registers').count(),
    ]);
    if (productCount === 0) {
      for (const product of INITIAL_PRODUCTS) await seedTx.objectStore('products').put(product);
    }
    if (registerCount === 0) {
      for (const register of INITIAL_REGISTERS) await seedTx.objectStore('registers').put(register);
    }
    await seedTx.objectStore('meta').put({ key: 'initial-data-seeded-v1', value: true });
  }
  await seedTx.done;
}

export async function loadKioskData(): Promise<KioskData> {
  const db = await getDB();
  await initializeDatabase(db);
  const tx = db.transaction(['products', 'sales', 'registers', 'voids', 'saleReturns', 'movements', 'suppliers', 'purchases', 'supplierPayments', 'cashSessions', 'cashOperations'], 'readonly');
  const [products, sales, registers, voids, saleReturns, movements, suppliers, purchases, supplierPayments, cashSessions, cashOperations] = await Promise.all([
    tx.objectStore('products').getAll(),
    tx.objectStore('sales').getAll(),
    tx.objectStore('registers').getAll(),
    tx.objectStore('voids').getAll(),
    tx.objectStore('saleReturns').getAll(),
    tx.objectStore('movements').getAll(),
    tx.objectStore('suppliers').getAll(),
    tx.objectStore('purchases').getAll(),
    tx.objectStore('supplierPayments').getAll(),
    tx.objectStore('cashSessions').getAll(),
    tx.objectStore('cashOperations').getAll(),
  ]);
  await tx.done;
  return {
    products,
    sales: sales.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()),
    registers,
    voids,
    saleReturns: saleReturns.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()),
    movements: movements.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()),
    suppliers: suppliers.sort((a, b) => a.name.localeCompare(b.name, 'es-AR')),
    purchases: purchases.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()),
    supplierPayments: supplierPayments.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()),
    cashSessions: cashSessions.sort((a, b) => new Date(b.openedAt).getTime() - new Date(a.openedAt).getTime()),
    cashOperations: cashOperations.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()),
  };
}

export async function saveSupplier(supplier: Supplier): Promise<void> {
  const name = supplier.name.trim();
  if (name.length < 2) throw new Error('El proveedor debe tener un nombre válido.');
  if (name.length > 120 || supplier.phone.length > 80 || supplier.notes.length > 500) throw new Error('Revisá los datos: algún campo es demasiado largo.');
  const db = await getDB();
  const tx = db.transaction('suppliers', 'readwrite');
  const store = tx.objectStore('suppliers');
  const existing = await store.getAll();
  if (existing.some(item => item.name.trim().toLocaleLowerCase('es-AR') === name.toLocaleLowerCase('es-AR'))) {
    await tx.done;
    throw new Error('Ya existe un proveedor con ese nombre.');
  }
  await store.add({ ...supplier, name });
  await tx.done;
}

export async function receivePurchase(
  supplierId: string,
  requestedItems: PurchaseItem[],
  noteInput: string,
): Promise<Purchase> {
  if (!requestedItems.length) throw new Error('Agregá al menos un producto a la compra.');
  const note = noteInput.trim();
  if (note.length > 300) throw new Error('La nota no puede superar los 300 caracteres.');
  const quantities = new Map<string, { quantity: number; unitCost: number }>();
  for (const item of requestedItems) {
    if (!item.productId || !Number.isInteger(item.quantity) || item.quantity <= 0 ||
        !Number.isFinite(item.unitCost) || item.unitCost < 0) {
      throw new Error('Hay un producto con cantidad o costo inválido.');
    }
    const current = quantities.get(item.productId);
    if (current && current.unitCost !== item.unitCost) throw new Error('Cada producto debe tener un único costo unitario por compra.');
    quantities.set(item.productId, { quantity: (current?.quantity || 0) + item.quantity, unitCost: item.unitCost });
  }

  const db = await getDB();
  const tx = db.transaction(['suppliers', 'products', 'purchases', 'movements'], 'readwrite');
  try {
    const supplier = await tx.objectStore('suppliers').get(supplierId);
    if (!supplier) throw new Error('Seleccioná un proveedor válido.');
    const productsStore = tx.objectStore('products');
    const pairs = await Promise.all([...quantities.keys()].map(async id => [id, await productsStore.get(id)] as const));
    const productsById = new Map(pairs);
    const purchaseItems: PurchaseItem[] = [];
    for (const [productId, purchaseQuantity] of quantities) {
      const product = productsById.get(productId);
      if (!product) throw new Error('Un producto de la compra ya no existe.');
      const { quantity, unitCost } = purchaseQuantity;
      purchaseItems.push({ productId, productName: product.name, quantity, unitCost, total: quantity * unitCost });
    }
    const total = purchaseItems.reduce((sum, item) => sum + item.total, 0);
    if (!Number.isFinite(total)) throw new Error('El total de la compra no es válido.');
    const timestamp = new Date();
    const purchase: Purchase = {
      id: `COMP-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      supplierId,
      supplierName: supplier.name,
      timestamp,
      items: purchaseItems,
      total,
      note,
    };
    for (const item of purchaseItems) {
      const product = productsById.get(item.productId)!;
      await productsStore.put({ ...product, stock: product.stock + item.quantity, cost: item.unitCost });
      await tx.objectStore('movements').add({
        id: `${purchase.id}:purchase:${item.productId}`,
        productId: item.productId,
        productName: item.productName,
        quantityDelta: item.quantity,
        type: 'purchase',
        referenceId: purchase.id,
        timestamp,
        reason: `Compra a ${supplier.name}${note ? `: ${note}` : ''}`,
      });
    }
    await tx.objectStore('purchases').add(purchase);
    await tx.done;
    return purchase;
  } catch (error) {
    try { tx.abort(); } catch { /* transaction may already have completed */ }
    await tx.done.catch(() => undefined);
    throw error;
  }
}

export async function recordSupplierPayment(
  purchaseId: string,
  amount: number,
  method: SupplierPayment['method'],
  noteInput = '',
): Promise<SupplierPayment> {
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('El importe del pago debe ser mayor que cero.');
  if (!['cash', 'transfer', 'card', 'other'].includes(method)) throw new Error('El medio de pago no es válido.');
  const note = noteInput.trim();
  if (note.length > 300) throw new Error('La referencia no puede superar los 300 caracteres.');
  const db = await getDB();
  const tx = db.transaction(['purchases', 'supplierPayments', 'registers', 'cashSessions', 'cashOperations'], 'readwrite');
  try {
    const purchase = await tx.objectStore('purchases').get(purchaseId);
    if (!purchase) throw new Error('No se encontró la compra.');
    const existingPayments = (await tx.objectStore('supplierPayments').getAll()).filter(payment => payment.purchaseId === purchaseId);
    const paid = existingPayments.reduce((sum, payment) => sum + payment.amount, 0);
    const due = purchase.total - paid;
    if (amount > due + 0.005) throw new Error(`El pago supera el saldo pendiente de ${due.toLocaleString('es-AR')}.`);

    let cashSession: CashSession | undefined;
    let register: RegisterSession | undefined;
    if (method === 'cash') {
      const [registers, sessions] = await Promise.all([
        tx.objectStore('registers').getAll(), tx.objectStore('cashSessions').getAll(),
      ]);
      cashSession = sessions.find(session => session.status === 'open');
      if (!cashSession) throw new Error('Para pagar en efectivo, abrí un turno de caja.');
      register = registers.find(item => item.id === cashSession!.registerId);
      if (!register) throw new Error('No se encontró la caja del turno abierto.');
      if (register.balance < amount) throw new Error('El efectivo esperado no alcanza para este pago.');
    }
    const timestamp = new Date();
    const payment: SupplierPayment = {
      id: `PAGPROV-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      purchaseId,
      supplierId: purchase.supplierId,
      supplierName: purchase.supplierName,
      timestamp,
      amount,
      method,
      ...(cashSession ? { cashSessionId: cashSession.id } : {}),
      note,
    };
    await tx.objectStore('supplierPayments').add(payment);
    if (method === 'cash' && cashSession && register) {
      await tx.objectStore('registers').put({ ...register, balance: register.balance - amount });
      await tx.objectStore('cashOperations').add({
        id: `PAGPROV-CAJA-${payment.id}`,
        registerId: register.id,
        cashSessionId: cashSession.id,
        type: 'supplier_payment',
        amount,
        reason: `Pago a ${purchase.supplierName} por compra ${purchaseId}${note ? `: ${note}` : ''}`,
        timestamp,
      });
    }
    await tx.done;
    return payment;
  } catch (error) {
    try { tx.abort(); } catch { /* transaction may already have completed */ }
    await tx.done.catch(() => undefined);
    throw error;
  }
}

export async function saveProduct(product: Product): Promise<void> {
  const db = await getDB();
  await db.put('products', product);
}

export async function importProducts(products: Array<Omit<Product, 'id'>>): Promise<number> {
  if (!products.length) throw new Error('No hay productos válidos para importar.');
  const incomingCodes = new Set<string>();
  for (const product of products) {
    const code = product.barcode.trim().toLocaleLowerCase('es-AR');
    if (!product.name.trim() || !code || !Number.isFinite(product.price) || product.price < 0 ||
      !Number.isFinite(product.cost) || product.cost < 0 || !Number.isInteger(product.stock) || product.stock < 0 ||
      !Number.isInteger(product.minStock) || product.minStock < 0) {
      throw new Error(`El producto “${product.name || 'sin nombre'}” tiene datos inválidos.`);
    }
    if (incomingCodes.has(code)) throw new Error(`El código ${product.barcode} está repetido en el archivo.`);
    incomingCodes.add(code);
  }

  const db = await getDB();
  await initializeDatabase(db);
  const tx = db.transaction(['products', 'movements'], 'readwrite');
  const store = tx.objectStore('products');
  const movementStore = tx.objectStore('movements');
  const existing = await store.getAll();
  const existingCodes = new Set(existing.map(product => product.barcode.trim().toLocaleLowerCase('es-AR')));
  const duplicate = products.find(product => existingCodes.has(product.barcode.trim().toLocaleLowerCase('es-AR')));
  if (duplicate) {
    tx.abort();
    await tx.done.catch(() => undefined);
    throw new Error(`El código ${duplicate.barcode} ya existe en el inventario. No se importó ningún producto.`);
  }
  const timestamp = new Date();
  await Promise.all(products.map(async product => {
    const id = crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`;
    await store.add({ ...product, id });
    if (product.stock > 0) {
      await movementStore.add({
        id: `${id}:import:${timestamp.getTime()}`,
        productId: id,
        productName: product.name,
        quantityDelta: product.stock,
        type: 'adjustment',
        referenceId: `IMPORT-${timestamp.getTime()}`,
        timestamp,
        reason: 'Alta inicial por importación CSV',
      });
    }
  }));
  await tx.done;
  return products.length;
}

export async function adjustStock(productId: string, quantityDelta: number, reasonInput: string): Promise<void> {
  const reason = reasonInput.trim();
  if (!Number.isInteger(quantityDelta) || quantityDelta === 0) throw new Error('El ajuste debe ser un número entero distinto de cero.');
  if (reason.length < 5) throw new Error('Escribí un motivo de al menos 5 caracteres.');
  if (reason.length > 300) throw new Error('El motivo no puede superar los 300 caracteres.');

  const db = await getDB();
  const tx = db.transaction(['products', 'movements'], 'readwrite');
  try {
    const product = await tx.objectStore('products').get(productId);
    if (!product) throw new Error('No se encontró el producto.');
    const nextStock = product.stock + quantityDelta;
    if (nextStock < 0) throw new Error('El ajuste dejaría el stock en negativo. No se guardó.');
    const movement: StockMovement = {
      id: `ADJ-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      productId,
      productName: product.name,
      quantityDelta,
      type: 'adjustment',
      referenceId: `ADJ-${Date.now()}`,
      timestamp: new Date(),
      reason,
    };
    await tx.objectStore('products').put({ ...product, stock: nextStock });
    await tx.objectStore('movements').add(movement);
    await tx.done;
  } catch (error) {
    try { tx.abort(); } catch { /* transaction may already have completed */ }
    await tx.done.catch(() => undefined);
    throw error;
  }
}

export async function removeProduct(id: string): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['products', 'movements'], 'readwrite');
  const history = await tx.objectStore('movements').getAll();
  if (history.some(movement => movement.productId === id)) {
    await tx.done;
    throw new Error('Este producto tiene movimientos en el historial y no se puede borrar. Podés editar sus datos en Inventario.');
  }
  await tx.objectStore('products').delete(id);
  await tx.done;
}

export async function saveRegisterCart(registerId: string, cart: SaleItem[]): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('registers', 'readwrite');
  const store = tx.objectStore('registers');
  const register = await store.get(registerId);
  if (!register) {
    await tx.done;
    throw new Error('No se encontró la caja seleccionada.');
  }
  await store.put({ ...register, cart });
  await tx.done;
}

function newSaleId() {
  return `TK-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

export async function openCashSession(registerId: string, openingAmount: number): Promise<CashSession> {
  if (!Number.isFinite(openingAmount) || openingAmount < 0) throw new Error('El fondo inicial debe ser un importe válido igual o mayor que cero.');
  const db = await getDB();
  const tx = db.transaction(['registers', 'cashSessions'], 'readwrite');
  try {
    const register = await tx.objectStore('registers').get(registerId);
    if (!register) throw new Error('No se encontró la caja.');
    const sessions = await tx.objectStore('cashSessions').getAll();
    if (sessions.some(session => session.registerId === registerId && session.status === 'open')) {
      throw new Error('Esta caja ya tiene un turno abierto.');
    }
    const session: CashSession = {
      id: `CAJA-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
      registerId,
      registerName: register.name,
      openedAt: new Date(),
      openingAmount,
      status: 'open',
    };
    await tx.objectStore('cashSessions').add(session);
    await tx.objectStore('registers').put({ ...register, balance: openingAmount });
    await tx.done;
    return session;
  } catch (error) {
    try { tx.abort(); } catch { /* transaction may already have completed */ }
    await tx.done.catch(() => undefined);
    throw error;
  }
}

export async function recordCashOperation(
  registerId: string,
  type: CashOperation['type'],
  amount: number,
  reasonInput: string,
): Promise<CashOperation> {
  const reason = reasonInput.trim();
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('El importe debe ser mayor que cero.');
  if (reason.length < 5) throw new Error('Indicá un motivo de al menos 5 caracteres.');
  if (reason.length > 300) throw new Error('El motivo no puede superar los 300 caracteres.');
  const db = await getDB();
  const tx = db.transaction(['registers', 'cashSessions', 'cashOperations'], 'readwrite');
  try {
    const [register, sessions] = await Promise.all([
      tx.objectStore('registers').get(registerId), tx.objectStore('cashSessions').getAll(),
    ]);
    const session = sessions.find(item => item.registerId === registerId && item.status === 'open');
    if (!register || !session) throw new Error('Primero abrí el turno de esta caja.');
    const nextBalance = register.balance + (type === 'income' ? amount : -amount);
    if (nextBalance < 0) throw new Error('El egreso supera el efectivo esperado en caja. No se guardó.');
    const operation: CashOperation = {
      id: `MOVCAJA-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
      registerId,
      cashSessionId: session.id,
      type,
      amount,
      reason,
      timestamp: new Date(),
    };
    await tx.objectStore('registers').put({ ...register, balance: nextBalance });
    await tx.objectStore('cashOperations').add(operation);
    await tx.done;
    return operation;
  } catch (error) {
    try { tx.abort(); } catch { /* transaction may already have completed */ }
    await tx.done.catch(() => undefined);
    throw error;
  }
}

export async function closeCashSession(registerId: string, countedAmount: number): Promise<CashSession> {
  if (!Number.isFinite(countedAmount) || countedAmount < 0) throw new Error('El efectivo contado debe ser un importe válido igual o mayor que cero.');
  const db = await getDB();
  const tx = db.transaction(['registers', 'cashSessions'], 'readwrite');
  try {
    const register = await tx.objectStore('registers').get(registerId);
    const sessions = await tx.objectStore('cashSessions').getAll();
    const session = sessions.find(item => item.registerId === registerId && item.status === 'open');
    if (!register || !session) throw new Error('No hay un turno abierto para esa caja.');
    const closed: CashSession = {
      ...session,
      status: 'closed',
      closedAt: new Date(),
      expectedAmount: register.balance,
      countedAmount,
      difference: countedAmount - register.balance,
    };
    await tx.objectStore('cashSessions').put(closed);
    await tx.objectStore('registers').put({ ...register, balance: countedAmount });
    await tx.done;
    return closed;
  } catch (error) {
    try { tx.abort(); } catch { /* transaction may already have completed */ }
    await tx.done.catch(() => undefined);
    throw error;
  }
}

export async function commitSale(
  registerId: string,
  requestedItems: SaleItem[],
  paymentInput: Sale['paymentMethod'] | SalePayment[],
  amountReceived?: number,
): Promise<Sale> {
  if (!requestedItems.length) throw new Error('El carrito está vacío.');
  if (typeof paymentInput === 'string' && !['cash', 'card', 'transfer'].includes(paymentInput)) throw new Error('El medio de pago no es válido.');
  if (Array.isArray(paymentInput) && paymentInput.length === 0) throw new Error('Indicá al menos un medio de pago.');
  const quantities = new Map<string, number>();
  for (const item of requestedItems) {
    if (!item.productId || !Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new Error('La cantidad de un producto no es válida.');
    }
    quantities.set(item.productId, (quantities.get(item.productId) || 0) + item.quantity);
  }

  const db = await getDB();
  const tx = db.transaction(['products', 'sales', 'registers', 'movements', 'cashSessions', 'cashOperations'], 'readwrite');
  try {
    const productsStore = tx.objectStore('products');
    const registersStore = tx.objectStore('registers');
    const productPairs = await Promise.all([...quantities.keys()].map(async id => [id, await productsStore.get(id)] as const));
    const register = await registersStore.get(registerId);
    if (!register) throw new Error('No se encontró la caja seleccionada.');
    if (!Number.isFinite(register.balance) || register.balance < 0) {
      throw new Error('El saldo guardado de la caja no es válido.');
    }

    const currentProducts = new Map(productPairs);
    const saleItems: SaleItem[] = [];
    for (const [productId, quantity] of quantities) {
      const product = currentProducts.get(productId);
      if (!product) throw new Error('Un producto del carrito ya no existe. Revisá el carrito antes de cobrar.');
      if (!Number.isFinite(product.stock) || product.stock < quantity) {
        throw new Error(`Stock insuficiente para ${product.name}. No se registró la venta.`);
      }
      if (!Number.isFinite(product.price) || product.price < 0) {
        throw new Error(`El precio de ${product.name} no es válido.`);
      }
      saleItems.push({
        productId,
        name: product.name,
        quantity,
        price: product.price,
        total: product.price * quantity,
      });
    }

    const total = saleItems.reduce((sum, item) => sum + item.total, 0);
    if (!Number.isFinite(total) || total < 0) throw new Error('El total de la venta no es válido.');
    const requestedPayments: SalePayment[] = typeof paymentInput === 'string'
      ? [{ method: paymentInput as SalePayment['method'], amount: total }]
      : paymentInput;
    const paymentsByMethod = new Map<SalePayment['method'], number>();
    for (const payment of requestedPayments) {
      if (!payment || !['cash', 'card', 'transfer'].includes(payment.method) || !Number.isFinite(payment.amount) || payment.amount < 0) {
        throw new Error('Hay un importe o medio de pago inválido.');
      }
      if (payment.amount > 0) paymentsByMethod.set(payment.method, roundMoney((paymentsByMethod.get(payment.method) || 0) + payment.amount));
    }
    const paymentBreakdown = [...paymentsByMethod].map(([method, amount]) => ({ method, amount }));
    const allocatedTotal = roundMoney(paymentBreakdown.reduce((sum, payment) => sum + payment.amount, 0));
    if (!paymentBreakdown.length || Math.abs(allocatedTotal - total) > 0.009) {
      throw new Error('La suma de los medios de pago debe coincidir con el total de la venta. No se registró.');
    }
    const paymentMethod: Sale['paymentMethod'] = paymentBreakdown.length === 1 ? paymentBreakdown[0].method : 'mixed';
    const cashAmount = roundMoney(paymentBreakdown.filter(payment => payment.method === 'cash').reduce((sum, payment) => sum + payment.amount, 0));
    const received = cashAmount > 0 ? (amountReceived ?? cashAmount) : undefined;
    if (cashAmount > 0 && (received === undefined || !Number.isFinite(received) || received < cashAmount)) {
      throw new Error('El efectivo recibido no alcanza para cubrir la parte en efectivo. No se registró la venta.');
    }
    const openSession = cashAmount > 0
      ? (await tx.objectStore('cashSessions').getAll()).find(session => session.registerId === registerId && session.status === 'open')
      : undefined;
    if (cashAmount > 0 && !openSession) throw new Error('Abrí el turno de caja antes de cobrar en efectivo.');
    const change = cashAmount > 0 ? (received as number) - cashAmount : undefined;
    const sale: Sale = {
      id: newSaleId(),
      timestamp: new Date(),
      items: saleItems,
      total,
      paymentMethod,
      paymentBreakdown,
      registerId,
      ...(openSession ? { cashSessionId: openSession.id } : {}),
      ...(received !== undefined ? { amountReceived: received, change } : {}),
    };

    for (const item of saleItems) {
      const product = currentProducts.get(item.productId)!;
      await productsStore.put({ ...product, stock: product.stock - item.quantity });
    }
    await tx.objectStore('sales').add(sale);
    if (openSession) {
      await tx.objectStore('cashOperations').add({
        id: `SALE-${sale.id}`,
        registerId,
        cashSessionId: openSession.id,
        type: 'sale',
        amount: cashAmount,
        reason: `Venta ${sale.id}`,
        timestamp: sale.timestamp,
      });
    }
    const movementsStore = tx.objectStore('movements');
    for (const item of saleItems) {
      await movementsStore.add({
        id: `${sale.id}:sale:${item.productId}`,
        productId: item.productId,
        productName: item.name,
        quantityDelta: -item.quantity,
        type: 'sale',
        referenceId: sale.id,
        timestamp: sale.timestamp,
      });
    }
    await registersStore.put({
      ...register,
      cart: [],
      balance: register.balance + cashAmount,
    });
    await tx.done;
    return sale;
  } catch (error) {
    try { tx.abort(); } catch { /* transaction may already have completed */ }
    await tx.done.catch(() => undefined);
    throw error;
  }
}

export async function refundSale(saleId: string, requestedItems: Array<{ productId: string; quantity: number; restock: boolean }>, reasonInput: string): Promise<SaleReturn> {
  const reason = reasonInput.trim();
  if (reason.length < 5) throw new Error('Escribí un motivo de al menos 5 caracteres.');
  if (reason.length > 300) throw new Error('El motivo no puede superar los 300 caracteres.');
  if (!requestedItems.length) throw new Error('Elegí al menos un producto y una cantidad para devolver.');
  const quantities = new Map<string, { quantity: number; restock: boolean }>();
  for (const item of requestedItems) {
    if (!item.productId || !Number.isInteger(item.quantity) || item.quantity <= 0 || typeof item.restock !== 'boolean') {
      throw new Error('Hay una cantidad o selección de reposición inválida.');
    }
    const prior = quantities.get(item.productId);
    if (prior && prior.restock !== item.restock) throw new Error('Elegí una sola opción de reposición por producto.');
    quantities.set(item.productId, { quantity: (prior?.quantity || 0) + item.quantity, restock: item.restock });
  }

  const db = await getDB();
  const tx = db.transaction(['sales', 'saleReturns', 'voids', 'products', 'registers', 'cashSessions', 'cashOperations', 'movements'], 'readwrite');
  try {
    const sale = await tx.objectStore('sales').get(saleId);
    if (!sale) throw new Error('No se encontró esa venta.');
    if (await tx.objectStore('voids').get(saleId)) throw new Error('La venta está anulada; no admite devoluciones parciales.');
    const priorReturns = (await tx.objectStore('saleReturns').getAll()).filter(record => record.saleId === saleId);
    const alreadyReturned = new Map<string, number>();
    for (const record of priorReturns) for (const item of record.items) {
      alreadyReturned.set(item.productId, (alreadyReturned.get(item.productId) || 0) + item.quantity);
    }
    const saleItemsById = new Map(sale.items.map(item => [item.productId, item]));
    const returnItems: SaleReturnItem[] = [];
    for (const [productId, request] of quantities) {
      const original = saleItemsById.get(productId);
      if (!original) throw new Error('El producto no pertenece a esta venta.');
      const remaining = original.quantity - (alreadyReturned.get(productId) || 0);
      if (request.quantity > remaining) throw new Error(`La cantidad disponible para devolver de ${original.name} es ${remaining}.`);
      returnItems.push({
        productId,
        productName: original.name,
        quantity: request.quantity,
        unitPrice: original.price,
        total: original.price * request.quantity,
        restock: request.restock,
      });
    }
    const total = returnItems.reduce((sum, item) => sum + item.total, 0);
    if (!Number.isFinite(total) || total <= 0) throw new Error('El importe de la devolución no es válido.');
    const register = await tx.objectStore('registers').get(sale.registerId);
    if (!register) throw new Error('No se encontró la caja asociada.');
    const cashOriginal = getCashPaymentAmount(sale);
    const priorReturnedTotal = roundMoney(priorReturns.reduce((sum, record) => sum + record.total, 0));
    const priorCashRefunded = roundMoney(priorReturns.reduce((sum, record) => sum + (record.cashRefundAmount ?? (record.paymentMethod === 'cash' ? record.total : 0)), 0));
    const cumulativeReturned = roundMoney(priorReturnedTotal + total);
    const cumulativeCashTarget = cumulativeReturned >= sale.total - 0.009
      ? cashOriginal
      : roundMoney(cumulativeReturned * cashOriginal / sale.total);
    const cashRefundAmount = roundMoney(Math.max(0, cumulativeCashTarget - priorCashRefunded));
    const externalRefundAmount = roundMoney(total - cashRefundAmount);
    const openSession = cashRefundAmount > 0
      ? (await tx.objectStore('cashSessions').getAll()).find(session => session.registerId === sale.registerId && session.status === 'open')
      : undefined;
    if (cashRefundAmount > 0 && !openSession) throw new Error('Abrí un turno de caja para devolver la parte en efectivo.');
    if (cashRefundAmount > 0 && register.balance < cashRefundAmount) throw new Error('El efectivo esperado en caja no alcanza para esta devolución.');

    const timestamp = new Date();
    const record: SaleReturn = {
      id: `DEV-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      saleId,
      registerId: sale.registerId,
      ...(openSession ? { cashSessionId: openSession.id } : {}),
      timestamp,
      reason,
      paymentMethod: sale.paymentMethod,
      items: returnItems,
      total,
      cashRefundAmount,
      externalRefundAmount,
      externalRefundPending: externalRefundAmount > 0,
    };
    for (const item of returnItems) {
      if (!item.restock) continue;
      const product = await tx.objectStore('products').get(item.productId);
      if (!product) throw new Error(`No se encuentra ${item.productName} en inventario; no se guardó la devolución.`);
      await tx.objectStore('products').put({ ...product, stock: product.stock + item.quantity });
      await tx.objectStore('movements').add({
        id: `${record.id}:return:${item.productId}`,
        productId: product.id,
        productName: product.name,
        quantityDelta: item.quantity,
        type: 'sale_return',
        referenceId: record.id,
        timestamp,
        reason: `Devolución parcial de ${sale.id}: ${reason}`,
      });
    }
    await tx.objectStore('saleReturns').add(record);
    if (cashRefundAmount > 0 && openSession) {
      await tx.objectStore('cashOperations').add({
        id: `REF-${record.id}`,
        registerId: sale.registerId,
        cashSessionId: openSession.id,
        type: 'refund',
        amount: cashRefundAmount,
        reason: `Devolución parcial ${record.id} de ${sale.id}: ${reason}`,
        timestamp,
      });
      await tx.objectStore('registers').put({ ...register, balance: register.balance - cashRefundAmount });
    }
    await tx.done;
    return record;
  } catch (error) {
    try { tx.abort(); } catch { /* transaction may already have completed */ }
    await tx.done.catch(() => undefined);
    throw error;
  }
}

export async function voidSale(saleId: string, reasonInput: string): Promise<SaleVoid> {
  const reason = reasonInput.trim();
  if (reason.length < 5) throw new Error('Escribí un motivo de al menos 5 caracteres.');
  if (reason.length > 300) throw new Error('El motivo no puede superar los 300 caracteres.');

  const db = await getDB();
  const tx = db.transaction(['products', 'sales', 'registers', 'voids', 'saleReturns', 'movements', 'cashSessions', 'cashOperations'], 'readwrite');
  try {
    const sale = await tx.objectStore('sales').get(saleId);
    if (!sale) throw new Error('No se encontró esa venta.');
    if (await tx.objectStore('voids').get(saleId)) throw new Error('Esta venta ya fue anulada.');
    if ((await tx.objectStore('saleReturns').getAll()).some(record => record.saleId === saleId)) {
      throw new Error('Esta venta ya tiene una devolución parcial; no se puede anular completa para evitar duplicar el reintegro.');
    }
    const register = await tx.objectStore('registers').get(sale.registerId);
    if (!register) throw new Error('No se encontró la caja asociada. No se anuló la venta.');
    const cashOriginal = getCashPaymentAmount(sale);
    const openSession = cashOriginal > 0
      ? (await tx.objectStore('cashSessions').getAll()).find(session => session.registerId === sale.registerId && session.status === 'open')
      : undefined;
    if (cashOriginal > 0 && !openSession) {
      throw new Error('Abrí un turno de caja para registrar la devolución de la parte en efectivo.');
    }
    if (cashOriginal > 0 && register.balance < cashOriginal) {
      throw new Error('El efectivo esperado en caja no alcanza para revertir la parte en efectivo. Revisá el arqueo antes de anular.');
    }

    const timestamp = new Date();
    const productsStore = tx.objectStore('products');
    for (const item of sale.items) {
      const product = await productsStore.get(item.productId);
      if (!product) throw new Error(`No se encuentra ${item.name} en el inventario; no se anuló la venta.`);
      await productsStore.put({ ...product, stock: product.stock + item.quantity });
      await tx.objectStore('movements').add({
        id: `${sale.id}:void:${item.productId}`,
        productId: product.id,
        productName: product.name,
        quantityDelta: item.quantity,
        type: 'sale_void',
        referenceId: sale.id,
        timestamp,
        reason,
      });
    }

    const record: SaleVoid = {
      id: `VOID-${sale.id}`,
      saleId,
      timestamp,
      reason,
      paymentMethod: sale.paymentMethod,
      cashReversed: cashOriginal,
      externalReversalPending: roundMoney(sale.total - cashOriginal) > 0,
    };
    await tx.objectStore('voids').add(record);
    if (openSession && record.cashReversed > 0) {
      await tx.objectStore('cashOperations').add({
        id: `REF-${sale.id}`,
        registerId: sale.registerId,
        cashSessionId: openSession.id,
        type: 'refund',
        amount: record.cashReversed,
        reason: `Devolución por anulación ${sale.id}`,
        timestamp,
      });
    }
    await tx.objectStore('registers').put({
      ...register,
      balance: Math.max(0, register.balance - record.cashReversed),
    });
    await tx.done;
    return record;
  } catch (error) {
    try { tx.abort(); } catch { /* transaction may already have completed */ }
    await tx.done.catch(() => undefined);
    throw error;
  }
}

export async function createBackup(): Promise<KioskBackup> {
  const data = await loadKioskData();
  return {
    format: 'luxekiosko-backup',
    version: 7,
    createdAt: new Date().toISOString(),
    ...data,
  };
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function validateBackup(value: any): asserts value is KioskBackup {
  if (!value || value.format !== 'luxekiosko-backup' || ![1, 2, 3, 4, 5, 6, 7].includes(value.version) ||
      !Array.isArray(value.products) || !Array.isArray(value.sales) || !Array.isArray(value.registers)) {
    throw new Error('El archivo no es una copia válida de LuxeKiosko.');
  }
  const uniqueIds = (records: any[]) => records.every(item => item && typeof item.id === 'string') &&
    new Set(records.map(item => item.id)).size === records.length;
  if (!uniqueIds(value.products) || !uniqueIds(value.sales) || !uniqueIds(value.registers)) {
    throw new Error('La copia tiene identificadores vacíos o repetidos.');
  }
  for (const p of value.products) {
    if (typeof p.name !== 'string' || typeof p.category !== 'string' || typeof p.barcode !== 'string' ||
        !isFiniteNumber(p.price) || p.price < 0 || !isFiniteNumber(p.cost) ||
        !isFiniteNumber(p.stock) || p.stock < 0 || !isFiniteNumber(p.minStock)) {
      throw new Error('La copia contiene un producto con datos inválidos.');
    }
  }
  for (const sale of value.sales) {
    const timestamp = new Date(sale.timestamp).getTime();
    if (!Number.isFinite(timestamp) || !Array.isArray(sale.items) || !isFiniteNumber(sale.total) ||
        !['cash', 'card', 'transfer', 'mixed'].includes(sale.paymentMethod) || typeof sale.registerId !== 'string' ||
        (sale.paymentMethod === 'mixed' && !Array.isArray(sale.paymentBreakdown)) ||
        (sale.paymentBreakdown !== undefined && (!Array.isArray(sale.paymentBreakdown) || sale.paymentBreakdown.length === 0 ||
          sale.paymentBreakdown.some((payment: any) => !payment || !['cash', 'card', 'transfer'].includes(payment.method) || !isFiniteNumber(payment.amount) || payment.amount < 0) ||
          new Set(sale.paymentBreakdown.map((payment: any) => payment.method)).size !== sale.paymentBreakdown.length ||
          Math.abs(roundMoney(sale.paymentBreakdown.reduce((sum: number, payment: any) => sum + payment.amount, 0)) - sale.total) > 0.009)) ||
        (sale.amountReceived !== undefined && (!isFiniteNumber(sale.amountReceived) || sale.amountReceived < getCashPaymentAmount(sale))) ||
        (sale.change !== undefined && (!isFiniteNumber(sale.change) || sale.change < 0)) ||
        sale.items.some((item: any) => !item || typeof item.productId !== 'string' ||
          !Number.isInteger(item.quantity) || item.quantity <= 0 || !isFiniteNumber(item.price) ||
          !isFiniteNumber(item.total) || typeof item.name !== 'string')) {
      throw new Error('La copia contiene una venta con datos inválidos.');
    }
    sale.timestamp = new Date(timestamp);
  }
  for (const register of value.registers) {
    if (typeof register.name !== 'string' || !Array.isArray(register.cart) || !isFiniteNumber(register.balance) ||
        register.cart.some((item: any) => !item || typeof item.productId !== 'string' ||
          !Number.isInteger(item.quantity) || item.quantity <= 0 || !isFiniteNumber(item.price) ||
          !isFiniteNumber(item.total) || typeof item.name !== 'string')) {
      throw new Error('La copia contiene una caja con datos inválidos.');
    }
  }
  if (value.version === 1) {
    value.voids = [];
    value.movements = [];
    value.version = 2;
  }
  if (!Array.isArray(value.voids) || !Array.isArray(value.movements)) {
    throw new Error('La copia no contiene los registros de auditoría esperados.');
  }
  if (value.voids.some((record: any) => !record || typeof record.saleId !== 'string' ||
      typeof record.reason !== 'string' || record.reason.trim().length < 5 ||
      !Number.isFinite(new Date(record.timestamp).getTime()) || !isFiniteNumber(record.cashReversed) ||
      !['cash', 'card', 'transfer', 'mixed'].includes(record.paymentMethod) ||
      (record.externalReversalPending !== undefined && typeof record.externalReversalPending !== 'boolean'))) {
    throw new Error('La copia contiene una anulación con datos inválidos.');
  }
  if (value.movements.some((record: any) => !record || typeof record.id !== 'string' ||
      typeof record.productId !== 'string' || typeof record.productName !== 'string' ||
      !isFiniteNumber(record.quantityDelta) || !['sale', 'sale_void', 'sale_return', 'adjustment', 'purchase'].includes(record.type) ||
      typeof record.referenceId !== 'string' || !Number.isFinite(new Date(record.timestamp).getTime()))) {
    throw new Error('La copia contiene un movimiento de stock con datos inválidos.');
  }
  if (value.version < 3) {
    value.suppliers = [];
    value.purchases = [];
    value.version = 3;
  }
  if (!Array.isArray(value.suppliers) || !Array.isArray(value.purchases) ||
      !uniqueIds(value.suppliers) || !uniqueIds(value.purchases)) {
    throw new Error('La copia contiene proveedores o compras inválidos.');
  }
  if (value.suppliers.some((supplier: any) => typeof supplier.name !== 'string' || supplier.name.trim().length < 2 ||
      typeof supplier.phone !== 'string' || typeof supplier.notes !== 'string' || !Number.isFinite(new Date(supplier.createdAt).getTime()))) {
    throw new Error('La copia contiene un proveedor con datos inválidos.');
  }
  if (value.purchases.some((purchase: any) => typeof purchase.supplierId !== 'string' ||
      typeof purchase.supplierName !== 'string' || !Number.isFinite(new Date(purchase.timestamp).getTime()) ||
      !Array.isArray(purchase.items) || !isFiniteNumber(purchase.total) || typeof purchase.note !== 'string' ||
      purchase.items.some((item: any) => typeof item.productId !== 'string' || typeof item.productName !== 'string' ||
        !Number.isInteger(item.quantity) || item.quantity <= 0 || !isFiniteNumber(item.unitCost) || item.unitCost < 0 || !isFiniteNumber(item.total)))) {
    throw new Error('La copia contiene una compra con datos inválidos.');
  }
  if (value.version < 4) {
    value.cashSessions = [];
    value.cashOperations = [];
    value.version = 4;
  }
  if (!Array.isArray(value.cashSessions) || !Array.isArray(value.cashOperations) ||
      !uniqueIds(value.cashSessions) || !uniqueIds(value.cashOperations)) {
    throw new Error('La copia contiene turnos o movimientos de caja inválidos.');
  }
  if (value.cashSessions.some((session: any) => typeof session.registerId !== 'string' || typeof session.registerName !== 'string' ||
      !['open', 'closed'].includes(session.status) || !isFiniteNumber(session.openingAmount) || session.openingAmount < 0 ||
      !Number.isFinite(new Date(session.openedAt).getTime()) ||
      (session.status === 'closed' && (!isFiniteNumber(session.expectedAmount) || !isFiniteNumber(session.countedAmount) || !isFiniteNumber(session.difference) || !Number.isFinite(new Date(session.closedAt).getTime()))))) {
    throw new Error('La copia contiene un turno de caja con datos inválidos.');
  }
  if (value.cashOperations.some((operation: any) => typeof operation.registerId !== 'string' || typeof operation.cashSessionId !== 'string' ||
      !['income', 'expense', 'sale', 'refund', 'supplier_payment'].includes(operation.type) || !isFiniteNumber(operation.amount) || operation.amount <= 0 ||
      typeof operation.reason !== 'string' || operation.reason.trim().length < 5 || !Number.isFinite(new Date(operation.timestamp).getTime()))) {
    throw new Error('La copia contiene un movimiento de caja con datos inválidos.');
  }
  if (value.version < 5) {
    value.saleReturns = [];
    value.version = 5;
  }
  if (!Array.isArray(value.saleReturns) || !uniqueIds(value.saleReturns)) {
    throw new Error('La copia contiene devoluciones inválidas.');
  }
  if (value.saleReturns.some((record: any) => typeof record.saleId !== 'string' || typeof record.registerId !== 'string' ||
      typeof record.reason !== 'string' || record.reason.trim().length < 5 || !Number.isFinite(new Date(record.timestamp).getTime()) ||
      !['cash', 'card', 'transfer', 'mixed'].includes(record.paymentMethod) || !isFiniteNumber(record.total) || record.total <= 0 ||
      (record.cashRefundAmount !== undefined && (!isFiniteNumber(record.cashRefundAmount) || record.cashRefundAmount < 0)) ||
      (record.externalRefundAmount !== undefined && (!isFiniteNumber(record.externalRefundAmount) || record.externalRefundAmount < 0)) ||
      typeof record.externalRefundPending !== 'boolean' || !Array.isArray(record.items) ||
      record.items.some((item: any) => typeof item.productId !== 'string' || typeof item.productName !== 'string' ||
        !Number.isInteger(item.quantity) || item.quantity <= 0 || !isFiniteNumber(item.unitPrice) || item.unitPrice < 0 ||
        !isFiniteNumber(item.total) || typeof item.restock !== 'boolean'))) {
    throw new Error('La copia contiene una devolución con datos inválidos.');
  }
  if (value.version < 6) {
    value.supplierPayments = [];
    value.version = 6;
  }
  if (!Array.isArray(value.supplierPayments) || !uniqueIds(value.supplierPayments)) {
    throw new Error('La copia contiene pagos a proveedores inválidos.');
  }
  if (value.supplierPayments.some((payment: any) => typeof payment.purchaseId !== 'string' || typeof payment.supplierId !== 'string' ||
      typeof payment.supplierName !== 'string' || !Number.isFinite(new Date(payment.timestamp).getTime()) || !isFiniteNumber(payment.amount) || payment.amount <= 0 ||
      !['cash', 'transfer', 'card', 'other'].includes(payment.method) || typeof payment.note !== 'string' ||
      (payment.cashSessionId !== undefined && typeof payment.cashSessionId !== 'string'))) {
    throw new Error('La copia contiene un pago a proveedor con datos inválidos.');
  }
}

export async function restoreBackup(backup: unknown): Promise<void> {
  validateBackup(backup);
  const db = await getDB();
  const tx = db.transaction(['products', 'sales', 'registers', 'voids', 'saleReturns', 'movements', 'suppliers', 'purchases', 'supplierPayments', 'cashSessions', 'cashOperations'], 'readwrite');
  try {
    for (const storeName of ['products', 'sales', 'registers', 'voids', 'saleReturns', 'movements', 'suppliers', 'purchases', 'supplierPayments', 'cashSessions', 'cashOperations'] as const) {
      const store = tx.objectStore(storeName);
      await store.clear();
      const records = backup[storeName];
      for (const record of records) await store.put(record as never);
    }
    await tx.done;
  } catch (error) {
    try { tx.abort(); } catch { /* transaction may already have completed */ }
    await tx.done.catch(() => undefined);
    throw error;
  }
}
