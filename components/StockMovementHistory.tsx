import React, { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import type { StockMovement } from '../types';
import { filterStockMovements, stockMovementLabel, stockMovementsToCsv, stockMovementTotals } from '../utils/stockMovements';

interface StockMovementHistoryProps {
  movements: StockMovement[];
}

const StockMovementHistory: React.FC<StockMovementHistoryProps> = ({ movements }) => {
  const [kind, setKind] = useState<'all' | StockMovement['type']>('all');
  const [query, setQuery] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const filtered = useMemo(() => filterStockMovements(movements, { kind, query, from, to }), [movements, kind, query, from, to]);
  const totals = useMemo(() => stockMovementTotals(filtered), [filtered]);
  const invalidRange = Boolean(from && to && from > to);

  const exportCsv = () => {
    const blob = new Blob([stockMovementsToCsv(filtered)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `luxekiosko-movimientos-stock-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="interactive-card overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-4 border-b border-slate-100 p-5 md:flex-row md:items-center md:justify-between md:p-6">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Historial de movimientos de stock</h2>
          <p className="mt-1 text-xs text-slate-500">Muestra variaciones registradas; no reconstruye saldos históricos anteriores a esta auditoría.</p>
        </div>
        <button type="button" onClick={exportCsv} disabled={filtered.length === 0} className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white disabled:opacity-40">
          <Download size={17} /> Exportar CSV
        </button>
      </div>
      <div className="grid grid-cols-1 gap-3 border-b border-slate-100 bg-slate-50/60 p-4 md:grid-cols-2 xl:grid-cols-4">
        <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 md:col-span-2 xl:col-span-1">
          <Search size={17} className="text-slate-400" />
          <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Producto, ID, referencia o motivo" className="min-w-0 flex-1 text-sm outline-none" />
        </label>
        <select aria-label="Filtrar tipo de movimiento" value={kind} onChange={event => setKind(event.target.value as typeof kind)} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
          <option value="all">Todos los movimientos</option>
          <option value="purchase">Compras recibidas</option>
          <option value="sale">Ventas</option>
          <option value="sale_return">Devoluciones</option>
          <option value="sale_void">Anulaciones</option>
          <option value="adjustment">Ajustes manuales</option>
        </select>
        <label className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600">Desde<input type="date" value={from} max={to || undefined} onChange={event => setFrom(event.target.value)} className="mt-1 block w-full text-sm font-normal text-slate-800 outline-none" /></label>
        <label className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600">Hasta<input type="date" value={to} min={from || undefined} onChange={event => setTo(event.target.value)} className="mt-1 block w-full text-sm font-normal text-slate-800 outline-none" /></label>
      </div>
      <div className="grid grid-cols-1 gap-3 px-5 pt-4 sm:grid-cols-3">
        <p className="rounded-xl bg-slate-50 p-3 text-xs font-semibold text-slate-600">Movimientos: <span className="text-slate-900">{filtered.length} / {movements.length}</span></p>
        <p className="rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">Unidades que entraron: <span className="font-black">+{totals.incoming}</span></p>
        <p className="rounded-xl bg-rose-50 p-3 text-xs font-semibold text-rose-800">Unidades que salieron: <span className="font-black">−{totals.outgoing}</span></p>
      </div>
      {invalidRange && <p role="alert" className="px-5 pt-3 text-xs font-semibold text-rose-700">La fecha inicial no puede ser posterior a la fecha final.</p>}
      <div className="mt-3 max-h-[520px] overflow-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="sticky top-0 bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-500">
            <tr><th className="px-5 py-3">Fecha y hora</th><th className="px-5 py-3">Producto</th><th className="px-5 py-3">Tipo / referencia</th><th className="px-5 py-3 text-right">Variación</th><th className="px-5 py-3">Motivo</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map(item => <tr key={item.id} className="motion-row hover:bg-slate-50">
              <td className="whitespace-nowrap px-5 py-3 text-xs text-slate-500">{new Date(item.timestamp).toLocaleString('es-AR')}</td>
              <td className="px-5 py-3"><p className="font-bold text-slate-800">{item.productName}</p><p className="text-[10px] text-slate-400">ID: {item.productId}</p></td>
              <td className="px-5 py-3"><p className="font-semibold text-slate-700">{stockMovementLabel(item.type)}</p><p className="text-[10px] text-slate-400">{item.referenceId}</p></td>
              <td className={`px-5 py-3 text-right font-black ${item.quantityDelta > 0 ? 'text-emerald-700' : 'text-rose-700'}`}>{item.quantityDelta > 0 ? '+' : ''}{item.quantityDelta} u.</td>
              <td className="max-w-[250px] truncate px-5 py-3 text-xs text-slate-600" title={item.reason || ''}>{item.reason || '—'}</td>
            </tr>)}
            {filtered.length === 0 && <tr><td colSpan={5} className="p-10 text-center text-sm text-slate-400">No hay movimientos que coincidan con el filtro.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
};

export default StockMovementHistory;
