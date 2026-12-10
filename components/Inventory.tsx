
import React, { useState } from 'react';
import { Product, StockMovement } from '../types';
import StockMovementHistory from './StockMovementHistory';
import { Plus, Search, Edit3, Trash2, X, MoreVertical, Layers, SlidersHorizontal, Upload, FileSpreadsheet } from 'lucide-react';
import { parseProductCsv, type NewProduct, type ProductCsvParseResult } from '../utils/productCsv';
import { INITIAL_CATEGORIES } from '../constants';
import { formatARS } from '../utils/format';

interface InventoryProps {
  products: Product[];
  movements: StockMovement[];
  onAdd: (product: Omit<Product, 'id'>) => Promise<void>;
  onUpdate: (id: string, updates: Partial<Product>) => Promise<void>;
  onDelete: (id: string) => void;
  onAdjustStock: (id: string, delta: number, reason: string) => Promise<void>;
  onImportProducts: (products: NewProduct[]) => Promise<void>;
}

const Inventory: React.FC<InventoryProps> = ({ products, movements, onAdd, onUpdate, onDelete, onAdjustStock, onImportProducts }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [csvPreview, setCsvPreview] = useState<ProductCsvParseResult | null>(null);
  const [importingCsv, setImportingCsv] = useState(false);

  const filteredProducts = products.filter(p => 
    p.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    p.barcode.includes(searchTerm)
  );
  const categories = Array.from(new Set([
    ...INITIAL_CATEGORIES.map(category => category.name),
    ...products.map(product => product.category),
    editingProduct?.category || '',
  ].filter(Boolean)));

  const handleCsvFile = async (file?: File) => {
    if (!file) return;
    const parsed = parseProductCsv(await file.text());
    const existingCodes = new Set(products.map(product => product.barcode.trim().toLocaleLowerCase('es-AR')));
    const duplicateErrors = parsed.products.flatMap(product => existingCodes.has(product.barcode.trim().toLocaleLowerCase('es-AR'))
      ? [`El código ${product.barcode} ya existe en el inventario.`]
      : []);
    setCsvPreview({ products: parsed.products, errors: [...parsed.errors, ...duplicateErrors] });
  };

  const confirmCsvImport = async () => {
    if (!csvPreview || csvPreview.products.length === 0 || csvPreview.errors.length > 0) return;
    setImportingCsv(true);
    try {
      await onImportProducts(csvPreview.products);
      setCsvPreview(null);
    } catch {
      // El mensaje de error lo muestra el componente padre; se conserva la vista previa.
    } finally {
      setImportingCsv(false);
    }
  };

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
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Gestión de Stock</h1>
          <p className="text-slate-500 font-medium">Control total de inventario y reposición</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <a href="/plantilla-productos.csv" download className="bg-white hover:bg-slate-50 text-slate-700 px-5 py-3.5 rounded-2xl flex items-center gap-2 transition-all border border-slate-200 shadow-sm font-bold">
            <FileSpreadsheet size={18} /> Plantilla CSV
          </a>
          <label className="bg-white hover:bg-slate-50 text-slate-700 px-5 py-3.5 rounded-2xl flex items-center gap-2 transition-all border border-slate-200 shadow-sm font-bold cursor-pointer">
            <Upload size={18} /> Importar CSV
            <input type="file" accept=".csv,text/csv" className="sr-only" onChange={event => { void handleCsvFile(event.target.files?.[0]); event.target.value = ''; }} />
          </label>
          <button
            onClick={() => { setEditingProduct(null); setIsModalOpen(true); }}
            className="bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-3.5 rounded-2xl flex items-center gap-3 transition-all shadow-lg shadow-indigo-600/20 font-bold active:scale-95"
          >
            <Plus size={20} strokeWidth={3} />
            Nuevo Producto
          </button>
        </div>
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
                          <Layers size={18} />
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

      {csvPreview && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/60 p-4">
          <section role="dialog" aria-modal="true" aria-labelledby="csv-import-title" className="w-full max-w-4xl rounded-3xl bg-white shadow-2xl">
            <header className="flex items-center justify-between border-b border-slate-100 p-6">
              <div className="flex items-center gap-3">
                <FileSpreadsheet className="text-emerald-600" />
                <div><h2 id="csv-import-title" className="text-xl font-black text-slate-900">Vista previa de importación</h2><p className="text-sm text-slate-500">Los productos se agregan; nunca se actualizan ni se pisa el inventario existente.</p></div>
              </div>
              <button type="button" aria-label="Cerrar vista previa" onClick={() => setCsvPreview(null)} className="rounded-xl p-2 text-slate-500 hover:bg-slate-100"><X /></button>
            </header>
            <div className="max-h-[55vh] space-y-4 overflow-auto p-6">
              <p className="text-sm font-bold text-slate-700">{csvPreview.products.length} producto(s) válidos detectados</p>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-3">Nombre</th><th className="p-3">Código/SKU</th><th className="p-3">Categoría</th><th className="p-3">Precio</th><th className="p-3">Costo</th><th className="p-3">Stock</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">{csvPreview.products.slice(0, 10).map((product, index) => <tr key={`${product.barcode}-${index}`}><td className="p-3 font-semibold">{product.name}</td><td className="p-3">{product.barcode}</td><td className="p-3">{product.category}</td><td className="p-3">{formatARS(product.price)}</td><td className="p-3">{formatARS(product.cost)}</td><td className="p-3">{product.stock}</td></tr>)}</tbody>
                </table>
                {csvPreview.products.length > 10 && <p className="border-t border-slate-100 p-3 text-xs text-slate-500">Mostrando 10 de {csvPreview.products.length}; se importarán todos si confirmás.</p>}
              </div>
              {csvPreview.errors.length > 0 && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4"><p className="mb-2 font-bold text-rose-800">Corregí estos problemas antes de importar:</p><ul className="max-h-32 list-disc space-y-1 overflow-auto pl-5 text-sm text-rose-700">{csvPreview.errors.slice(0, 20).map((error, index) => <li key={`${error}-${index}`}>{error}</li>)}</ul>{csvPreview.errors.length > 20 && <p className="mt-2 text-xs text-rose-700">Y {csvPreview.errors.length - 20} error(es) más.</p>}</div>}
              <details className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600"><summary className="cursor-pointer font-bold">Formato de planilla aceptado</summary><p className="mt-2">CSV separado por coma, punto y coma o tabulación. Columnas obligatorias: <b>nombre, precio y código/SKU</b>. Opcionales: costo, stock, mínimo y categoría; si faltan se usan 0 o “Sin categoría”. Se aceptan encabezados en español o inglés.</p><p className="mt-2 font-mono text-xs">nombre;precio;costo;stock;minimo;categoria;codigo<br />Alfajor;1200;700;24;5;Golosinas;7790000000012</p></details>
            </div>
            <footer className="flex flex-wrap justify-end gap-3 border-t border-slate-100 p-6">
              <button type="button" onClick={() => setCsvPreview(null)} className="rounded-xl bg-slate-100 px-5 py-3 font-bold text-slate-700">Cancelar</button>
              <button type="button" onClick={() => void confirmCsvImport()} disabled={importingCsv || csvPreview.products.length === 0 || csvPreview.errors.length > 0} className="rounded-xl bg-indigo-600 px-5 py-3 font-bold text-white disabled:cursor-not-allowed disabled:opacity-40">{importingCsv ? 'Importando…' : `Importar ${csvPreview.products.length} productos`}</button>
            </footer>
          </section>
        </div>
      )}

      <StockMovementHistory movements={movements} />

      {/* Modern Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-4 z-[100] animate-in fade-in duration-300">
          <div className="bg-white rounded-[2.5rem] w-full max-w-2xl shadow-2xl overflow-hidden border border-slate-200/50 animate-in zoom-in-95 duration-300">
            <div className="p-8 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <div>
                <h2 className="text-2xl font-black text-slate-900 tracking-tight">
                  {editingProduct ? 'Editar Producto' : 'Añadir al Catálogo'}
                </h2>
                <p className="text-slate-500 text-sm font-medium">Completa los detalles maestros del producto</p>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="p-3 text-slate-400 hover:text-slate-600 hover:bg-white rounded-2xl transition-all border border-slate-100">
                <X size={20} strokeWidth={3} />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-10 space-y-8">
              <div className="grid grid-cols-2 gap-x-8 gap-y-6">
                <div className="col-span-2">
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1">Descripción del Producto</label>
                  <input 
                    name="name" 
                    defaultValue={editingProduct?.name} 
                    required 
                    autoFocus
                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3.5 outline-none focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all font-bold" 
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1">Costo Unitario</label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold">$</span>
                    <input name="cost" type="number" step="0.01" defaultValue={editingProduct?.cost} required className="w-full bg-slate-50 border border-slate-200 rounded-2xl pl-8 pr-5 py-3.5 outline-none focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all font-bold" />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1">Precio de Venta</label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold">$</span>
                    <input name="price" type="number" step="0.01" defaultValue={editingProduct?.price} required className="w-full bg-slate-50 border border-slate-200 rounded-2xl pl-8 pr-5 py-3.5 outline-none focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all font-bold" />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1">{editingProduct ? 'Stock actual' : 'Stock inicial'}</label>
                  <input name="stock" type="number" min="0" defaultValue={editingProduct?.stock} required disabled={Boolean(editingProduct)} className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3.5 outline-none focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all font-bold disabled:text-slate-500 disabled:cursor-not-allowed" />
                  {editingProduct && <p className="text-[10px] text-slate-500 mt-1">Usá “Ajustar stock” para registrar cantidad y motivo.</p>}
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1">Mínimo Crítico</label>
                  <input name="minStock" type="number" defaultValue={editingProduct?.minStock} required className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3.5 outline-none focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all font-bold" />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1">Categoría</label>
                  <select name="category" defaultValue={editingProduct?.category} className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3.5 outline-none focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all font-bold appearance-none">
                    {categories.map(category => <option key={category} value={category}>{category}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1">SKU / Código Barras</label>
                  <input name="barcode" defaultValue={editingProduct?.barcode} required className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-3.5 outline-none focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all font-bold" />
                </div>
              </div>
              <div className="flex gap-4 pt-6">
                <button type="button" onClick={() => setIsModalOpen(false)} className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 py-4 rounded-2xl font-extrabold transition-all">Cancelar</button>
                <button type="submit" className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white py-4 rounded-2xl font-extrabold shadow-xl shadow-indigo-200 transition-all active:scale-95">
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
