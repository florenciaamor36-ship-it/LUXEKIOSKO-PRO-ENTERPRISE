
import React, { useState } from 'react';
import { Product, StockMovement } from '../types';
import StockMovementHistory from './StockMovementHistory';
import { Plus, Search, Edit3, Trash2, X, MoreVertical, SlidersHorizontal } from 'lucide-react';
import { INITIAL_CATEGORIES } from '../constants';
import PageHeading from './PageHeading';
import { formatARS } from '../utils/format';

interface InventoryProps {
  products: Product[];
  movements: StockMovement[];
  onAdd: (product: Omit<Product, 'id'>) => Promise<void>;
  onUpdate: (id: string, updates: Partial<Product>) => Promise<void>;
  onDelete: (id: string) => void;
  onAdjustStock: (id: string, delta: number, reason: string) => Promise<void>;
}

const Inventory: React.FC<InventoryProps> = ({ products, movements, onAdd, onUpdate, onDelete, onAdjustStock }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  const filteredProducts = products.filter(p => 
    p.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    p.barcode.includes(searchTerm)
  );

  const handleStockAdjustment = async (product: Product) => {
    const rawDelta = window.prompt(`Ajuste para ${product.name}: usá un número positivo para sumar o negativo para descontar. Stock actual: ${product.stock}`);
    if (rawDelta === null) return;
    const delta = Number(rawDelta.trim());
    if (!Number.isInteger(delta) || delta === 0) {
      window.alert('Ingresá un número entero distinto de cero.');
      return;
    }
    const reason = window.prompt('Motivo obligatorio (por ejemplo: conteo físico, rotura o vencimiento):');
    if (reason === null) return;
    if (reason.trim().length < 5) {
      window.alert('El motivo debe tener al menos 5 caracteres.');
      return;
    }
    if (!window.confirm(`¿Confirmás el ajuste ${delta > 0 ? '+' : ''}${delta} para ${product.name}?`)) return;
    await onAdjustStock(product.id, delta, reason);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const productData = {
      name: formData.get('name') as string,
      price: Number(formData.get('price')),
      cost: Number(formData.get('cost')),
      stock: editingProduct ? editingProduct.stock : Number(formData.get('stock')),
      minStock: Number(formData.get('minStock')),
      category: formData.get('category') as string,
      barcode: formData.get('barcode') as string,
    };

    try {
      if (editingProduct) {
        await onUpdate(editingProduct.id, productData);
      } else {
        await onAdd(productData);
      }
      setIsModalOpen(false);
      setEditingProduct(null);
    } catch {
      // Keep the modal open so the user can correct the form or retry.
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-6 duration-700">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <PageHeading title="Gestión de Stock" description="Control total de inventario y reposición" art="inventory-3d" />
        <button 
          onClick={() => { setEditingProduct(null); setIsModalOpen(true); }}
          className="bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-3.5 rounded-2xl flex items-center gap-3 transition-all shadow-lg shadow-indigo-600/20 font-bold active:scale-95"
        >
          <Plus size={20} strokeWidth={3} />
          Nuevo Producto
        </button>
      </div>

      <div className="bg-white rounded-[2rem] shadow-sm border border-slate-200/60 overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex items-center gap-4 bg-slate-50/50">
          <div className="flex-1 flex items-center gap-3 bg-white px-5 py-3 rounded-xl border border-slate-200 shadow-sm focus-within:ring-2 focus-within:ring-indigo-500/10 transition-all">
            <Search size={18} className="text-slate-400" />
            <input 
              type="text" 
              placeholder="Buscar por descripción, SKU o código..." 
              className="flex-1 outline-none text-sm font-semibold text-slate-600"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <button className="p-3 text-slate-400 hover:text-slate-600 hover:bg-white rounded-xl transition-all border border-transparent hover:border-slate-200">
            <MoreVertical size={20} />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="bg-slate-50/50 text-slate-400 font-black uppercase tracking-widest text-[10px]">
                <th className="px-8 py-5">Producto / SKU</th>
                <th className="px-8 py-5">Categoría</th>
                <th className="px-8 py-5">Stock</th>
                <th className="px-8 py-5">Rentabilidad</th>
                <th className="px-8 py-5">Precio</th>
                <th className="px-8 py-5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredProducts.map(product => {
                const margin = product.price > 0 ? ((product.price - product.cost) / product.price * 100).toFixed(0) : '—';
                const isLowStock = product.stock <= product.minStock;
                return (
                  <tr key={product.id} className="hover:bg-slate-50/70 transition-colors group">
                    <td className="px-8 py-6">
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500 group-hover:bg-indigo-50 group-hover:text-indigo-600 transition-all">
                          <img src="/LUXEKIOSKO-PRO-ENTERPRISE/page-icons/inventory-3d.png" alt="" aria-hidden="true" className="h-8 w-8 object-contain" />
                        </div>
                        <div>
                          <p className="font-extrabold text-slate-800">{product.name}</p>
                          <p className="text-[10px] font-bold text-slate-400">ID: {product.barcode}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <span className="px-3 py-1.5 bg-slate-100 rounded-lg text-[10px] font-black uppercase tracking-wider text-slate-500">
                        {product.category}
                      </span>
                    </td>
                    <td className="px-8 py-6">
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                          <span className={`text-sm font-black ${isLowStock ? 'text-rose-500' : 'text-slate-700'}`}>
                            {product.stock} u.
                          </span>
                          {isLowStock && (
                            <span className="text-[9px] bg-rose-50 text-rose-500 px-2 py-0.5 rounded-full font-black uppercase tracking-tighter animate-pulse">Crítico</span>
                          )}
                        </div>
                        <div className="w-24 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div 
                            className={`h-full rounded-full transition-all duration-1000 ${isLowStock ? 'bg-rose-400' : 'bg-emerald-400'}`} 
                            style={{ width: `${Math.min(100, (product.stock / (product.minStock * 3)) * 100)}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <div className="flex flex-col">
                        <span className="text-emerald-600 font-black text-sm">{margin}%</span>
                        <span className="text-[10px] text-slate-400 font-bold">Ganancia</span>
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <p className="font-black text-slate-900 text-base tracking-tighter">{formatARS(product.price)}</p>
                      <p className="text-[10px] text-slate-400 font-bold italic">Costo: {formatARS(product.cost)}</p>
                    </td>
                    <td className="px-8 py-6 text-right">
                      <div className="flex justify-end gap-3 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100">
                        <button
                          type="button"
                          title="Ajustar stock con motivo"
                          onClick={() => handleStockAdjustment(product)}
                          className="p-2.5 text-slate-400 hover:text-emerald-600 hover:bg-white rounded-xl shadow-sm border border-transparent hover:border-slate-200 transition-all"
                        >
                          <SlidersHorizontal size={18} />
                        </button>
                        <button 
                          onClick={() => { setEditingProduct(product); setIsModalOpen(true); }}
                          className="p-2.5 text-slate-400 hover:text-indigo-600 hover:bg-white rounded-xl shadow-sm border border-transparent hover:border-slate-200 transition-all"
                        >
                          <Edit3 size={18} />
                        </button>
                        <button 
                          onClick={() => { if(confirm('¿Eliminar producto de forma permanente?')) onDelete(product.id); }}
                          className="p-2.5 text-slate-400 hover:text-rose-600 hover:bg-white rounded-xl shadow-sm border border-transparent hover:border-slate-200 transition-all"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filteredProducts.length === 0 && (
            <div className="py-32 text-center text-slate-400">
              <div className="bg-slate-50 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-4">
                <Search size={32} strokeWidth={1} />
              </div>
              <p className="font-bold">No se encontraron productos</p>
              <p className="text-xs">Intenta con otros términos de búsqueda</p>
            </div>
          )}
        </div>
      </div>

      <StockMovementHistory movements={movements} />

      {/* Modern Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-3 z-[100] animate-in fade-in duration-300">
          <div className="new-product-dialog bg-white rounded-3xl w-full max-w-3xl max-h-[calc(100dvh-24px)] shadow-2xl overflow-hidden border border-slate-200/50 animate-in zoom-in-95 duration-300 flex flex-col">
            <div className="px-5 py-3 border-b border-slate-100 flex justify-between items-center bg-slate-50/50 shrink-0">
              <div>
                <h2 className="text-xl font-black text-slate-900 tracking-tight">
                  {editingProduct ? 'Editar Producto' : 'Añadir al Catálogo'}
                </h2>
                <p className="text-slate-500 text-xs font-medium">Completá los datos del producto</p>
              </div>
              <button type="button" onClick={() => setIsModalOpen(false)} aria-label="Cerrar" className="p-2 text-slate-400 hover:text-slate-600 hover:bg-white rounded-xl transition-all border border-slate-100">
                <X size={20} strokeWidth={3} />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="new-product-form min-h-0 overflow-y-auto p-5 space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-3">
                <div className="col-span-2 lg:col-span-3">
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 ml-1">Descripción del Producto</label>
                  <input 
                    name="name" 
                    defaultValue={editingProduct?.name} 
                    required 
                    autoFocus
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 outline-none focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all font-bold" 
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 ml-1">Costo Unitario</label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold">$</span>
                    <input name="cost" type="number" step="0.01" defaultValue={editingProduct?.cost} required className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-4 py-2.5 outline-none focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all font-bold" />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 ml-1">Precio de Venta</label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold">$</span>
                    <input name="price" type="number" step="0.01" defaultValue={editingProduct?.price} required className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-4 py-2.5 outline-none focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all font-bold" />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 ml-1">{editingProduct ? 'Stock actual' : 'Stock inicial'}</label>
                  <input name="stock" type="number" min="0" defaultValue={editingProduct?.stock} required disabled={Boolean(editingProduct)} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 outline-none focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all font-bold disabled:text-slate-500 disabled:cursor-not-allowed" />
                  {editingProduct && <p className="text-[10px] text-slate-500 mt-1">Usá “Ajustar stock” para registrar cantidad y motivo.</p>}
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 ml-1">Mínimo Crítico</label>
                  <input name="minStock" type="number" defaultValue={editingProduct?.minStock} required className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 outline-none focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all font-bold" />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 ml-1">Categoría</label>
                  <select name="category" defaultValue={editingProduct?.category} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 outline-none focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all font-bold appearance-none">
                    {INITIAL_CATEGORIES.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 ml-1">SKU / Código Barras</label>
                  <input name="barcode" defaultValue={editingProduct?.barcode} required className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 outline-none focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all font-bold" />
                </div>
              </div>
              <div className="flex gap-3 pt-1">
                <button type="button" onClick={() => setIsModalOpen(false)} className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 py-2.5 rounded-xl font-extrabold transition-all">Cancelar</button>
                <button type="submit" className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white py-2.5 rounded-xl font-extrabold shadow-xl shadow-indigo-200 transition-all active:scale-95">
                  {editingProduct ? 'Guardar Cambios' : 'Registrar Producto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Inventory;
