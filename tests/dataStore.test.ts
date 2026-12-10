import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const product = {
  id: 'p1', name: 'Alfajor prueba', price: 100, cost: 50,
  stock: 1, minStock: 0, category: 'Prueba', barcode: '123',
};
const secondProduct = {
  id: 'p2', name: 'Gaseosa prueba', price: 200, cost: 90,
  stock: 2, minStock: 0, category: 'Prueba', barcode: '456',
};
const register = { id: 'r1', name: 'Caja prueba', cart: [], balance: 999 };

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
    localStorage.setItem('kiosk_products', JSON.stringify([product, secondProduct]));
    localStorage.setItem('kiosk_sales', JSON.stringify([]));
    localStorage.setItem('kiosk_registers', JSON.stringify([register]));
  });

  afterEach(() => vi.resetModules());

  it('importa productos en bloque y rechaza códigos duplicados sin escrituras parciales', async () => {
    const store = await import('../services/dataStore');
    await store.loadKioskData();
    const first = { name: 'Producto importado uno', price: 1250, cost: 800, stock: 12, minStock: 3, category: 'Prueba', barcode: 'import-unique-001' };
    const second = { ...first, name: 'Producto importado dos', barcode: 'import-unique-002' };
    expect(await store.importProducts([first, second])).toBe(2);
    const afterImport = await store.loadKioskData();
    expect(afterImport.products.filter(item => item.barcode.startsWith('import-unique-'))).toHaveLength(2);
    expect(afterImport.movements.filter(item => item.reason === 'Alta inicial por importación CSV')).toHaveLength(2);
    expect(afterImport.movements.filter(item => item.reason === 'Alta inicial por importación CSV').reduce((sum, item) => sum + item.quantityDelta, 0)).toBe(24);

    await expect(store.importProducts([
      { ...first, name: 'No debe guardarse', barcode: 'import-unique-003' },
      { ...second, name: 'Código ya existente', barcode: 'import-unique-001' },
    ])).rejects.toThrow('No se importó ningún producto');
    const afterDuplicate = await store.loadKioskData();
    expect(afterDuplicate.products.some(item => item.barcode === 'import-unique-003')).toBe(false);
    await expect(store.importProducts([
      { ...first, barcode: 'import-duplicate-batch' },
      { ...second, barcode: 'import-duplicate-batch' },
    ])).rejects.toThrow('repetido en el archivo');
  });

  it('migra localStorage y confirma venta, stock y caja como una operación; rechaza stock insuficiente sin cambios parciales y restaura copia', async () => {
    const store = await import('../services/dataStore');
    const migrated = await store.loadKioskData();
    expect(migrated.products).toEqual([product, secondProduct]);
    expect(migrated.registers[0].balance).toBe(0); // Recalcula saldo legado sin respaldo de pagos en efectivo.
    const opened = await store.openCashSession('r1', 50);
    expect(opened.openingAmount).toBe(50);
    await expect(store.openCashSession('r1', 0)).rejects.toThrow('ya tiene un turno abierto');

    const sale = await store.commitSale('r1', [{
      productId: 'p1', name: 'Nombre antiguo', quantity: 1, price: 1, total: 1,
    }], 'cash', 150);
    expect(sale.total).toBe(100); // El importe se toma del producto actual en la base.
    expect(sale.amountReceived).toBe(150);
    expect(sale.change).toBe(50);
    await expect(store.removeProduct('p1')).rejects.toThrow('no se puede borrar');

    await expect(store.commitSale('r1', [{
      productId: 'p1', name: product.name, quantity: 1, price: 100, total: 100,
    }], 'cash')).rejects.toThrow('Stock insuficiente');
    await expect(store.commitSale('r1', [{
      productId: 'p2', name: secondProduct.name, quantity: 1, price: 200, total: 200,
    }], 'cash', 10)).rejects.toThrow('El efectivo recibido no alcanza');

    const afterFailedSale = await store.loadKioskData();
    expect(afterFailedSale.products.find(item => item.id === 'p1')?.stock).toBe(0);
    expect(afterFailedSale.products.find(item => item.id === 'p2')?.stock).toBe(2);
    expect(afterFailedSale.sales).toHaveLength(1);
    expect(afterFailedSale.registers[0].balance).toBe(150);

    await store.commitSale('r1', [{
      productId: 'p2', name: secondProduct.name, quantity: 1, price: 200, total: 200,
    }], 'card');
    const afterCardSale = await store.loadKioskData();
    expect(afterCardSale.registers[0].balance).toBe(150); // Tarjeta no suma efectivo al cajón.
    const cardSale = afterCardSale.sales.find(item => item.paymentMethod === 'card')!;
    const partialReturn = await store.refundSale(cardSale.id, [{ productId: 'p2', quantity: 1, restock: true }], 'Producto devuelto');
    expect(partialReturn.total).toBe(200);
    expect(partialReturn.externalRefundPending).toBe(true);
    await expect(store.refundSale(cardSale.id, [{ productId: 'p2', quantity: 1, restock: false }], 'Segundo intento'))
      .rejects.toThrow('cantidad disponible');
    await expect(store.voidSale(cardSale.id, 'Anulación posterior')).rejects.toThrow('devolución parcial');

    const audit = await store.voidSale(sale.id, 'Venta de prueba anulada');
    expect(audit.saleId).toBe(sale.id);
    await expect(store.voidSale(sale.id, 'Intento duplicado')).rejects.toThrow('ya fue anulada');
    const afterVoid = await store.loadKioskData();
    expect(afterVoid.products.find(item => item.id === 'p1')?.stock).toBe(1);
    expect(afterVoid.registers[0].balance).toBe(50);
    expect(afterVoid.cashOperations).toHaveLength(2);
    expect(afterVoid.cashOperations.some(item => item.type === 'refund')).toBe(true);
    expect(afterVoid.voids).toHaveLength(1);
    expect(afterVoid.movements).toHaveLength(4);
    expect(afterVoid.saleReturns).toHaveLength(1);
    expect(afterVoid.saleReturns[0].externalRefundPending).toBe(true);
    await expect(store.adjustStock('p1', -2, 'Conteo físico')).rejects.toThrow('stock en negativo');
    await store.adjustStock('p1', 2, 'Conteo físico');
    const afterAdjustment = await store.loadKioskData();
    expect(afterAdjustment.products.find(item => item.id === 'p1')?.stock).toBe(3);
    expect(afterAdjustment.movements[0].type).toBe('adjustment');
    expect(afterAdjustment.movements[0].quantityDelta).toBe(2);

    await store.saveSupplier({ id: 'sup1', name: 'Distribuidora de prueba', phone: '', notes: '', createdAt: new Date() });
    const purchase = await store.receivePurchase('sup1', [{
      productId: 'p1', productName: 'Nombre anterior', quantity: 3, unitCost: 60, total: 180,
    }], 'Remito 123');
    expect(purchase.total).toBe(180);
    await expect(store.receivePurchase('sup1', [{
      productId: 'missing', productName: 'No existe', quantity: 2, unitCost: 20, total: 40,
    }], '')).rejects.toThrow('ya no existe');
    const afterPurchase = await store.loadKioskData();
    expect(afterPurchase.products.find(item => item.id === 'p1')?.stock).toBe(6);
    expect(afterPurchase.products.find(item => item.id === 'p1')?.cost).toBe(60);
    expect(afterPurchase.purchases).toHaveLength(1);
    expect(afterPurchase.suppliers).toHaveLength(1);
    expect(afterPurchase.movements.some(item => item.type === 'purchase')).toBe(true);
    expect(afterPurchase.movements).toHaveLength(6);
    await store.recordSupplierPayment(purchase.id, 100, 'transfer', 'Comprobante 123');
    await expect(store.recordSupplierPayment(purchase.id, 81, 'transfer', '')).rejects.toThrow('supera el saldo pendiente');
    const cashPayment = await store.recordSupplierPayment(purchase.id, 20, 'cash', 'Pago parcial efectivo');
    expect(cashPayment.cashSessionId).toBe(opened.id);
    await store.recordSupplierPayment(purchase.id, 60, 'transfer', 'Saldo final');
    const afterSupplierPayments = await store.loadKioskData();
    expect(afterSupplierPayments.supplierPayments).toHaveLength(3);
    expect(afterSupplierPayments.registers[0].balance).toBe(30);

    const cashSale = await store.commitSale('r1', [{
      productId: 'p1', name: product.name, quantity: 2, price: 1, total: 2,
    }], 'cash', 200);
    expect(cashSale.total).toBe(200);
    const cashReturn = await store.refundSale(cashSale.id, [{ productId: 'p1', quantity: 1, restock: false }], 'Devolución sin reposición');
    expect(cashReturn.total).toBe(100);
    expect(cashReturn.externalRefundPending).toBe(false);
    const afterCashReturn = await store.loadKioskData();
    expect(afterCashReturn.registers[0].balance).toBe(130);
    expect(afterCashReturn.products.find(item => item.id === 'p1')?.stock).toBe(4);

    await store.recordCashOperation('r1', 'income', 30, 'Fondo ingresado');
    await expect(store.recordCashOperation('r1', 'expense', 181, 'Egreso excesivo')).rejects.toThrow('supera el efectivo');
    await store.recordCashOperation('r1', 'expense', 20, 'Compra de insumos');
    const closed = await store.closeCashSession('r1', 138);
    expect(closed.expectedAmount).toBe(140);
    expect(closed.countedAmount).toBe(138);
    expect(closed.difference).toBe(-2);
    expect(closed.status).toBe('closed');
    await expect(store.commitSale('r1', [{ productId: 'p2', name: secondProduct.name, quantity: 1, price: 200, total: 200 }], 'cash'))
      .rejects.toThrow('Abrí el turno de caja');
    const cashData = await store.loadKioskData();
    expect(cashData.cashSessions).toHaveLength(1);
    expect(cashData.cashOperations).toHaveLength(7); // Ventas, devoluciones, pago al proveedor, ingreso y egreso

    const backup = await store.createBackup();
    await store.saveProduct({ ...product, name: 'Cambio temporal', stock: 9 });
    await store.restoreBackup(backup);
    const restored = await store.loadKioskData();
    expect(restored.products.find(item => item.id === 'p1')?.name).toBe(product.name);
    expect(restored.products.find(item => item.id === 'p1')?.stock).toBe(4);
    expect(restored.products.find(item => item.id === 'p1')?.cost).toBe(60);
    expect(restored.sales).toHaveLength(3);
    expect(restored.registers[0].balance).toBe(138);
    expect(restored.voids).toHaveLength(1);
    expect(restored.saleReturns).toHaveLength(2);
    expect(restored.movements).toHaveLength(7);
    expect(restored.suppliers).toHaveLength(1);
    expect(restored.purchases).toHaveLength(1);
    expect(restored.cashSessions).toHaveLength(1);
    expect(restored.cashOperations).toHaveLength(7);
    expect(restored.cashSessions[0].difference).toBe(-2);
    expect(restored.supplierPayments).toHaveLength(3);

    // Abre un segundo turno tras restaurar, para cubrir cobros mixtos sin reabrir IndexedDB.
    await store.openCashSession('r1', 50);

    const splitSale = await store.commitSale('r1', [{
      productId: 'p2', name: secondProduct.name, quantity: 2, price: 1, total: 2,
    }], [
      { method: 'cash', amount: 100 },
      { method: 'card', amount: 200 },
      { method: 'transfer', amount: 100 },
    ], 120);
    expect(splitSale.total).toBe(400);
    expect(splitSale.paymentMethod).toBe('mixed');
    expect(splitSale.paymentBreakdown).toEqual([
      { method: 'cash', amount: 100 },
      { method: 'card', amount: 200 },
      { method: 'transfer', amount: 100 },
    ]);
    expect(splitSale.amountReceived).toBe(120);
    expect(splitSale.change).toBe(20);
    let data = await store.loadKioskData();
    expect(data.registers[0].balance).toBe(150);

    const partial = await store.refundSale(splitSale.id, [{ productId: 'p2', quantity: 1, restock: true }], 'Devolución parcial mixta');
    expect(partial.total).toBe(200);
    expect(partial.cashRefundAmount).toBe(50);
    expect(partial.externalRefundAmount).toBe(150);
    expect(partial.externalRefundPending).toBe(true);
    data = await store.loadKioskData();
    expect(data.registers[0].balance).toBe(100);
    expect(data.cashOperations.find(operation => operation.reason.includes(partial.id))?.amount).toBe(50);

    await expect(store.commitSale('r1', [{
      productId: 'p1', name: product.name, quantity: 1, price: 1, total: 1,
    }], [{ method: 'cash', amount: 30 }, { method: 'card', amount: 60 }], 30))
      .rejects.toThrow('coincidir con el total');
    await expect(store.commitSale('r1', [{
      productId: 'p1', name: product.name, quantity: 1, price: 1, total: 1,
    }], [{ method: 'cash', amount: 40 }, { method: 'card', amount: 60 }], 20))
      .rejects.toThrow('no alcanza');

    const voidable = await store.commitSale('r1', [{
      productId: 'p1', name: product.name, quantity: 1, price: 1, total: 1,
    }], [{ method: 'cash', amount: 60 }, { method: 'transfer', amount: 40 }], 60);
    const voidRecord = await store.voidSale(voidable.id, 'Anulación de cobro mixto');
    expect(voidRecord.cashReversed).toBe(60);
    expect(voidRecord.externalReversalPending).toBe(true);
    data = await store.loadKioskData();
    expect(data.registers[0].balance).toBe(100);

    const splitBackup = await store.createBackup();
    expect(splitBackup.version).toBe(7);
    await store.restoreBackup(splitBackup);
    data = await store.loadKioskData();
    const restoredMixed = data.sales.find(item => item.id === splitSale.id)!;
    expect(restoredMixed.paymentBreakdown).toHaveLength(3);
    expect(data.saleReturns.find(record => record.saleId === splitSale.id)?.externalRefundAmount).toBe(150);
  });
});
