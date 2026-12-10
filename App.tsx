import React, { useCallback, useEffect, useState } from 'react';
import { AppView, CashOperation, CashSession, Product, Purchase, PurchaseItem, RegisterSession, Sale, SaleItem, SalePayment, SaleReturn, SaleVoid, StockMovement, Supplier, SupplierPayment } from './types';
import { NAVIGATION_ITEMS } from './constants';
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import Inventory from './components/Inventory';
import POS from './components/POS';
import SalesHistory from './components/SalesHistory';
import Purchases from './components/Purchases';
import CashManagement from './components/CashManagement';
import SupplierAccount from './components/SupplierAccount';
import { Toaster, toast } from 'react-hot-toast';
import {
  adjustStock,
  importProducts,
  commitSale,
  receivePurchase,
  saveSupplier,
  openCashSession,
  refundSale,
  recordCashOperation,
  closeCashSession,
  recordSupplierPayment,
  createBackup,
  loadKioskData,
  removeProduct,
  voidSale,
  restoreBackup,
  saveProduct,
  saveRegisterCart,
} from './services/dataStore';

const App: React.FC = () => {
  const [view, setView] = useState<AppView>(AppView.DASHBOARD);
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [registers, setRegisters] = useState<RegisterSession[]>([]);
  const [voids, setVoids] = useState<SaleVoid[]>([]);
  const [saleReturns, setSaleReturns] = useState<SaleReturn[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [supplierPayments, setSupplierPayments] = useState<SupplierPayment[]>([]);
  const [cashSessions, setCashSessions] = useState<CashSession[]>([]);
  const [cashOperations, setCashOperations] = useState<CashOperation[]>([]);
  const [activeRegisterId, setActiveRegisterId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refreshData = useCallback(async () => {
    const data = await loadKioskData();
    setProducts(data.products);
    setSales(data.sales);
    setRegisters(data.registers);
    setVoids(data.voids);
    setSaleReturns(data.saleReturns);
    setStockMovements(data.movements);
    setSuppliers(data.suppliers);
    setPurchases(data.purchases);
    setSupplierPayments(data.supplierPayments);
    setCashSessions(data.cashSessions);
    setCashOperations(data.cashOperations);
  }, []);

  useEffect(() => {
    let mounted = true;
    loadKioskData().then(data => {
      if (!mounted) return;
      setProducts(data.products);
      setSales(data.sales);
      setRegisters(data.registers);
      setVoids(data.voids);
      setSaleReturns(data.saleReturns);
      setStockMovements(data.movements);
      setSuppliers(data.suppliers);
      setPurchases(data.purchases);
      setSupplierPayments(data.supplierPayments);
      setCashSessions(data.cashSessions);
      setCashOperations(data.cashOperations);
      setReady(true);
    }).catch(error => {
      console.error('No se pudo abrir el almacenamiento local:', error);
      if (!mounted) return;
      setLoadError('No se pudo abrir la base de datos local. No sigas usando la caja hasta resolverlo.');
    });
    return () => { mounted = false; };
  }, []);

  const addProduct = async (product: Omit<Product, 'id'>) => {
    const newProduct = { ...product, id: crypto.randomUUID?.() || `${Date.now()}-${Math.random()}` };
    try {
      await saveProduct(newProduct);
      await refreshData();
      toast.success('Producto agregado');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo guardar el producto');
      throw error;
    }
  };

  const updateProduct = async (id: string, updates: Partial<Product>) => {
    const existing = products.find(product => product.id === id);
    if (!existing) return;
    try {
      await saveProduct({ ...existing, ...updates, id });
      await refreshData();
      toast.success('Producto actualizado');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo guardar el producto');
      throw error;
    }
  };

  const changeStock = async (id: string, delta: number, reason: string) => {
    try {
      await adjustStock(id, delta, reason);
      await refreshData();
      toast.success('Ajuste de stock guardado en el historial');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo ajustar el stock');
    }
  };

  const deleteProduct = async (id: string) => {
    try {
      await removeProduct(id);
      await refreshData();
      toast.success('Producto eliminado');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo eliminar el producto');
    }
  };

  const updateRegisterCart = async (registerId: string, newCart: SaleItem[]) => {
    setRegisters(previous => previous.map(register => register.id === registerId ? { ...register, cart: newCart } : register));
    try {
      await saveRegisterCart(registerId, newCart);
    } catch (error) {
      await refreshData().catch(() => undefined);
      toast.error(error instanceof Error ? error.message : 'No se pudo guardar el carrito');
    }
  };

  const processSale = async (
    registerId: string,
    items: SaleItem[],
    paymentBreakdown: SalePayment[],
    amountReceived?: number,
  ): Promise<Sale> => {
    const sale = await commitSale(registerId, items, paymentBreakdown, amountReceived);
    await refreshData();
    return sale;
  };

  const addSupplier = async (supplier: Omit<Supplier, 'id' | 'createdAt'>) => {
    try {
      await saveSupplier({ ...supplier, id: crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`, createdAt: new Date() });
      await refreshData();
      toast.success('Proveedor guardado');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo guardar el proveedor');
      throw error;
    }
  };

  const receiveStockPurchase = async (supplierId: string, items: PurchaseItem[], note: string) => {
    try {
      await receivePurchase(supplierId, items, note);
      await refreshData();
      toast.success('Compra recibida; el stock quedó actualizado');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo registrar la compra');
      throw error;
    }
  };

  const openRegister = async (registerId: string, amount: number) => {
    try {
      await openCashSession(registerId, amount);
      await refreshData();
      toast.success('Turno de caja abierto');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo abrir la caja');
      throw error;
    }
  };

  const applyCashOperation = async (registerId: string, type: 'income' | 'expense', amount: number, reason: string) => {
    try {
      await recordCashOperation(registerId, type, amount, reason);
      await refreshData();
      toast.success(type === 'income' ? 'Ingreso de caja registrado' : 'Egreso de caja registrado');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo registrar el movimiento');
      throw error;
    }
  };

  const closeRegister = async (registerId: string, amount: number) => {
    try {
      const session = await closeCashSession(registerId, amount);
      await refreshData();
      const difference = session.difference ?? 0;
      toast.success(`Arqueo guardado. Diferencia: ${difference >= 0 ? '+' : ''}${difference.toLocaleString('es-AR')}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo cerrar la caja');
      throw error;
    }
  };

  const paySupplier = async (purchaseId: string, amount: number, method: SupplierPayment['method'], note: string) => {
    try {
      await recordSupplierPayment(purchaseId, amount, method, note);
      await refreshData();
      toast.success('Pago al proveedor registrado localmente.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo registrar el pago');
      throw error;
    }
  };

  const processRefund = async (saleId: string, items: Array<{ productId: string; quantity: number; restock: boolean }>, reason: string) => {
    try {
      const record = await refundSale(saleId, items, reason);
      await refreshData();
      toast.success(record.externalRefundPending
        ? 'Devolución anotada; el reintegro de tarjeta/transferencia debe hacerse fuera del POS.'
        : 'Devolución registrada en caja e inventario.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo registrar la devolución');
      throw error;
    }
  };

  const cancelSale = async (saleId: string, reason: string) => {
    try {
      await voidSale(saleId, reason);
      await refreshData();
      toast.success('Venta anulada; quedó registrada la reposición de stock.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo anular la venta');
    }
  };

  const exportBackup = async () => {
    try {
      const backup = await createBackup();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `luxekiosko-copia-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      toast.success('Copia descargada. Guardala también fuera de este equipo.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo crear la copia');
    }
  };

  const importBackup = async (file: File) => {
    try {
      if (file.size > 20 * 1024 * 1024) throw new Error('La copia supera el máximo permitido de 20 MB.');
      const parsed = JSON.parse(await file.text());
      await restoreBackup(parsed);
      await refreshData();
      setActiveRegisterId(null);
      toast.success('Copia restaurada correctamente');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo restaurar la copia');
    }
  };

  if (loadError) {
    return <div className="min-h-screen grid place-items-center bg-slate-50 p-6"><div role="alert" className="max-w-xl rounded-3xl border border-rose-200 bg-white p-8 text-center text-rose-800 shadow">{loadError}</div></div>;
  }
  if (!ready) {
    return <div className="min-h-screen grid place-items-center bg-slate-50 text-slate-600 font-semibold">Cargando los datos locales…</div>;
  }

  const renderView = () => {
    switch (view) {
      case AppView.DASHBOARD:
        return <Dashboard products={products} sales={sales} voids={voids} returns={saleReturns} registers={registers} onExportBackup={exportBackup} onImportBackup={importBackup} />;
      case AppView.INVENTORY:
        return <Inventory products={products} movements={stockMovements} onAdd={addProduct} onUpdate={updateProduct} onDelete={deleteProduct} onAdjustStock={changeStock} onImportProducts={async imported => {
          try {
            const count = await importProducts(imported);
            await refreshData();
            toast.success(`${count} productos importados correctamente.`);
          } catch (error) {
            const message = error instanceof Error ? error.message : 'No se pudieron importar los productos.';
            toast.error(message);
            throw error;
          }
        }} />;
      case AppView.POS:
        return (
          <POS
            products={products}
            registers={registers}
            activeRegisterId={activeRegisterId}
            onSelectRegister={setActiveRegisterId}
            onUpdateCart={(cart) => activeRegisterId && updateRegisterCart(activeRegisterId, cart)}
            onCompleteSale={(items, payments, amountReceived) => activeRegisterId ? processSale(activeRegisterId, items, payments, amountReceived) : Promise.reject(new Error('Elegí una caja antes de cobrar.'))}
          />
        );
      case AppView.SALES:
        return <SalesHistory sales={sales} voids={voids} returns={saleReturns} onVoidSale={cancelSale} onRefund={processRefund} />;
      case AppView.PURCHASES:
        return <Purchases products={products} suppliers={suppliers} purchases={purchases} onAddSupplier={addSupplier} onReceivePurchase={receiveStockPurchase} />;
      case AppView.CASH:
        return <CashManagement registers={registers} cashSessions={cashSessions} cashOperations={cashOperations} onOpen={openRegister} onOperation={applyCashOperation} onClose={closeRegister} />;
      case AppView.SUPPLIER_ACCOUNTS:
        return <SupplierAccount purchases={purchases} payments={supplierPayments} onPay={paySupplier} />;
      default:
        return <Dashboard products={products} sales={sales} voids={voids} returns={saleReturns} registers={registers} onExportBackup={exportBackup} onImportBackup={importBackup} />;
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar currentView={view} onViewChange={setView} items={NAVIGATION_ITEMS} />
      <main className="flex-1 p-4 md:p-8 overflow-y-auto max-h-screen">
        <div key={view} className="max-w-[1600px] mx-auto page-enter">{renderView()}</div>
      </main>
      <Toaster position="top-center" />
    </div>
  );
};

export default App;
