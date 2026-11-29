import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { INITIAL_PRODUCTS } from '../constants';
import type { Product, RegisterSession, Sale, SaleItem, SaleVoid, StockMovement } from '../types';

interface MetaRecord {
  key: string;
  value: unknown;
}

interface KioskDB extends DBSchema {
  products: { key: string; value: Product };
  sales: { key: string; value: Sale };
  registers: { key: string; value: RegisterSession };
  voids: { key: string; value: SaleVoid };
  movements: { key: string; value: StockMovement };
  meta: { key: string; value: MetaRecord };
}

export interface KioskData {
  products: Product[];
  sales: Sale[];
  registers: RegisterSession[];
  voids: SaleVoid[];
  movements: StockMovement[];
}

export interface KioskBackup extends KioskData {
  format: 'luxekiosko-backup';
  version: 2;
  createdAt: string;
}

const DB_NAME = 'luxekiosko-local';
const DB_VERSION = 2;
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
        if (!db.objectStoreNames.contains('movements')) db.createObjectStore('movements', { keyPath: 'id' });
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
      if (sale.paymentMethod === 'cash') cashTotals.set(sale.registerId, (cashTotals.get(sale.registerId) || 0) + sale.total);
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
  const tx = db.transaction(['products', 'sales', 'registers', 'voids', 'movements'], 'readonly');
  const [products, sales, registers, voids, movements] = await Promise.all([
    tx.objectStore('products').getAll(),
    tx.objectStore('sales').getAll(),
    tx.objectStore('registers').getAll(),
    tx.objectStore('voids').getAll(),
    tx.objectStore('movements').getAll(),
  ]);
  await tx.done;
  return {
    products,
    sales: sales.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()),
    registers,
    voids,
    movements: movements.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()),
  };
}

export async function saveProduct(product: Product): Promise<void> {
  const db = await getDB();
  await db.put('products', product);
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

export async function commitSale(
  registerId: string,
  requestedItems: SaleItem[],
  paymentMethod: Sale['paymentMethod'],
  amountReceived?: number,
): Promise<Sale> {
  if (!requestedItems.length) throw new Error('El carrito está vacío.');
  if (!['cash', 'card', 'transfer'].includes(paymentMethod)) throw new Error('El medio de pago no es válido.');
  const quantities = new Map<string, number>();
  for (const item of requestedItems) {
    if (!item.productId || !Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new Error('La cantidad de un producto no es válida.');
    }
    quantities.set(item.productId, (quantities.get(item.productId) || 0) + item.quantity);
  }

  const db = await getDB();
  const tx = db.transaction(['products', 'sales', 'registers', 'movements'], 'readwrite');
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
    const received = paymentMethod === 'cash' ? (amountReceived ?? total) : undefined;
    if (paymentMethod === 'cash' && (received === undefined || !Number.isFinite(received) || received < total)) {
      throw new Error('El efectivo recibido no alcanza para cubrir el total. No se registró la venta.');
    }
    const change = paymentMethod === 'cash' ? (received as number) - total : undefined;
    const sale: Sale = {
      id: newSaleId(),
      timestamp: new Date(),
      items: saleItems,
      total,
      paymentMethod,
      registerId,
      ...(received !== undefined ? { amountReceived: received, change } : {}),
    };

    for (const item of saleItems) {
      const product = currentProducts.get(item.productId)!;
      await productsStore.put({ ...product, stock: product.stock - item.quantity });
    }
    await tx.objectStore('sales').add(sale);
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
      balance: register.balance + (paymentMethod === 'cash' ? total : 0),
    });
    await tx.done;
    return sale;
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
  const tx = db.transaction(['products', 'sales', 'registers', 'voids', 'movements'], 'readwrite');
  try {
    const sale = await tx.objectStore('sales').get(saleId);
    if (!sale) throw new Error('No se encontró esa venta.');
    if (await tx.objectStore('voids').get(saleId)) throw new Error('Esta venta ya fue anulada.');
    const register = await tx.objectStore('registers').get(sale.registerId);
    if (!register) throw new Error('No se encontró la caja asociada. No se anuló la venta.');
    if (sale.paymentMethod === 'cash' && register.balance < sale.total) {
      throw new Error('El efectivo acumulado de la caja no alcanza para revertir este cobro. Revisá la caja antes de anular.');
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
      cashReversed: sale.paymentMethod === 'cash' ? sale.total : 0,
    };
    await tx.objectStore('voids').add(record);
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
    version: 2,
    createdAt: new Date().toISOString(),
    ...data,
  };
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function validateBackup(value: any): asserts value is KioskBackup {
  if (!value || value.format !== 'luxekiosko-backup' || ![1, 2].includes(value.version) ||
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
        !['cash', 'card', 'transfer'].includes(sale.paymentMethod) || typeof sale.registerId !== 'string' ||
        (sale.amountReceived !== undefined && (!isFiniteNumber(sale.amountReceived) || sale.amountReceived < sale.total)) ||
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
      !Number.isFinite(new Date(record.timestamp).getTime()) || !isFiniteNumber(record.cashReversed))) {
    throw new Error('La copia contiene una anulación con datos inválidos.');
  }
  if (value.movements.some((record: any) => !record || typeof record.id !== 'string' ||
      typeof record.productId !== 'string' || typeof record.productName !== 'string' ||
      !isFiniteNumber(record.quantityDelta) || !['sale', 'sale_void', 'adjustment'].includes(record.type) ||
      typeof record.referenceId !== 'string' || !Number.isFinite(new Date(record.timestamp).getTime()))) {
    throw new Error('La copia contiene un movimiento de stock con datos inválidos.');
  }
}

export async function restoreBackup(backup: unknown): Promise<void> {
  validateBackup(backup);
  const db = await getDB();
  const tx = db.transaction(['products', 'sales', 'registers', 'voids', 'movements'], 'readwrite');
  try {
    for (const storeName of ['products', 'sales', 'registers', 'voids', 'movements'] as const) {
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
