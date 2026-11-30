
import React, { useState, useMemo } from 'react';
import { Product, SaleItem, Sale, SalePayment, RegisterSession } from '../types';
import { getPaymentMethodLabel, getSalePaymentBreakdown, roundMoney } from '../utils/payments';
import { Search, Plus, Minus, Trash2, CreditCard, Banknote, Landmark, ShoppingBag, Zap, ArrowLeft, Printer, CheckCircle2, Camera } from 'lucide-react';
import BarcodeCameraScanner from './BarcodeCameraScanner';
import { toast } from 'react-hot-toast';
import { formatARS } from '../utils/format';

interface POSProps {
  products: Product[];
  registers: RegisterSession[];
  activeRegisterId: string | null;
  onSelectRegister: (id: string | null) => void;
  onUpdateCart: (cart: SaleItem[]) => void;
  onCompleteSale: (items: SaleItem[], paymentBreakdown: SalePayment[], amountReceived?: number) => Promise<Sale>;
}

const POS: React.FC<POSProps> = ({ 
  products, 
  registers, 
  activeRegisterId, 
  onSelectRegister, 
  onUpdateCart,
  onCompleteSale 
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<Sale['paymentMethod']>('cash');
  const [cashReceived, setCashReceived] = useState('');
  const [splitCash, setSplitCash] = useState('0');
  const [splitTransfer, setSplitTransfer] = useState('0');
  const [completedSale, setCompletedSale] = useState<Sale | null>(null);
  const [processingSale, setProcessingSale] = useState(false);
  const [showBarcodeScanner, setShowBarcodeScanner] = useState(false);

  const activeRegister = useMemo(() => 
    registers.find(r => r.id === activeRegisterId)
  , [registers, activeRegisterId]);

  const cart = activeRegister?.cart || [];

  const normalizedSearch = searchTerm.trim().toLocaleLowerCase('es-AR');
  const filteredProducts = normalizedSearch ? products.filter(p =>
    p.name.toLocaleLowerCase('es-AR').includes(normalizedSearch) ||
    p.barcode.includes(searchTerm.trim())
  ) : [];

  const handleBarcodeKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;
    const barcode = searchTerm.trim();
    if (!barcode) return;
    const product = products.find(item => item.barcode.trim() === barcode);
    if (!product) {
      toast.error(`No encontré el código ${barcode}`);
      return;
    }
    addToCart(product);
    setSearchTerm('');
  };

  const handleCameraBarcode = (barcode: string): boolean => {
    const product = products.find(item => item.barcode.trim() === barcode.trim());
    if (!product) {
      toast.error(`Leí ${barcode}, pero ese código no está cargado en Inventario.`);
      return false;
    }
    if (product.stock <= 0) {
      toast.error(`${product.name} no tiene stock disponible.`);
      return false;
    }
    addToCart(product);
    setSearchTerm('');
    toast.success(`Agregado: ${product.name}`);
    setShowBarcodeScanner(false);
    return true;
  };

  const addToCart = (product: Product) => {
    if (product.stock <= 0) {
      toast.error('Producto sin stock');
      return;
    }
    
    const existingIdx = cart.findIndex(item => item.productId === product.id);
    let newCart: SaleItem[];

    if (existingIdx !== -1) {
      if (cart[existingIdx].quantity >= product.stock) {
        toast.error('No hay más stock disponible');
        return;
      }
      newCart = cart.map((item, idx) => 
        idx === existingIdx 
          ? { ...item, quantity: item.quantity + 1, total: (item.quantity + 1) * item.price } 
          : item
      );
    } else {
      newCart = [...cart, {
        productId: product.id,
        name: product.name,
        price: product.price,
        quantity: 1,
        total: product.price
      }];
    }
    onUpdateCart(newCart);
  };

  const updateQuantity = (productId: string, delta: number) => {
    const newCart = cart.map(item => {
      if (item.productId === productId) {
        const product = products.find(p => p.id === productId);
        const newQty = Math.max(1, item.quantity + delta);
        if (product && newQty > product.stock) {
          toast.error('Stock insuficiente');
          return item;
        }
        return { ...item, quantity: newQty, total: newQty * item.price };
      }
      return item;
    });
    onUpdateCart(newCart);
  };

  const removeFromCart = (productId: string) => {
    onUpdateCart(cart.filter(item => item.productId !== productId));
  };

  const total = useMemo(() => cart.reduce((acc, item) => acc + item.total, 0), [cart]);
  const cashReceivedAmount = Number(cashReceived);
  const splitCashAmount = Number(splitCash);
  const splitTransferAmount = Number(splitTransfer);
  const splitCardAmount = roundMoney(total - splitCashAmount - splitTransferAmount);
  const cashPaymentAmount = paymentMethod === 'mixed' ? splitCashAmount : paymentMethod === 'cash' ? total : 0;
  const splitIsBalanced = paymentMethod !== 'mixed' || (
    Number.isFinite(splitCashAmount) && splitCashAmount >= 0 &&
    Number.isFinite(splitTransferAmount) && splitTransferAmount >= 0 &&
    splitCardAmount >= 0 && Math.abs(roundMoney(splitCashAmount + splitTransferAmount + splitCardAmount) - total) < 0.009
  );
  const cashIsEnough = cashPaymentAmount === 0 || (Number.isFinite(cashReceivedAmount) && cashReceivedAmount >= cashPaymentAmount);

  const getSelectedPayments = (): SalePayment[] => {
    if (paymentMethod !== 'mixed') return [{ method: paymentMethod as SalePayment['method'], amount: total }];
    const payments: SalePayment[] = [
      { method: 'cash', amount: roundMoney(splitCashAmount) },
      { method: 'card', amount: splitCardAmount },
      { method: 'transfer', amount: roundMoney(splitTransferAmount) },
    ];
    return payments.filter(payment => payment.amount > 0);
  };

  const handleFinishSale = async () => {
    if (cart.length === 0 || processingSale) return;
    if (!splitIsBalanced) {
      toast.error('Los medios de pago deben sumar exactamente el total.');
      return;
    }
    if (!cashIsEnough) {
      toast.error('El efectivo recibido debe cubrir la parte pagada en efectivo.');
      return;
    }
    setProcessingSale(true);
    try {
      const sale = await onCompleteSale(cart, getSelectedPayments(), cashPaymentAmount > 0 ? cashReceivedAmount : undefined);
      setCompletedSale(sale);
      setSearchTerm('');
      setCashReceived('');
      setSplitCash('0');
      setSplitTransfer('0');
      setPaymentMethod('cash');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo registrar la venta. No se modificaron los datos.');
    } finally {
      setProcessingSale(false);
    }
  };

  const printTicket = () => {
    window.print();
  };

  // 1. Initial Selection Screen
  if (!activeRegisterId) {
    return (
      <div className="space-y-8 animate-in fade-in zoom-in-95 duration-500 max-w-5xl mx-auto">
        <header className="text-center space-y-2">
          <h1 className="text-4xl font-black text-slate-900 tracking-tight">Terminales de Venta</h1>
          <p className="text-slate-500 font-medium">Seleccione una caja para comenzar a operar</p>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pt-10">
          {registers.map((reg) => (
            <button
              key={reg.id}
              onClick={() => onSelectRegister(reg.id)}
              className="group bg-white p-8 rounded-[2.5rem] border border-slate-200/60 shadow-sm hover:shadow-2xl hover:shadow-indigo-500/10 hover:-translate-y-2 transition-all duration-300 text-left flex flex-col items-center"
            >
              <div className="mb-6 flex h-24 w-24 items-center justify-center rounded-[1.75rem] border-2 border-white bg-gradient-to-br from-sky-50 via-indigo-100 to-blue-200 p-2 shadow-lg transition-all duration-300 group-hover:-translate-y-1 group-hover:shadow-xl" style={{ boxShadow: "0 9px 17px rgba(37,99,235,0.18), inset 0 4px 7px rgba(255,255,255,0.95), inset 0 -4px 7px rgba(37,99,235,0.12)" }}>
                <TerminalMachineIcon />
              </div>
              <h3 className="text-2xl font-black text-slate-800 mb-1">{reg.name}</h3>
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-4">Terminal {reg.id}</p>
              
              <div className="w-full pt-4 border-t border-slate-100 flex justify-between items-center">
                <div className="flex flex-col">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">Efectivo acum.</span>
                  <span className="text-xl font-black text-slate-900">{formatARS(reg.balance)}</span>
                </div>
                <div className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-wider ${reg.cart.length > 0 ? 'bg-amber-100 text-amber-600' : 'bg-emerald-100 text-emerald-600'}`}>
                  {reg.cart.length > 0 ? `${reg.cart.length} Pendientes` : 'Disponible'}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  // 2. Full-screen checkout workspace
  return (
    <>
      <div className="flex min-h-[calc(100vh-150px)] flex-col gap-3 animate-in fade-in duration-500 lg:h-[calc(100vh-160px)] lg:min-h-[560px]">
        {/* Active register header */}
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-3 shadow-lg sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <button type="button" aria-label="Volver a selección de caja" onClick={() => onSelectRegister(null)} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-slate-800 text-white hover:bg-slate-700">
              <ArrowLeft size={20} strokeWidth={3} />
            </button>
            <div>
              <h2 className="font-black tracking-tight text-white">{activeRegister?.name}</h2>
              <p className="text-[10px] font-black uppercase tracking-widest text-indigo-300">Caja activa · venta en curso</p>
            </div>
          </div>
          <div className="flex gap-2 sm:w-auto">
            <div className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 sm:flex-none">
              <p className="truncate text-[9px] font-black uppercase text-slate-400">Efectivo en caja</p>
              <p className="truncate font-black text-white">{formatARS(activeRegister?.balance)}</p>
            </div>
            <div className="min-w-0 flex-1 rounded-xl px-3 py-2 sm:flex-none shadow-md" style={{ background: "linear-gradient(180deg, #818cf8 0%, #4338ca 100%)" }}>
              <p className="truncate text-[9px] font-black uppercase text-indigo-100">Total de la compra</p>
              <p className="truncate font-black text-white">{formatARS(total)}</p>
            </div>
          </div>
        </div>

        {/* Product search stays compact; the entire workspace below belongs to the customer's order */}
        <section className="relative z-10 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm md:p-4" aria-label="Agregar productos a la compra">
          <div className="flex items-center gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 focus-within:ring-2 focus-within:ring-indigo-500/20">
              <Search size={19} className="shrink-0 text-slate-400" />
              <input type="text" placeholder="Escaneá o buscá un producto por nombre o código…" aria-label="Buscar producto por nombre o código de barras" className="min-w-0 flex-1 bg-transparent text-sm font-semibold outline-none" value={searchTerm} onChange={event => setSearchTerm(event.target.value)} onKeyDown={handleBarcodeKeyDown} autoFocus />
            </div>
            <button type="button" onClick={() => setShowBarcodeScanner(true)} className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 font-bold text-white hover:bg-indigo-700" aria-label="Escanear con la cámara">
              <Camera size={19} /><span className="hidden sm:inline">Escanear</span>
            </button>
          </div>
          {normalizedSearch && (
            <div className="absolute inset-x-3 top-full mt-1 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl md:inset-x-4">
              {filteredProducts.length ? filteredProducts.map(product => (
                <button key={product.id} type="button" onClick={() => { addToCart(product); setSearchTerm(''); }} disabled={product.stock <= 0} className="flex w-full items-center gap-3 border-b border-slate-100 px-4 py-3 text-left last:border-b-0 hover:bg-indigo-50 disabled:opacity-50">
                  <Plus size={18} className="shrink-0 text-indigo-600" />
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-slate-900">{product.name}</span><span className="block text-xs text-slate-500">Código {product.barcode} · Stock {product.stock}</span></span>
                  <span className="shrink-0 text-sm font-black text-slate-900">{formatARS(product.price)}</span>
                </button>
              )) : <p className="p-4 text-sm text-slate-500">No hay productos que coincidan con “{searchTerm}”.</p>}
            </div>
          )}
        </section>

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(340px,400px)]">
        {/* Customer's itemized purchase list on the left */}
        <section className="flex min-h-[420px] flex-col overflow-hidden rounded-2xl border-2 border-indigo-100 bg-white shadow-md lg:min-h-0" aria-label="Resumen de compra">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3 md:px-6">
            <div><h3 className="text-lg font-black text-slate-900 md:text-xl">Resumen de compra</h3><p className="text-xs text-slate-500">Productos que lleva el cliente</p></div>
            <span className="rounded-full bg-indigo-100 px-3 py-1.5 text-xs font-black text-indigo-800">{cart.reduce((sum, item) => sum + item.quantity, 0)} artículos</span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3 md:p-5 custom-scrollbar">
            {cart.length ? (
              <div className="space-y-2">
                <div className="hidden grid-cols-[minmax(0,1fr)_120px_140px_140px_48px] items-center gap-3 px-4 pb-2 text-xs font-black uppercase tracking-wide text-slate-500 md:grid">
                  <span>Producto</span><span className="text-right">Precio unitario</span><span className="text-center">Cantidad</span><span className="text-right">Subtotal</span><span />
                </div>
                {cart.map(item => (
                  <div key={item.productId} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-3 shadow-sm md:grid-cols-[minmax(0,1fr)_120px_140px_140px_48px] md:gap-3 md:px-4">
                    <div className="min-w-0"><p className="break-words text-base font-extrabold leading-snug text-slate-900 md:text-lg">{item.name}</p><p className="mt-1 text-xs text-slate-500 md:hidden">{formatARS(item.price)} c/u</p></div>
                    <span className="hidden text-right text-sm font-semibold text-slate-700 md:block">{formatARS(item.price)}</span>
                    <div className="col-start-1 row-start-2 flex w-fit items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1 md:col-auto md:row-auto md:mx-auto">
                      <button type="button" aria-label={`Quitar una unidad de ${item.name}`} onClick={() => updateQuantity(item.productId, -1)} className="grid h-9 w-9 place-items-center rounded-md text-indigo-700 hover:bg-white"><Minus size={18} strokeWidth={3} /></button>
                      <span className="w-9 text-center text-base font-black text-slate-900">{item.quantity}</span>
                      <button type="button" aria-label={`Agregar una unidad de ${item.name}`} onClick={() => updateQuantity(item.productId, 1)} className="grid h-9 w-9 place-items-center rounded-md text-indigo-700 hover:bg-white"><Plus size={18} strokeWidth={3} /></button>
                    </div>
                    <span className="col-start-2 row-span-2 row-start-1 whitespace-nowrap text-right text-base font-black text-slate-900 md:col-auto md:row-auto md:text-lg">{formatARS(item.total)}</span>
                    <button type="button" aria-label={`Quitar ${item.name} de la compra`} onClick={() => removeFromCart(item.productId)} className="hidden h-10 w-10 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 md:grid"><Trash2 size={19} /></button>
                    <button type="button" aria-label={`Quitar ${item.name} de la compra`} onClick={() => removeFromCart(item.productId)} className="col-start-2 row-start-2 justify-self-end rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 md:hidden"><Trash2 size={18} /></button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid h-full min-h-[240px] place-items-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 px-6 text-center text-slate-500">
                <div><ShoppingBag size={40} className="mx-auto mb-3 text-slate-300" /><p className="text-lg font-bold text-slate-700">Todavía no hay productos</p><p className="mt-1 text-sm">Escaneá un artículo o buscá arriba para agregarlo.</p></div>
              </div>
            )}
          </div>
        </section>

        {/* All payment controls on the right */}
        <section className="flex flex-col rounded-2xl border border-slate-200 bg-white p-3 shadow-sm md:p-4" aria-label="Cobro de la compra">
          <h3 className="mb-3 text-lg font-black text-slate-900">Cobro</h3>
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: 'cash', label: 'Efectivo', icon: <Banknote size={18} /> },
              { id: 'card', label: 'Tarjeta', icon: <CreditCard size={18} /> },
              { id: 'transfer', label: 'Transferencia', icon: <Landmark size={18} /> },
              { id: 'mixed', label: 'Pago dividido', icon: <ShoppingBag size={18} /> },
            ].map(method => (
              <button key={method.id} type="button" onClick={() => setPaymentMethod(method.id as Sale['paymentMethod'])} className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-xs font-black transition md:text-sm ${paymentMethod === method.id ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-indigo-300'}`}>
                {method.icon}{method.label}
              </button>
            ))}
          </div>

          {paymentMethod === 'mixed' && (
            <div className="mt-3 grid grid-cols-1 gap-2 rounded-xl border border-indigo-100 bg-indigo-50 p-3">
              <label className="text-xs font-bold text-slate-700">Efectivo aplicado<input aria-label="Importe pagado en efectivo" type="number" min="0" step="0.01" inputMode="decimal" value={splitCash} onChange={event => setSplitCash(event.target.value)} className="mt-1 w-full rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm font-bold" /></label>
              <label className="text-xs font-bold text-slate-700">Transferencia aplicada<input aria-label="Importe pagado por transferencia" type="number" min="0" step="0.01" inputMode="decimal" value={splitTransfer} onChange={event => setSplitTransfer(event.target.value)} className="mt-1 w-full rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm font-bold" /></label>
              <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-xs font-bold text-slate-700"><span>Tarjeta (resto)</span><span>{formatARS(Math.max(0, splitCardAmount))}</span></div>
              {!splitIsBalanced && <p role="alert" className="text-xs font-bold text-rose-700">Los importes en efectivo y transferencia no pueden superar el total.</p>}
              <p className="text-[10px] text-slate-600">El POS registra los importes; no verifica pagos con tarjeta ni transferencias.</p>
            </div>
          )}

          {cashPaymentAmount > 0 && (
            <div className="mt-3 grid grid-cols-1 items-end gap-2 rounded-xl border border-emerald-100 bg-emerald-50 p-3 sm:grid-cols-2">
              <label htmlFor="cash-received" className="text-xs font-black text-emerald-900">Efectivo recibido · aplicado {formatARS(cashPaymentAmount)}<input id="cash-received" type="number" min={cashPaymentAmount} step="0.01" inputMode="decimal" value={cashReceived} onChange={event => setCashReceived(event.target.value)} placeholder={`Mínimo ${cashPaymentAmount.toFixed(2)}`} className="mt-1 w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-base font-bold text-slate-900" /></label>
              <div className="flex items-center justify-between rounded-lg bg-white px-3 py-3 text-sm font-bold text-emerald-900"><span>Vuelto</span><span>{formatARS(Math.max(0, cashReceivedAmount - cashPaymentAmount))}</span></div>
            </div>
          )}

          <div className="mt-auto flex flex-col gap-3 border-t border-slate-100 pt-4">
            <div><p className="text-xs font-black uppercase tracking-widest text-slate-500">Total a cobrar</p><p className="text-3xl font-black tracking-tight text-indigo-700 md:text-4xl">{formatARS(total)}</p></div>
            <button type="button" onClick={handleFinishSale} disabled={cart.length === 0 || processingSale || !cashIsEnough || !splitIsBalanced} className="flex min-h-16 w-full items-center justify-center gap-3 rounded-xl bg-emerald-600 px-4 py-4 text-lg font-black text-white shadow-lg transition hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 md:text-xl">
              {processingSale ? 'REGISTRANDO COBRO…' : 'COBRAR'}<Zap size={21} className="fill-emerald-200 text-emerald-200" />
            </button>
            <p className="text-center text-xs text-slate-500">Imprimir el ticket es opcional. Podés cobrar y continuar sin imprimirlo.</p>
          </div>
        </section>
        </div>
      </div>


      {showBarcodeScanner && (
        <BarcodeCameraScanner
          onDetected={handleCameraBarcode}
          onClose={() => setShowBarcodeScanner(false)}
        />
      )}

      {/* 3. Ticket Modal */}
      {completedSale && (
        <div id="ticket-overlay" className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/80 p-3 backdrop-blur-xl animate-in fade-in duration-300 print:bg-white print:p-0">
          <div className="flex max-h-[96vh] w-full max-w-md flex-col gap-3 overflow-y-auto print:max-h-none print:max-w-none print:overflow-visible">
            
            {/* Success Animation */}
            <div className="text-center print:hidden">
              <div className="inline-flex items-center justify-center w-20 h-20 bg-emerald-500 text-white rounded-full mb-4 animate-bounce">
                <CheckCircle2 size={40} strokeWidth={3} />
              </div>
              <h2 className="text-2xl font-black text-white">Venta Exitosa</h2>
              <p className="text-slate-300">Venta registrada. Podés imprimir el comprobante o seguir sin ticket.</p>
            </div>

            {/* Thermal Ticket Container */}
            <div 
              id="ticket-print"
              className="mx-auto w-full max-w-[380px] space-y-4 rounded-sm bg-white p-6 font-mono text-slate-800 shadow-2xl print:shadow-none print:p-0"
              style={{ width: '100%' }}
            >
              <div className="text-center space-y-1">
                <h3 className="text-xl font-bold uppercase tracking-tighter">LUXEKIOSKO PRO</h3>
                <p className="text-xs">Terminal: {activeRegister?.name}</p>
                <p className="text-xs">ID Caja: {activeRegisterId}</p>
                <p className="text-xs">{completedSale.timestamp.toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })}</p>
                <p className="text-[10px] mt-2 border-y border-dashed border-slate-300 py-1">TRANS: {completedSale.id}</p>
              </div>

              <div className="space-y-2 border-y border-dashed border-slate-300 py-3">
                <div className="grid grid-cols-[1fr_auto] gap-2 border-b border-slate-200 pb-2 text-[9px] font-bold uppercase">
                  <span>Artículo · cantidad × precio unitario</span>
                  <span className="text-right">Importe</span>
                </div>
                {completedSale.items.map((item, i) => (
                  <div key={`${item.productId}-${i}`} className="grid grid-cols-[1fr_auto] items-start gap-2 text-[10px] leading-snug">
                    <div className="min-w-0">
                      <p className="break-words font-bold">{item.name}</p>
                      <p className="text-[9px] text-slate-600">{item.quantity} × {formatARS(item.price)} c/u</p>
                    </div>
                    <span className="whitespace-nowrap text-right font-bold">{formatARS(item.total)}</span>
                  </div>
                ))}
              </div>

              <div className="border-t-2 border-dashed border-slate-300 pt-4 space-y-1">
                <div className="flex justify-between text-sm font-bold">
                  <span>TOTAL:</span>
                  <span className="text-lg">{formatARS(completedSale.total)}</span>
                </div>
                <div className="flex justify-between text-[10px]">
                  <span className="uppercase">Pago: {getPaymentMethodLabel(completedSale.paymentMethod)}</span>
                </div>
                {getSalePaymentBreakdown(completedSale).map(payment => (
                  <div key={payment.method} className="flex justify-between text-[10px]"><span>{getPaymentMethodLabel(payment.method)}:</span><span>{formatARS(payment.amount)}</span></div>
                ))}
                {completedSale.amountReceived !== undefined && (
                  <>
                    <div className="flex justify-between text-[10px]"><span>Recibido:</span><span>{formatARS(completedSale.amountReceived)}</span></div>
                    <div className="flex justify-between text-[10px] font-bold"><span>Vuelto:</span><span>{formatARS(completedSale.change || 0)}</span></div>
                  </>
                )}
              </div>

              <div className="border-t border-dashed border-slate-300 pt-4 text-center">
                <p className="text-[10px] font-bold uppercase tracking-widest">¡Gracias por tu compra!</p>
                <p className="mt-1 text-[8px] text-slate-500">Comprobante interno de venta · no es factura fiscal</p>
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-3 print:hidden">
              <button
                type="button"
                onClick={printTicket}
                className="flex-1 rounded-2xl bg-white py-4 font-black text-slate-900 transition-all hover:bg-slate-100"
              >
                <span className="inline-flex items-center justify-center gap-2"><Printer size={20} /> Imprimir ticket (opcional)</span>
              </button>
              <button
                type="button"
                onClick={() => setCompletedSale(null)}
                className="flex-1 rounded-2xl bg-indigo-600 py-4 font-black text-white shadow-xl shadow-indigo-600/20 transition-all hover:bg-indigo-700"
              >
                Nueva venta · misma caja
              </button>
            </div>
            <p className="text-center text-xs text-slate-400 print:hidden">La caja queda seleccionada. Usá la flecha de arriba para cambiar de caja.</p>
          </div>
        </div>
      )}

      {/* Custom Global Style for Printing */}
      <style>{`
        @media print {
          @page { size: 80mm auto; margin: 3mm; }
          body * { visibility: hidden !important; }
          #ticket-overlay {
            position: absolute !important;
            inset: 0 auto auto 0 !important;
            display: block !important;
            width: 100% !important;
            min-height: 100vh !important;
            padding: 0 !important;
            background: #fff !important;
          }
          #ticket-print, #ticket-print * { visibility: visible !important; }
          #ticket-print {
            position: relative !important;
            left: auto !important;
            top: auto !important;
            width: 74mm !important;
            max-width: 74mm !important;
            margin: 0 auto !important;
            padding: 0 !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            color: #000 !important;
          }
          #ticket-print * { color: #000 !important; }
          .print\\:hidden { display: none !important; }
        }
      `}</style>
    </>
  );
};


