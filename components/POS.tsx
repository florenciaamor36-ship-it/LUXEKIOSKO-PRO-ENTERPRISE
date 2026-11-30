
import React, { useState, useMemo } from 'react';
import { Product, SaleItem, Sale, SalePayment, RegisterSession } from '../types';
import { getPaymentMethodLabel, getSalePaymentBreakdown, roundMoney } from '../utils/payments';
import { Search, Plus, Minus, Trash2, CreditCard, Banknote, Landmark, ShoppingBag, Zap, Monitor, ArrowLeft, Printer, CheckCircle2, Camera } from 'lucide-react';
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
              <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mb-6 group-hover:bg-indigo-600 group-hover:text-white transition-colors duration-300">
                <Monitor size={32} />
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

  // 2. Main POS Screen
  return (
    <div className="flex min-h-[calc(100vh-150px)] flex-col gap-4 animate-in fade-in duration-500 lg:h-[calc(100vh-120px)] lg:min-h-0">
      
      {/* Active Register Header */}
      <div className="flex flex-col gap-3 rounded-[2rem] border border-slate-800 bg-slate-900 p-3 shadow-xl sm:flex-row sm:items-center sm:justify-between sm:p-4">
        <div className="flex items-center gap-4">
          <button 
            onClick={() => onSelectRegister(null)}
            className="p-3 bg-slate-800 text-white rounded-2xl hover:bg-slate-700 transition-colors"
          >
            <ArrowLeft size={20} strokeWidth={3} />
          </button>
          <div>
            <h2 className="text-white font-black tracking-tight">{activeRegister?.name}</h2>
            <p className="text-indigo-400 text-[10px] font-black uppercase tracking-widest">En operación</p>
          </div>
        </div>
        <div className="flex min-w-0 gap-2 sm:gap-3">
          <div className="min-w-0 flex-1 rounded-2xl border border-slate-700 bg-slate-800 px-3 py-2 sm:px-5">
            <p className="truncate text-[9px] font-black uppercase text-slate-400">Efectivo acumulado</p>
            <p className="truncate font-black text-white">{formatARS(activeRegister?.balance)}</p>
          </div>
          <div className="min-w-0 flex-1 rounded-2xl bg-indigo-600 px-3 py-2 shadow-lg shadow-indigo-600/20 sm:px-5">
            <p className="truncate text-[9px] font-black uppercase text-indigo-200">Total compra</p>
            <p className="truncate font-black text-white">{formatARS(total)}</p>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-visible lg:flex-row lg:gap-6 lg:overflow-hidden">
        {/* Product search and compact matches; no full quick-sale catalog by default */}
        <div className="order-2 flex min-h-[180px] flex-1 flex-col overflow-hidden rounded-[2rem] border border-slate-200/60 bg-white shadow-sm lg:order-1 lg:rounded-[2.5rem]">
          <div className="border-b border-slate-100 p-4 md:p-6">
            <p className="mb-3 text-xs font-black uppercase tracking-wider text-slate-500">Buscar productos</p>
            <div className="flex w-full gap-2 md:gap-3">
              <div className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 transition-all focus-within:ring-4 focus-within:ring-indigo-500/10">
                <Search size={18} className="shrink-0 text-slate-400" />
                <input
                  type="text"
                  placeholder="Nombre o código de barras…"
                  aria-label="Buscar por nombre o código de barras"
                  className="min-w-0 flex-1 bg-transparent text-sm font-semibold outline-none"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  onKeyDown={handleBarcodeKeyDown}
                  autoFocus
                />
              </div>
              <button type="button" onClick={() => setShowBarcodeScanner(true)} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-4 py-3 font-bold text-white shadow-sm transition hover:bg-indigo-700" aria-label="Escanear con la cámara">
                <Camera size={19} /><span className="hidden sm:inline">Escanear</span>
              </button>
            </div>
            <p className="mt-2 text-[11px] text-slate-500">Escaneá el artículo o escribí para ver coincidencias. El catálogo completo ya no ocupa la pantalla.</p>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-3 md:p-5 custom-scrollbar">
            {normalizedSearch ? (
              filteredProducts.length > 0 ? (
                <div className="divide-y divide-slate-100">
                  {filteredProducts.map(product => (
                    <button key={product.id} type="button" onClick={() => { addToCart(product); setSearchTerm(''); }} disabled={product.stock <= 0}
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-50">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><Plus size={18} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-extrabold text-slate-800">{product.name}</span>
                        <span className="block truncate text-xs text-slate-500">Código: {product.barcode} · Stock: {product.stock}</span>
                      </span>
                      <span className="shrink-0 text-sm font-black text-slate-900">{formatARS(product.price)}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="grid min-h-24 place-items-center text-center text-sm text-slate-500">No hay productos que coincidan con “{searchTerm}”.</div>
              )
            ) : (
              <div className="grid min-h-24 place-items-center text-center text-sm text-slate-400">Escaneá un producto o buscá por nombre/código para agregarlo a la compra.</div>
            )}
          </div>
        </div>

        {/* Checkout Side Panel */}
        <div className="order-1 flex min-h-[720px] w-full flex-col gap-4 lg:order-2 lg:h-full lg:min-h-0 lg:w-[420px] lg:gap-6">
          <div className="flex min-h-[720px] flex-1 flex-col overflow-hidden rounded-[2rem] border border-slate-200/60 bg-white shadow-sm lg:min-h-0 lg:rounded-[2.5rem]">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 p-4 md:p-6">
              <div>
                <h3 className="text-lg font-black text-slate-900 md:text-xl">Resumen de compra</h3>
                <p className="mt-1 text-xs text-slate-500">Revisá los productos antes de cobrar</p>
              </div>
              <span className="rounded-full bg-indigo-100 px-3 py-1.5 text-xs font-black uppercase tracking-wide text-indigo-800">{cart.reduce((sum, item) => sum + item.quantity, 0)} artículos</span>
            </div>

            <div className="min-h-[320px] flex-1 overflow-y-auto p-3 md:min-h-[360px] md:p-5 lg:min-h-0 custom-scrollbar">
              {cart.length ? (
                <div className="space-y-3">
                  {cart.map(item => (
                    <div key={item.productId} className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:gap-4 md:p-5">
                      <div className="min-w-0 flex-1">
                        <p className="mb-2 break-words text-base font-extrabold leading-snug text-slate-900 md:text-lg">{item.name}</p>
                        <p className="mb-3 text-xs font-medium text-slate-500">{formatARS(item.price)} por unidad</p>
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-1">
                            <button aria-label={`Quitar una unidad de ${item.name}`} onClick={() => updateQuantity(item.productId, -1)} className="grid h-9 w-9 place-items-center rounded-lg text-indigo-700 hover:bg-white"><Minus size={18} strokeWidth={3} /></button>
                            <span className="w-9 text-center text-base font-black text-slate-900">{item.quantity}</span>
                            <button aria-label={`Agregar una unidad de ${item.name}`} onClick={() => updateQuantity(item.productId, 1)} className="grid h-9 w-9 place-items-center rounded-lg text-indigo-700 hover:bg-white"><Plus size={18} strokeWidth={3} /></button>
                          </div>
                          <span className="text-lg font-black text-slate-900 md:text-xl">{formatARS(item.total)}</span>
                        </div>
                      </div>
                      <button aria-label={`Quitar ${item.name} de la compra`} onClick={() => removeFromCart(item.productId)} className="self-start rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 size={19} /></button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid min-h-[280px] place-items-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 px-6 text-center text-slate-500 md:min-h-[320px]">
                  <div><ShoppingBag size={36} className="mx-auto mb-3 text-slate-300" /><p className="font-bold text-slate-700">Todavía no hay productos</p><p className="mt-1 text-sm">Buscá o escaneá un artículo para que aparezca acá.</p></div>
                </div>
              )}
            </div>

            <div className="p-8 border-t border-slate-100 bg-white space-y-6">
              <div className="grid grid-cols-4 gap-2">
                {[
                  { id: 'cash', label: 'Efectivo', icon: <Banknote size={18} /> },
                  { id: 'card', label: 'Tarjeta', icon: <CreditCard size={18} /> },
                  { id: 'transfer', label: 'Transf.', icon: <Landmark size={18} /> },
                  { id: 'mixed', label: 'Dividido', icon: <ShoppingBag size={18} /> },
                ].map(method => (
                  <button
                    key={method.id}
                    onClick={() => setPaymentMethod(method.id as Sale['paymentMethod'])}
                    className={`flex flex-col items-center gap-2 p-2 rounded-2xl text-[9px] font-black uppercase tracking-widest border transition-all ${
                      paymentMethod === method.id
                        ? 'bg-indigo-600 border-indigo-600 text-white shadow-xl shadow-indigo-200'
                        : 'bg-white border-slate-200 text-slate-400 hover:border-slate-300'
                    }`}
                  >
                    {method.icon}
                    {method.label}
                  </button>
                ))}
              </div>

              {paymentMethod === 'mixed' && (
                <div className="rounded-2xl bg-indigo-50 border border-indigo-100 p-4 space-y-3">
                  <p className="text-xs font-black uppercase tracking-wide text-indigo-900">Repartí el total entre medios</p>
                  <label className="block text-xs font-bold text-slate-700">Efectivo aplicado
                    <input aria-label="Importe pagado en efectivo" type="number" min="0" step="0.01" inputMode="decimal" value={splitCash} onChange={event => setSplitCash(event.target.value)} className="mt-1 w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-sm font-bold" />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">Transferencia aplicada
                    <input aria-label="Importe pagado por transferencia" type="number" min="0" step="0.01" inputMode="decimal" value={splitTransfer} onChange={event => setSplitTransfer(event.target.value)} className="mt-1 w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-sm font-bold" />
                  </label>
                  <div className="flex justify-between rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-700"><span>Tarjeta (resto)</span><span>{formatARS(Math.max(0, splitCardAmount))}</span></div>
                  {!splitIsBalanced && <p role="alert" className="text-xs font-bold text-rose-700">Los importes en efectivo y transferencia no pueden superar el total.</p>}
                  <p className="text-[10px] leading-relaxed text-slate-600">El POS registra los importes; no verifica pagos con tarjeta ni transferencias.</p>
                </div>
              )}

              {cashPaymentAmount > 0 && (
                <div className="rounded-2xl bg-emerald-50 border border-emerald-100 p-4 space-y-2">
                  <label htmlFor="cash-received" className="block text-xs font-black uppercase tracking-wide text-emerald-900">Efectivo recibido · aplicado {formatARS(cashPaymentAmount)}</label>
                  <input
                    id="cash-received"
                    type="number"
                    min={cashPaymentAmount}
                    step="0.01"
                    inputMode="decimal"
                    value={cashReceived}
                    onChange={event => setCashReceived(event.target.value)}
                    placeholder={`Mínimo ${cashPaymentAmount.toFixed(2)}`}
                    className="w-full rounded-xl border border-emerald-200 bg-white px-4 py-3 text-lg font-bold text-slate-900 outline-none focus:ring-2 focus:ring-emerald-400"
                  />
                  <div className="flex justify-between text-sm font-bold text-emerald-900">
                    <span>Vuelto</span>
                    <span>{formatARS(Math.max(0, cashReceivedAmount - cashPaymentAmount))}</span>
                  </div>
                </div>
              )}

              <div className="flex justify-between items-end px-1 border-t border-slate-50 pt-4">
                <span className="text-slate-900 font-extrabold text-sm uppercase tracking-wider mb-1">TOTAL</span>
                <span className="text-4xl font-black text-indigo-600 tracking-tighter">{formatARS(total)}</span>
              </div>

              <button
                onClick={handleFinishSale}
                disabled={cart.length === 0 || processingSale || !cashIsEnough || !splitIsBalanced}
                className="w-full bg-slate-900 hover:bg-slate-800 disabled:bg-slate-100 disabled:text-slate-300 text-white py-5 rounded-[1.5rem] font-black text-lg shadow-2xl transition-all flex items-center justify-center gap-3 active:scale-95 group"
              >
                {processingSale ? 'REGISTRANDO VENTA…' : 'PAGAR Y GENERAR TICKET'}
                <Zap size={20} className="fill-indigo-500 text-indigo-500 group-hover:scale-125 transition-transform" />
              </button>
            </div>
          </div>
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
              <p className="text-slate-400">El ticket ha sido generado correctamente</p>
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
                <span className="inline-flex items-center justify-center gap-2"><Printer size={20} /> Imprimir ticket</span>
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
    </div>
  );
};

export default POS;
