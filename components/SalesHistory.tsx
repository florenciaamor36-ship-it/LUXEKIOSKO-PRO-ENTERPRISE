import React, { useState } from 'react';
import { Sale, SaleReturn, SaleVoid } from '../types';
import { getCashPaymentAmount, getPaymentMethodLabel, getSalePaymentBreakdown, roundMoney } from '../utils/payments';
import { Clock, CreditCard, Banknote, Landmark, Ban, ShieldCheck, RotateCcw, X } from 'lucide-react';
import { formatARS } from '../utils/format';
import { toast } from 'react-hot-toast';

interface SalesHistoryProps {
  sales: Sale[];
  voids: SaleVoid[];
  returns: SaleReturn[];
  onVoidSale: (saleId: string, reason: string) => Promise<void>;
  onRefund: (saleId: string, items: Array<{ productId: string; quantity: number; restock: boolean }>, reason: string) => Promise<void>;
}

const SalesHistory: React.FC<SalesHistoryProps> = ({ sales, voids, returns, onVoidSale, onRefund }) => {
  const [refundSale, setRefundSale] = useState<Sale | null>(null);
  const [returnQuantities, setReturnQuantities] = useState<Record<string, number>>({});
  const [restockFlags, setRestockFlags] = useState<Record<string, boolean>>({});
  const [returnReason, setReturnReason] = useState('');
  const [savingReturn, setSavingReturn] = useState(false);
  const sortedSales = [...sales].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  const voidBySale = new Map(voids.map(record => [record.saleId, record]));
  const returnedQuantities = new Map<string, number>();
  for (const record of returns) for (const item of record.items) {
    const key = `${record.saleId}:${item.productId}`;
    returnedQuantities.set(key, (returnedQuantities.get(key) || 0) + item.quantity);
  }
  const refundTotal = refundSale?.items.reduce((sum, item) => sum + (returnQuantities[item.productId] || 0) * item.price, 0) || 0;
  const refundCashPortion = refundSale && refundSale.total > 0
    ? roundMoney(refundTotal * getCashPaymentAmount(refundSale) / refundSale.total)
    : 0;

  const openRefund = (sale: Sale) => {
    setRefundSale(sale);
    setReturnQuantities({});
    setRestockFlags(Object.fromEntries(sale.items.map(item => [item.productId, true])));
    setReturnReason('');
  };

  const submitRefund = async () => {
    if (!refundSale || returnReason.trim().length < 5 || savingReturn) return;
    const items = refundSale.items.map(item => ({ productId: item.productId, quantity: returnQuantities[item.productId] || 0, restock: restockFlags[item.productId] ?? true })).filter(item => item.quantity > 0);
    if (!items.length) { toast.error('Indicá al menos una cantidad a devolver.'); return; }
    setSavingReturn(true);
    try {
      await onRefund(refundSale.id, items, returnReason);
      setRefundSale(null);
    } catch { /* The parent displays the specific error; keep the form open. */ }
    finally { setSavingReturn(false); }
  };

  const getPaymentIcon = (method: Sale['paymentMethod']) => {
    switch (method) {
      case 'cash': return <Banknote size={16} className="text-green-600" />;
      case 'card': return <CreditCard size={16} className="text-blue-600" />;
      case 'transfer': return <Landmark size={16} className="text-purple-600" />;
      case 'mixed': return <CreditCard size={16} className="text-indigo-600" />;
    }
  };

  const getPaymentLabel = (method: Sale['paymentMethod']) => {
    switch (method) {
      case 'cash': return 'Efectivo';
      case 'card': return 'Tarjeta';
      case 'transfer': return 'Transferencia';
      case 'mixed': return 'Pago dividido';
    }
  };

  const requestVoid = async (sale: Sale) => {
    const reason = window.prompt(`Motivo obligatorio para anular la venta ${sale.id} (mínimo 5 caracteres):`);
    if (reason === null) return;
    if (reason.trim().length < 5) {
      toast.error('El motivo debe tener al menos 5 caracteres.');
      return;
    }
    const cashPart = getCashPaymentAmount(sale);
    const externalPart = Math.max(0, sale.total - cashPart);
    const refundNote = [cashPart > 0 ? `se revertirán ${formatARS(cashPart)} en caja` : '', externalPart > 0 ? `el reintegro electrónico de ${formatARS(externalPart)} quedará para hacer fuera del POS` : ''].filter(Boolean).join('; ');
    if (!window.confirm(`¿Anular completamente ${sale.id} por ${formatARS(sale.total)}? Se repondrá el stock y quedará el motivo en el historial${refundNote ? `. Además, ${refundNote}` : ''}.`)) return;
    await onVoidSale(sale.id, reason);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Historial de Ventas</h1>
        <p className="text-sm text-gray-500 mt-1">Las anulaciones se conservan como auditoría; no se borra la venta original.</p>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 text-gray-500 font-medium">
              <tr>
                <th className="px-6 py-4">Fecha y Hora</th>
                <th className="px-6 py-4">Productos</th>
                <th className="px-6 py-4">Pago / Estado</th>
                <th className="px-6 py-4">Total</th>
                <th className="px-6 py-4 text-right">Acción / auditoría</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {sortedSales.map(sale => {
                const voidRecord = voidBySale.get(sale.id);
                return (
                  <tr key={sale.id} className={`hover:bg-gray-50 transition-colors ${voidRecord ? 'bg-rose-50/40' : ''}`}>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <Clock size={16} className="text-gray-400" />
                        <div>
                          <p className="font-medium text-gray-800">{new Date(sale.timestamp).toLocaleDateString('es-AR')}</p>
                          <p className="text-xs text-gray-400">{new Date(sale.timestamp).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}</p>
                          <p className="text-[10px] text-gray-400">{sale.id}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap gap-1">
                        {sale.items.slice(0, 2).map((item, i) => (
                          <span key={i} className="text-[10px] bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full font-medium">{item.quantity}x {item.name}</span>
                        ))}
                        {sale.items.length > 2 && <span className="text-[10px] bg-blue-50 text-blue-600 px-2 py-0.5 rounded-full font-bold">+{sale.items.length - 2} más</span>}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        {getPaymentIcon(sale.paymentMethod)}
                        <span className="text-xs font-medium">{getPaymentLabel(sale.paymentMethod)}</span>
                      </div>
                      {sale.paymentMethod === 'mixed' && <div className="mt-1 space-y-0.5 text-[10px] text-gray-500">{getSalePaymentBreakdown(sale).map(payment => <p key={payment.method}>{getPaymentMethodLabel(payment.method)}: {formatARS(payment.amount)}</p>)}</div>}
                      {voidRecord && <span className="inline-flex items-center gap-1 mt-2 text-[10px] font-black uppercase text-rose-700"><Ban size={12} /> Anulada</span>}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`font-bold ${voidRecord ? 'line-through text-gray-400' : 'text-gray-800'}`}>{formatARS(sale.total)}</span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      {voidRecord ? (
                        <div className="max-w-xs ml-auto text-left text-xs text-rose-800">
                          <p className="inline-flex items-center gap-1 font-bold"><ShieldCheck size={13} /> Auditoría</p>
                          <p>Motivo: {voidRecord.reason}</p>
                          {voidRecord.cashReversed > 0 && <p>Efectivo revertido: {formatARS(voidRecord.cashReversed)}</p>}
                          {voidRecord.externalReversalPending && <p>Reintegro electrónico pendiente fuera del POS</p>}
                          <p>{new Date(voidRecord.timestamp).toLocaleString('es-AR')}</p>
                        </div>
                      ) : (
                        <div className="flex flex-col items-end gap-2">
                          <button type="button" onClick={() => openRefund(sale)} className="inline-flex items-center gap-2 rounded-lg border border-amber-200 px-3 py-2 text-xs font-bold text-amber-800 hover:bg-amber-50">
                            <RotateCcw size={14} /> Devolución parcial
                          </button>
                          <button type="button" onClick={() => requestVoid(sale)} className="inline-flex items-center gap-2 rounded-lg border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50">
                            <Ban size={14} /> Anular venta completa
                          </button>
                          {returns.filter(record => record.saleId === sale.id).map(record => <p key={record.id} className="max-w-xs text-left text-[10px] text-amber-800">Dev. {formatARS(record.total)} · {record.reason}{(record.cashRefundAmount ?? (record.paymentMethod === 'cash' ? record.total : 0)) > 0 ? ` · efectivo ${formatARS(record.cashRefundAmount ?? record.total)}` : ''}{record.externalRefundPending ? ` · reintegro externo pendiente${record.externalRefundAmount ? ` ${formatARS(record.externalRefundAmount)}` : ''}` : ''}</p>)}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {sales.length === 0 && <tr><td colSpan={5} className="py-20 text-center text-gray-400">Aún no se han registrado ventas.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {refundSale && (
        <div className="fixed inset-0 z-[120] grid place-items-center bg-slate-950/60 p-4" role="dialog" aria-modal="true" aria-label="Registrar devolución parcial">
          <div className="w-full max-w-2xl rounded-3xl bg-white p-6 shadow-2xl md:p-8">
            <div className="flex items-start justify-between gap-4">
              <div><h2 className="text-xl font-black text-slate-900">Devolución parcial</h2><p className="mt-1 text-xs text-slate-500">Venta {refundSale.id} · {getPaymentLabel(refundSale.paymentMethod)}</p>{refundSale.paymentMethod === 'mixed' && <p className="mt-1 text-[10px] text-slate-500">{getSalePaymentBreakdown(refundSale).map(payment => `${getPaymentMethodLabel(payment.method)} ${formatARS(payment.amount)}`).join(' · ')}</p>}</div>
              <button type="button" onClick={() => setRefundSale(null)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Cerrar"><X size={20} /></button>
            </div>
            {refundCashPortion > 0 && refundCashPortion < refundTotal && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">El POS descontará {formatARS(refundCashPortion)} del efectivo esperado. El resto, {formatARS(refundTotal - refundCashPortion)}, queda pendiente para reintegrar por fuera del sistema.</p>}
            {refundCashPortion === 0 && refundTotal > 0 && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">El POS registra la devolución, pero el reintegro electrónico de {getPaymentLabel(refundSale.paymentMethod).toLowerCase()} debe hacerse por fuera del sistema.</p>}
            {refundCashPortion === refundTotal && refundTotal > 0 && <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">La devolución se registrará en efectivo y se descontará de la caja al confirmar.</p>}
            <div className="mt-5 space-y-3">
              {refundSale.items.map(item => {
                const returned = returnedQuantities.get(`${refundSale.id}:${item.productId}`) || 0;
                const remaining = item.quantity - returned;
                return <div key={item.productId} className="grid grid-cols-1 gap-3 rounded-xl border border-slate-100 p-4 md:grid-cols-[1fr_90px_1.3fr] md:items-center">
                  <div><p className="font-bold text-slate-800">{item.name}</p><p className="text-xs text-slate-500">Compradas: {item.quantity} · Ya devueltas: {returned} · {formatARS(item.price)} c/u</p></div>
                  <input aria-label={`Cantidad devuelta de ${item.name}`} type="number" min="0" max={remaining} step="1" value={returnQuantities[item.productId] ?? 0} disabled={remaining === 0} onChange={event => setReturnQuantities({ ...returnQuantities, [item.productId]: Math.min(remaining, Math.max(0, Number(event.target.value))) })} className="w-full rounded-lg border border-slate-200 px-3 py-2" />
                  <label className="flex items-center gap-2 text-xs text-slate-700"><input type="checkbox" checked={restockFlags[item.productId] ?? true} onChange={event => setRestockFlags({ ...restockFlags, [item.productId]: event.target.checked })} /> Reponer unidades recibidas en inventario</label>
                </div>;
              })}
            </div>
            <label className="mt-4 block text-sm font-bold text-slate-700">Motivo obligatorio
              <textarea value={returnReason} onChange={event => setReturnReason(event.target.value)} maxLength={300} rows={2} className="mt-2 w-full rounded-xl border border-slate-200 p-3 font-normal" placeholder="Ej.: producto dañado, cambio o devolución del cliente" />
            </label>
            <div className="mt-5 flex flex-col-reverse justify-between gap-3 sm:flex-row sm:items-center">
              <p className="text-lg font-black text-slate-900">Reintegro registrado: {formatARS(refundTotal)}</p>
              <button type="button" disabled={savingReturn || refundTotal <= 0 || returnReason.trim().length < 5} onClick={submitRefund} className="rounded-xl bg-amber-600 px-5 py-3 font-bold text-white disabled:opacity-40">{savingReturn ? 'Guardando…' : 'Confirmar devolución'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SalesHistory;
