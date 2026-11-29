import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const product = {
  id: 'p1', name: 'Alfajor prueba', price: 100, cost: 50,
  stock: 1, minStock: 0, category: 'Prueba', barcode: '123',
};
const register = { id: 'r1', name: 'Caja prueba', cart: [], balance: 0 };

class MemoryStorage {
  private values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, String(value)); }
  removeItem(key: string) { this.values.delete(key); }
  clear() { this.values.clear(); }
}

describe('IndexedDB del POS', () => {
  beforeEach(async () => {
    vi.resetModules();
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: new MemoryStorage() });
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.deleteDatabase('luxekiosko-local');
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('La base de prueba quedó bloqueada'));
    });
    localStorage.setItem('kiosk_products', JSON.stringify([product]));
    localStorage.setItem('kiosk_sales', JSON.stringify([]));
    localStorage.setItem('kiosk_registers', JSON.stringify([register]));
  });

  afterEach(() => vi.resetModules());

  it('migra localStorage y confirma venta, stock y caja como una operación; rechaza stock insuficiente sin cambios parciales y restaura copia', async () => {
    const store = await import('../services/dataStore');
    const migrated = await store.loadKioskData();
    expect(migrated.products).toEqual([product]);
    expect(migrated.registers).toEqual([register]);

    const sale = await store.commitSale('r1', [{
      productId: 'p1', name: 'Nombre antiguo', quantity: 1, price: 1, total: 1,
    }], 'cash');
    expect(sale.total).toBe(100); // El importe se toma del producto actual en la base.

    await expect(store.commitSale('r1', [{
      productId: 'p1', name: product.name, quantity: 1, price: 100, total: 100,
    }], 'cash')).rejects.toThrow('Stock insuficiente');

    const afterFailedSale = await store.loadKioskData();
    expect(afterFailedSale.products[0].stock).toBe(0);
    expect(afterFailedSale.sales).toHaveLength(1);
    expect(afterFailedSale.registers[0].balance).toBe(100);

    const backup = await store.createBackup();
    await store.saveProduct({ ...product, name: 'Cambio temporal', stock: 9 });
    await store.restoreBackup(backup);
    const restored = await store.loadKioskData();
    expect(restored.products[0].name).toBe(product.name);
    expect(restored.products[0].stock).toBe(0);
    expect(restored.sales).toHaveLength(1);
    expect(restored.registers[0].balance).toBe(100);
  });
});
