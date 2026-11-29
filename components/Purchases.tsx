import React, { useMemo, useState } from 'react';
import { PackagePlus, Truck, Plus, Trash2, ShoppingCart } from 'lucide-react';
import { Product, Purchase, PurchaseItem, Supplier } from '../types';
import { formatARS } from '../utils/format';

interface PurchasesProps {
  products: Product[];
  suppliers: Supplier[];
  purchases: Purchase[];
  onAddSupplier: (supplier: Omit<Supplier, 'id' | 'createdAt'>) => Promise<void>;
  onReceivePurchase: (supplierId: string, items: PurchaseItem[], note: string) => Promise<void>;
}

const Purchases: React.FC<PurchasesProps> = ({ products, suppliers, purchases, onAddSupplier, onReceivePurchase }) => {
  const [supplierName, setSupplierName] = useState('');
  const [supplierPhone, setSupplierPhone] = useState('');
  const [supplierNotes, setSupplierNotes] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [productId, setProductId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitCost, setUnitCost] = useState('');
  const [note, setNote] = useState('');
  const [items, setItems] = useState<PurchaseItem[]>([]);
  const [saving, setSaving] = useState(false);

  const selectedProduct = products.find(product => product.id === productId);
  const total = useMemo(() => items.reduce((sum, item) => sum + item.total, 0), [items]);

  const handleAddSupplier = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supplierName.trim()) return;
    setSaving(true);
    try {
      await onAddSupplier({ name: supplierName, phone: supplierPhone, notes: supplierNotes });
      setSupplierName(''); setSupplierPhone(''); setSupplierNotes('');
    } finally { setSaving(false); }
  };

  const addItem = () => {
    if (!selectedProduct) return;
    const parsedQuantity = Number(quantity);
    const parsedCost = Number(unitCost || selectedProduct.cost);
    if (!Number.isInteger(parsedQuantity) || parsedQuantity <= 0 || !Number.isFinite(parsedCost) || parsedCost < 0) return;
    const existing = items.find(item => item.productId === selectedProduct.id);
    if (existing) {
      setItems(items.map(item => item.productId === selectedProduct.id
        ? { ...item, quantity: item.quantity + parsedQuantity, unitCost: parsedCost, total: (item.quantity + parsedQuantity) * parsedCost }
        : item));
    } else {
      setItems([...items, { productId: selectedProduct.id, productName: selectedProduct.name, quantity: parsedQuantity, unitCost: parsedCost, total: parsedQuantity * parsedCost }]);
    }
    setProductId(''); setQuantity('1'); setUnitCost('');
  };

  const receive = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supplierId || items.length === 0 || saving) return;
    setSaving(true);
    try {
      await onReceivePurchase(supplierId, items, note);
      setItems([]); setNote('');
    } finally { setSaving(false); }
  };

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-3xl font-extrabold text-slate-900">Compras y proveedores</h1>
        <p className="text-slate-500 mt-1">Registrar una recepción aumenta el stock y guarda cada movimiento.</p>
      </header>

      <section className="bg-white rounded-3xl border border-slate-200 p-6 md:p-8 shadow-sm">
        <h2 className="flex items-center gap-2 text-xl font-extrabold text-slate-900 mb-5"><Truck size={21} /> Alta de proveedor</h2>
        <form onSubmit={handleAddSupplier} className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input required maxLength={120} value={supplierName} onChange={event => setSupplierName(event.target.value)} placeholder="Nombre del proveedor" className="rounded-xl border border-slate-200 px-4 py-3" />
          <input maxLength={80} value={supplierPhone} onChange={event => setSupplierPhone(event.target.value)} placeholder="Teléfono (opcional)" className="rounded-xl border border-slate-200 px-4 py-3" />
          <input maxLength={500} value={supplierNotes} onChange={event => setSupplierNotes(event.target.value)} placeholder="Nota (opcional)" className="rounded-xl border border-slate-200 px-4 py-3" />
          <button disabled={saving} className="rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white disabled:opacity-50">Guardar proveedor</button>
        </form>
        <p className="text-xs text-slate-500 mt-3">Proveedores cargados: {suppliers.length}. Sus datos se guardan solo en este dispositivo.</p>
      </section>

      <section className="bg-white rounded-3xl border border-slate-200 p-6 md:p-8 shadow-sm">
        <h2 className="flex items-center gap-2 text-xl font-extrabold text-slate-900 mb-5"><PackagePlus size={21} /> Registrar compra recibida</h2>
        {suppliers.length === 0 ? <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Primero cargá un proveedor.</p> : (
          <form onSubmit={receive} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <select required value={supplierId} onChange={event => setSupplierId(event.target.value)} className="rounded-xl border border-slate-200 px-4 py-3">
                <option value="">Elegir proveedor…</option>
                {suppliers.map(supplier => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}
              </select>
              <input maxLength={300} value={note} onChange={event => setNote(event.target.value)} placeholder="N° factura/remito o nota (opcional)" className="rounded-xl border border-slate-200 px-4 py-3 md:col-span-2" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
              <select value={productId} onChange={event => { setProductId(event.target.value); const p = products.find(item => item.id === event.target.value); setUnitCost(p ? String(p.cost) : ''); }} className="rounded-xl border border-slate-200 px-4 py-3 md:col-span-2">
                <option value="">Elegir producto…</option>
                {products.map(product => <option key={product.id} value={product.id}>{product.name} (stock {product.stock})</option>)}
              </select>
              <input type="number" min="1" step="1" value={quantity} onChange={event => setQuantity(event.target.value)} aria-label="Cantidad recibida" className="rounded-xl border border-slate-200 px-4 py-3" />
              <div className="flex gap-2">
                <input type="number" min="0" step="0.01" value={unitCost} onChange={event => setUnitCost(event.target.value)} aria-label="Costo unitario" placeholder="Costo unitario" className="min-w-0 flex-1 rounded-xl border border-slate-200 px-4 py-3" />
                <button type="button" onClick={addItem} disabled={!selectedProduct} title="Agregar producto" className="rounded-xl bg-slate-900 px-4 text-white disabled:opacity-40"><Plus size={18} /></button>
              </div>
            </div>
            <p className="text-xs text-slate-500">Costo sugerido: costo actual del producto. Al confirmar, actualiza el costo guardado al último costo de compra.</p>
            <div className="overflow-x-auto rounded-xl border border-slate-100">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-slate-500"><tr><th className="p-3">Producto</th><th className="p-3">Cantidad</th><th className="p-3">Costo unitario</th><th className="p-3">Subtotal</th><th className="p-3"></th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map(item => <tr key={item.productId}><td className="p-3 font-semibold">{item.productName}</td><td className="p-3">{item.quantity}</td><td className="p-3">{formatARS(item.unitCost)}</td><td className="p-3">{formatARS(item.total)}</td><td className="p-3 text-right"><button type="button" onClick={() => setItems(items.filter(row => row.productId !== item.productId))} className="text-rose-600"><Trash2 size={16} /></button></td></tr>)}
                  {items.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-slate-400">Agregá los productos recibidos.</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col md:flex-row justify-between md:items-center gap-4">
              <p className="text-xl font-black text-slate-900">Total de compra: {formatARS(total)}</p>
              <button disabled={!supplierId || items.length === 0 || saving} className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 font-bold text-white disabled:opacity-40"><ShoppingCart size={18} />{saving ? 'Guardando…' : 'Confirmar recepción y sumar stock'}</button>
            </div>
          </form>
        )}
      </section>

      <section className="bg-white rounded-3xl border border-slate-200 p-6 md:p-8 shadow-sm">
        <h2 className="text-xl font-extrabold text-slate-900 mb-4">Compras registradas</h2>
        <div className="space-y-3">
          {purchases.map(purchase => <article key={purchase.id} className="rounded-2xl border border-slate-100 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div><p className="font-bold text-slate-900">{purchase.supplierName}</p><p className="text-xs text-slate-500">{new Date(purchase.timestamp).toLocaleString('es-AR')} · {purchase.items.length} producto(s) · {purchase.id}</p>{purchase.note && <p className="text-xs text-slate-500 mt-1">{purchase.note}</p>}</div>
            <p className="font-black text-slate-900">{formatARS(purchase.total)}</p>
          </article>)}
          {purchases.length === 0 && <p className="text-sm text-slate-400">Todavía no hay compras recibidas.</p>}
        </div>
      </section>
    </div>
  );
};

export default Purchases;
