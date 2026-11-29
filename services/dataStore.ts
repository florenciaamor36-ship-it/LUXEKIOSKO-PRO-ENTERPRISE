import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { INITIAL_PRODUCTS } from '../constants';
import type { Product, RegisterSession, Sale, SaleItem } from '../types';

interface MetaRecord {
  key: string;
  value: unknown;
}

interface KioskDB extends DBSchema {
  products: { key: string; value: Product };
  sales: { key: string; value: Sale };
  registers: { key: string; value: RegisterSession };
  meta: { key: string; value: MetaRecord };
}

export interface KioskData {
  products: Product[];
  sales: Sale[];
  registers: RegisterSession[];
}

export interface KioskBackup extends KioskData {
  format: 'luxekiosko-backup';
  version: 1;
  createdAt: string;
}

const DB_NAME = 'luxekiosko-local';
const DB_VERSION = 1;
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
        db.createObjectStore('products', { keyPath: 'id' });
        db.createObjectStore('sales', { keyPath: 'id' });
        db.createObjectStore('registers', { keyPath: 'id' });
        db.createObjectStore('meta', { keyPath: 'key' });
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
  const tx = db.transaction(['products', 'sales', 'registers'], 'readonly');
  const [products, sales, registers] = await Promise.all([
    tx.objectStore('products').getAll(),
    tx.objectStore('sales').getAll(),
    tx.objectStore('registers').getAll(),
  ]);
  await tx.done;
  return {
    products,
    sales: sales.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()),
    registers,
  };
}

export async function saveProduct(product: Product): Promise<void> {
  const db = await getDB();
  await db.put('products', product);
}

export async function removeProduct(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('products', id);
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
  const tx = db.transaction(['products', 'sales', 'registers'], 'readwrite');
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

export async function createBackup(): Promise<KioskBackup> {
  const data = await loadKioskData();
  return {
    format: 'luxekiosko-backup',
    version: 1,
    createdAt: new Date().toISOString(),
    ...data,
  };
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function validateBackup(value: any): asserts value is KioskBackup {
  if (!value || value.format !== 'luxekiosko-backup' || value.version !== 1 ||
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
}

export async function restoreBackup(backup: unknown): Promise<void> {
  validateBackup(backup);
  const db = await getDB();
  const tx = db.transaction(['products', 'sales', 'registers'], 'readwrite');
  try {
    for (const storeName of ['products', 'sales', 'registers'] as const) {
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
