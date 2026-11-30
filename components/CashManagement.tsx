import React, { useEffect, useMemo, useState } from 'react';
import { Banknote, LockKeyholeOpen, LockKeyhole, ArrowDownToLine, ArrowUpFromLine, ClipboardList } from 'lucide-react';
import { CashOperation, CashSession, RegisterSession } from '../types';
import { formatARS } from '../utils/format';
import PageHeading from './PageHeading';

interface CashManagementProps {
  registers: RegisterSession[];
  cashSessions: CashSession[];
  cashOperations: CashOperation[];
  onOpen: (registerId: string, openingAmount: number) => Promise<void>;
  onOperation: (registerId: string, type: 'income' | 'expense', amount: number, reason: string) => Promise<void>;
  onClose: (registerId: string, countedAmount: number) => Promise<void>;
}

const CashManagement: React.FC<CashManagementProps> = ({ registers, cashSessions, cashOperations, onOpen, onOperation, onClose }) => {
  const [registerId, setRegisterId] = useState(registers[0]?.id ?? '');
  const [opening, setOpening] = useState('0');
  const [incomeAmount, setIncomeAmount] = useState('');
  const [incomeReason, setIncomeReason] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseReason, setExpenseReason] = useState('');
  const [counted, setCounted] = useState('');
  const [busy, setBusy] = useState(false);
  const register = registers.find(item => item.id === registerId);
  const currentSession = cashSessions.find(session => session.registerId === registerId && session.status === 'open');
  const operations = useMemo(() => cashOperations.filter(item => item.registerId === registerId), [cashOperations, registerId]);
  const history = useMemo(() => cashSessions.filter(session => session.registerId === registerId), [cashSessions, registerId]);

  useEffect(() => {
    if (!registers.some(item => item.id === registerId)) {
      setRegisterId(registers[0]?.id ?? '');
    }
  }, [registers, registerId]);

  const safeRun = async (task: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try { await task(); } catch { /* The parent shows the specific error and preserves the form values. */ } finally { setBusy(false); }
  };

  return (
    <div className="space-y-8">
      <PageHeading title="Caja y arqueos" description="Abrí un turno, registrá movimientos de efectivo y cerralo contando el dinero físico." art="cash-3d" />

      <section className="bg-white rounded-3xl border border-slate-200 p-6 md:p-8 shadow-sm space-y-5">
        <div className="flex flex-col md:flex-row md:items-end gap-4">
          <label className="flex-1 text-sm font-bold text-slate-700">Caja
            <select value={registerId} onChange={event => setRegisterId(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3">
              {registers.length === 0 && <option value="">No hay cajas disponibles</option>}
              {registers.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <div className="rounded-xl bg-slate-50 px-5 py-3 min-w-56">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Efectivo esperado</p>
            <p className="text-xl font-black text-slate-900">{formatARS(register?.balance ?? 0)}</p>
          </div>
        </div>

        {!currentSession ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <h2 className="flex items-center gap-2 font-extrabold text-amber-900"><LockKeyholeOpen size={19} /> Turno cerrado</h2>
            <p className="text-sm text-amber-800 mt-1">Contá el fondo que realmente queda en el cajón. Ese importe será la base del próximo turno.</p>
            <div className="mt-4 flex flex-col sm:flex-row gap-3">
              <input aria-label="Fondo inicial" type="number" min="0" step="0.01" value={opening} onChange={event => setOpening(event.target.value)} className="rounded-xl border border-amber-200 bg-white px-4 py-3" />
              <button type="button" disabled={!register || busy} title={!register ? 'Elegí una caja para activar este botón.' : 'Abrir el turno de la caja seleccionada'} onClick={() => safeRun(() => onOpen(registerId, Number(opening)))} className="rounded-xl bg-amber-600 px-5 py-3 font-bold text-white disabled:cursor-not-allowed disabled:opacity-40">Abrir turno</button>
            </div>
            {!register && <p role="status" className="mt-3 text-sm font-semibold text-amber-800">Elegí una caja en el selector para habilitar la apertura del turno.</p>}
          </div>
        ) : (
          <div className="space-y-6">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div><h2 className="flex items-center gap-2 font-extrabold text-emerald-900"><LockKeyholeOpen size={19} /> Turno abierto</h2><p className="text-sm text-emerald-800">Inicio: {new Date(currentSession.openedAt).toLocaleString('es-AR')} · Fondo: {formatARS(currentSession.openingAmount)}</p></div>
              <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-emerald-800">{currentSession.id}</span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <CashOperationForm title="Ingreso de efectivo" button="Registrar ingreso" type="income" amount={incomeAmount} reason={incomeReason} disabled={busy} onAmount={setIncomeAmount} onReason={setIncomeReason} onSubmit={async () => safeRun(async () => { await onOperation(registerId, 'income', Number(incomeAmount), incomeReason); setIncomeAmount(''); setIncomeReason(''); })} />
              <CashOperationForm title="Egreso de efectivo" button="Registrar egreso" type="expense" amount={expenseAmount} reason={expenseReason} disabled={busy} onAmount={setExpenseAmount} onReason={setExpenseReason} onSubmit={async () => safeRun(async () => { await onOperation(registerId, 'expense', Number(expenseAmount), expenseReason); setExpenseAmount(''); setExpenseReason(''); })} />
            </div>

            <div className="rounded-2xl border border-indigo-200 bg-indigo-50 p-5">
              <h3 className="flex items-center gap-2 font-extrabold text-indigo-950"><ClipboardList size={18} /> Cierre y arqueo</h3>
              <p className="text-sm text-indigo-900 mt-1">Contá el efectivo físico, no copies el esperado. El sistema guardará la diferencia y no la corregirá en silencio.</p>
              <div className="mt-4 flex flex-col sm:flex-row gap-3">
                <input aria-label="Efectivo contado al cierre" type="number" min="0" step="0.01" value={counted} onChange={event => setCounted(event.target.value)} placeholder="Efectivo contado" className="rounded-xl border border-indigo-200 bg-white px-4 py-3" />
                <button type="button" disabled={busy || counted === ''} title={counted === '' ? 'Ingresá el efectivo contado para activar este botón.' : 'Guardar el conteo y cerrar el turno'} onClick={() => window.confirm('¿Cerrar el turno y guardar el arqueo?') && safeRun(async () => { await onClose(registerId, Number(counted)); setCounted(''); })} className="rounded-xl bg-indigo-700 px-5 py-3 font-bold text-white disabled:cursor-not-allowed disabled:opacity-40">Cerrar y guardar arqueo</button>
              </div>
              {counted === '' && <p role="status" className="mt-3 text-sm font-semibold text-indigo-800">Ingresá el efectivo que contaste para habilitar el cierre.</p>}
            </div>
          </div>
        )}
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
          <h2 className="font-extrabold text-slate-900 mb-4">Movimientos de esta caja</h2>
          <div className="space-y-3 max-h-[26rem] overflow-y-auto">
            {operations.map(item => <div key={item.id} className="flex justify-between gap-3 rounded-xl bg-slate-50 p-3">
              <div className="flex gap-3"><span className={`mt-0.5 ${item.type === 'income' || item.type === 'sale' ? 'text-emerald-600' : 'text-rose-600'}`}>{item.type === 'income' || item.type === 'sale' ? <ArrowDownToLine size={17} /> : <ArrowUpFromLine size={17} />}</span><div><p className="text-sm font-bold text-slate-800">{item.type === 'income' ? 'Ingreso' : item.type === 'sale' ? 'Venta en efectivo' : item.type === 'refund' ? 'Devolución' : item.type === 'supplier_payment' ? 'Pago a proveedor' : 'Egreso'} · {item.reason}</p><p className="text-[11px] text-slate-500">{new Date(item.timestamp).toLocaleString('es-AR')} · {item.cashSessionId}</p></div></div>
              <p className={`shrink-0 font-black ${item.type === 'income' || item.type === 'sale' ? 'text-emerald-700' : 'text-rose-700'}`}>{item.type === 'income' || item.type === 'sale' ? '+' : '−'}{formatARS(item.amount)}</p>
            </div>)}
            {operations.length === 0 && <p className="text-sm text-slate-400">Todavía no hay movimientos de efectivo.</p>}
          </div>
        </div>
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
          <h2 className="font-extrabold text-slate-900 mb-4">Historial de arqueos</h2>
          <div className="space-y-3 max-h-[26rem] overflow-y-auto">
            {history.map(session => <div key={session.id} className="rounded-xl border border-slate-100 p-4">
              <div className="flex justify-between gap-2"><p className="font-bold text-slate-800">{session.status === 'open' ? 'Abierto' : 'Cerrado'} · {session.registerName}</p><p className="text-xs text-slate-500">{new Date(session.openedAt).toLocaleString('es-AR')}</p></div>
              <p className="mt-2 text-xs text-slate-600">Fondo inicial: {formatARS(session.openingAmount)}</p>
              {session.status === 'closed' && <div className="mt-2 grid grid-cols-3 gap-2 text-xs"><p>Esperado<br /><b>{formatARS(session.expectedAmount ?? 0)}</b></p><p>Contado<br /><b>{formatARS(session.countedAmount ?? 0)}</b></p><p>Diferencia<br /><b className={(session.difference ?? 0) === 0 ? 'text-emerald-700' : 'text-rose-700'}>{formatARS(session.difference ?? 0)}</b></p></div>}
            </div>)}
            {history.length === 0 && <p className="text-sm text-slate-400">Esta caja todavía no tiene turnos registrados.</p>}
          </div>
        </div>
      </section>
    </div>
  );
};

interface CashOperationFormProps {
  title: string;
  button: string;
  type: 'income' | 'expense';
  amount: string;
  reason: string;
  disabled: boolean;
  onAmount: (value: string) => void;
  onReason: (value: string) => void;
  onSubmit: () => Promise<void>;
}

const CashOperationForm: React.FC<CashOperationFormProps> = ({ title, button, type, amount, reason, disabled, onAmount, onReason, onSubmit }) => (
  <div className="rounded-2xl border border-slate-200 p-5">
    <h3 className="flex items-center gap-2 font-extrabold text-slate-900">{type === 'income' ? <ArrowDownToLine size={18} className="text-emerald-600" /> : <ArrowUpFromLine size={18} className="text-rose-600" />}{title}</h3>
    <div className="mt-4 space-y-3">
      <input aria-label={`${title}: importe`} type="number" min="0.01" step="0.01" value={amount} onChange={event => onAmount(event.target.value)} placeholder="Importe" className="w-full rounded-xl border border-slate-200 px-4 py-3" />
      <input aria-label={`${title}: motivo`} maxLength={300} value={reason} onChange={event => onReason(event.target.value)} placeholder="Motivo obligatorio" className="w-full rounded-xl border border-slate-200 px-4 py-3" />
      <button type="button" disabled={disabled || !amount || Number(amount) <= 0 || reason.trim().length < 5} title={!amount || Number(amount) <= 0 ? 'Ingresá un importe mayor que cero.' : reason.trim().length < 5 ? 'Escribí un motivo de al menos 5 caracteres.' : undefined} onClick={onSubmit} className={`w-full rounded-xl px-4 py-3 font-bold text-white disabled:cursor-not-allowed disabled:opacity-40 ${type === 'income' ? 'bg-emerald-600' : 'bg-rose-600'}`}>{button}</button>
      {(!amount || Number(amount) <= 0) && <p className="text-xs text-slate-500">Ingresá un importe mayor que cero para habilitar el botón.</p>}
      {amount && Number(amount) > 0 && reason.trim().length < 5 && <p className="text-xs text-slate-500">Agregá un motivo de al menos 5 caracteres para habilitar el botón.</p>}
    </div>
  </div>
);

export default CashManagement;
