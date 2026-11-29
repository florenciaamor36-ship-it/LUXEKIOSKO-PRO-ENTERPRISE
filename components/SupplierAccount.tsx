import React, { useMemo, useState } from 'react';
import { CreditCard, CircleDollarSign, Landmark, ReceiptText, Wallet } from 'lucide-react';
import { Purchase, SupplierPayment } from '../types';
import { formatARS } from '../utils/format';

interface SupplierAccountProps {
  purchases: Purchase[];
  payments: SupplierPayment[];
  onPay: (purchaseId: string, amount: number, method: SupplierPayment['method'], note: string) => Promise<void>;
}

const SupplierAccount: React.FC<SupplierAccountProps> = ({ purchases, payments, onPay }) => {
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [methods, setMethods] = useState<Record<string, SupplierPayment['method']>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const paidByPurchase = useMemo(() => {
    const result = new Map<string, number>();
    for (const payment of payments) result.set(payment.purchaseId, (result.get(payment.purchaseId) || 0) + payment.amount);
    return result;
  }, [payments]);
  const openPurchases = purchases.filter(purchase => purchase.total - (paidByPurchase.get(purchase.id) || 0) > 0.005);
  const totalOwed = openPurchases.reduce((sum, purchase) => sum + purchase.total - (paidByPurchase.get(purchase.id) || 0), 0);

  const pay = async (purchase: Purchase) => {
    const key = purchase.id;
    const amount = Number(amounts[key]);
    const method = methods[key] || 'transfer';
    setSaving(key);
    try {
      await onPay(key, amount, method, notes[key] || '');
      setAmounts({ ...amounts, [key]: '' });
      setNotes({ ...notes, [key]: '' });
    } catch { /* parent shows exact error; preserve inputs */ }
    finally { setSaving(null); }
  };

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-3xl font-extrabold text-slate-900">Cuentas de proveedores</h1>
        <p className="text-slate-500 mt-1">Registrá pagos totales o parciales y consultá el saldo pendiente por compra.</p>
      </header>
      <section className="rounded-3xl border border-amber-200 bg-amber-50 p-6 md:p-8">
        <p className="text-sm font-bold uppercase tracking-wide text-amber-900">Saldo pendiente registrado</p>
        <p className="mt-2 text-3xl font-black text-amber-950">{formatARS(totalOwed)}</p>
        <p className="mt-2 text-xs text-amber-800">Se calcula con las compras recibidas menos los pagos anotados en este dispositivo. No verifica facturas ni confirma movimientos bancarios.</p>
      </section>
      <section className="space-y-4">
        {openPurchases.map(purchase => {
          const paid = paidByPurchase.get(purchase.id) || 0;
          const due = Math.max(0, purchase.total - paid);
          const method = methods[purchase.id] || 'transfer';
          return <article key={purchase.id} className="rounded-3xl border border-slate-200 bg-white p-5 md:p-6 shadow-sm">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div><h2 className="font-extrabold text-slate-900">{purchase.supplierName}</h2><p className="mt-1 text-xs text-slate-500">Compra {purchase.id} · {new Date(purchase.timestamp).toLocaleString('es-AR')}{purchase.note ? ` · ${purchase.note}` : ''}</p></div>
              <div className="text-left sm:text-right"><p className="text-xs text-slate-500">Total {formatARS(purchase.total)} · Pagado {formatARS(paid)}</p><p className="text-xl font-black text-rose-700">Pendiente {formatARS(due)}</p></div>
            </div>
            <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-[1fr_170px_1.3fr_auto] md:items-end">
              <label className="text-xs font-bold text-slate-600">Importe del pago<input type="number" min="0.01" max={due} step="0.01" value={amounts[purchase.id] || ''} onChange={event => setAmounts({ ...amounts, [purchase.id]: event.target.value })} placeholder={`Hasta ${due}`} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm font-normal" /></label>
              <label className="text-xs font-bold text-slate-600">Medio
                <select value={method} onChange={event => setMethods({ ...methods, [purchase.id]: event.target.value as SupplierPayment['method'] })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm font-normal">
                  <option value="transfer">Transferencia</option><option value="cash">Efectivo</option><option value="card">Tarjeta</option><option value="other">Otro</option>
                </select>
              </label>
              <label className="text-xs font-bold text-slate-600">Referencia / nota<input maxLength={300} value={notes[purchase.id] || ''} onChange={event => setNotes({ ...notes, [purchase.id]: event.target.value })} placeholder="Comprobante o detalle (opcional)" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm font-normal" /></label>
              <button type="button" disabled={saving === purchase.id || !amounts[purchase.id] || Number(amounts[purchase.id]) <= 0} onClick={() => pay(purchase)} className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-40"><CircleDollarSign size={17} />{saving === purchase.id ? 'Guardando…' : 'Registrar pago'}</button>
            </div>
          </article>;
        })}
        {openPurchases.length === 0 && <p className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-500">No hay saldos pendientes de compras registradas.</p>}
      </section>
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="flex items-center gap-2 font-extrabold text-slate-900"><ReceiptText size={19} /> Historial de pagos</h2>
        <div className="mt-4 space-y-3">
          {payments.map(payment => <div key={payment.id} className="flex flex-col justify-between gap-2 rounded-xl bg-slate-50 p-4 sm:flex-row sm:items-center">
            <div><p className="font-bold text-slate-800">{payment.supplierName} · {payment.method === 'cash' ? <><Wallet className="inline" size={14} /> Efectivo</> : payment.method === 'transfer' ? <><Landmark className="inline" size={14} /> Transferencia</> : payment.method === 'card' ? <><CreditCard className="inline" size={14} /> Tarjeta</> : 'Otro'}</p><p className="text-xs text-slate-500">{new Date(payment.timestamp).toLocaleString('es-AR')} · Compra {payment.purchaseId}{payment.note ? ` · ${payment.note}` : ''}</p></div>
            <p className="font-black text-emerald-700">{formatARS(payment.amount)}</p>
          </div>)}
          {payments.length === 0 && <p className="text-sm text-slate-400">Todavía no hay pagos registrados.</p>}
        </div>
      </section>
    </div>
  );
};

export default SupplierAccount;