const TerminalMachineIcon: React.FC = () => (
  <svg width="84" height="84" viewBox="0 0 160 160" role="img" aria-label="Terminal de venta" style={{ display: "block", width: "100%", height: "100%", overflow: "visible" }}>
    <defs>
      <linearGradient id="terminalCase" x1="33" y1="24" x2="130" y2="101" gradientUnits="userSpaceOnUse"><stop stopColor="#B6F3FF"/><stop offset=".36" stopColor="#58C5F6"/><stop offset="1" stopColor="#315DD0"/></linearGradient>
      <linearGradient id="terminalScreen" x1="48" y1="38" x2="113" y2="83" gradientUnits="userSpaceOnUse"><stop stopColor="#F0FFFF"/><stop offset=".4" stopColor="#9BF1FF"/><stop offset="1" stopColor="#50B8EF"/></linearGradient>
      <linearGradient id="terminalStand" x1="70" y1="95" x2="95" y2="126" gradientUnits="userSpaceOnUse"><stop stopColor="#F4FCFF"/><stop offset=".55" stopColor="#A8D9F1"/><stop offset="1" stopColor="#598DBB"/></linearGradient>
      <linearGradient id="terminalBase" x1="27" y1="119" x2="132" y2="148" gradientUnits="userSpaceOnUse"><stop stopColor="#9BE8FF"/><stop offset=".48" stopColor="#4C9FEA"/><stop offset="1" stopColor="#294FB5"/></linearGradient>
      <linearGradient id="terminalCoin" x1="112" y1="93" x2="136" y2="117" gradientUnits="userSpaceOnUse"><stop stopColor="#FFF4A8"/><stop offset="1" stopColor="#F4A72C"/></linearGradient>
      <filter id="terminalShadow" x="16" y="13" width="132" height="143" colorInterpolationFilters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="4"/><feOffset dy="5"/><feComponentTransfer><feFuncA type="linear" slope=".22"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    </defs>
    <g filter="url(#terminalShadow)" strokeLinejoin="round">
      <path d="M33 32c0-9 7-16 16-16h62c9 0 16 7 16 16v49c0 9-7 16-16 16H49c-9 0-16-7-16-16V32Z" fill="url(#terminalCase)" stroke="#2556B5" strokeWidth="4"/>
      <path d="M43 32c0-4 2-6 6-6h63c4 0 6 2 6 6v42H43V32Z" fill="url(#terminalScreen)" stroke="#E2FCFF" strokeWidth="2"/>
      <path d="M49 34c16-7 40-8 56-3" stroke="#FFF" strokeWidth="4" strokeLinecap="round" opacity=".8"/>
      <path d="M51 65v-9h8v9m7 0V50h8v15m7 0V44h8v21m7 0V39h8v26" fill="#4D8DD1" stroke="#3477BF" strokeWidth="2" strokeLinejoin="round"/>
      <path d="M63 96h34v17H63z" fill="url(#terminalStand)" stroke="#4C81A9" strokeWidth="3"/>
      <path d="M54 114c0-3 2-5 5-5h42c3 0 5 2 5 5v8H54v-8Z" fill="#D9F5FF" stroke="#4C81A9" strokeWidth="3"/>
      <path d="M26 124c0-6 4-10 10-10h88c6 0 10 4 10 10v10c0 6-4 10-10 10H36c-6 0-10-4-10-10v-10Z" fill="url(#terminalBase)" stroke="#204A9D" strokeWidth="4"/>
      <path d="M39 122h83" stroke="#F0FDFF" strokeWidth="4" strokeLinecap="round" opacity=".75"/>
      <path d="M49 134h43" stroke="#174382" strokeWidth="3" strokeLinecap="round" opacity=".45"/>
      <circle cx="110" cy="133" r="3" fill="#C3FBFF"/>
      <circle cx="124" cy="100" r="13" fill="url(#terminalCoin)" stroke="#B97622" strokeWidth="3"/>
      <path d="M124 93v14m-4-10c0-2 2-3 4-3s4 1 4 3-2 3-4 3-4 1-4 3 2 3 4 3 4-1 4-3" stroke="#AD711D" strokeWidth="2" strokeLinecap="round"/>
    </g>
  </svg>
);

export default POS;
