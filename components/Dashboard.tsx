
import React, { useRef } from 'react';
import { Product, Sale, SaleReturn, SaleVoid, RegisterSession } from '../types';
import { netSalesForDay } from '../utils/revenue';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { ArrowUpRight, ArrowDownRight, Download, Upload, Database } from 'lucide-react';
import { formatARS } from '../utils/format';

interface DashboardProps {
  products: Product[];
  sales: Sale[];
  voids: SaleVoid[];
  returns: SaleReturn[];
  registers: RegisterSession[];
  onExportBackup: () => Promise<void>;
  onImportBackup: (file: File) => Promise<void>;
}

const Dashboard: React.FC<DashboardProps> = ({ products, sales, voids, returns, registers, onExportBackup, onImportBackup }) => {
  const backupInput = useRef<HTMLInputElement>(null);
  const today = new Date();
  const totalRevenue = netSalesForDay(today, sales, voids, returns);
  
  const lowStockProducts = products.filter(p => p.stock <= p.minStock);
  
  const dailyData = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const dayStr = d.toLocaleDateString('es-AR', { weekday: 'short' });
    const dayTotal = netSalesForDay(d, sales, voids, returns);
    return { name: dayStr, total: dayTotal };
  });

  return (
    <div className="space-y-8 pb-10">
      <header>
        <div className="relative inline-block"><span className="pixar-sparkle" style={{ top: "-8px", right: "-18px" }} /><h1 className="text-3xl md:text-4xl font-extrabold text-indigo-950 tracking-tight">Panel de Control</h1></div>
        <p className="text-slate-500 font-medium">Resumen de ventas netas, stock y cajas en este dispositivo</p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 stagger-children">
        <StatCard 
          title="Ventas netas del día" 
          value={formatARS(totalRevenue)}
          icon={<img src="./dashboard-icons/sales-wallet-green.png" alt="Ventas" className="h-[72px] w-[72px] object-contain drop-shadow-md" />} 
          bgColor="bg-emerald-50" 
        />
        <StatCard 
          title="Stock Crítico" 
          value={lowStockProducts.length.toString()} 
          trend="Acción requerida"
          isPositive={lowStockProducts.length === 0}
          icon={<img src="./dashboard-icons/stock-alert-pink.png" alt="Alerta de stock crítico" className="h-[72px] w-[72px] object-contain drop-shadow-md" />} 
          bgColor="bg-rose-50" 
          alert={lowStockProducts.length > 0}
        />
        <StatCard 
          title="Cajas configuradas" 
          value={registers.length.toString()} 
          icon={<img src="./dashboard-icons/registers-blue.png" alt="Cajas configuradas" className="h-[72px] w-[72px] object-contain drop-shadow-md" />} 
          bgColor="bg-indigo-50" 
        />
        <StatCard 
          title="Productos cargados" 
          value={products.length.toString()} 
          icon={<img src="./dashboard-icons/products-gold.png" alt="Productos cargados" className="h-[72px] w-[72px] object-contain drop-shadow-md" />} 
          bgColor="bg-amber-50" 
        />
      </div>

      <section className="interactive-card bg-white p-6 md:p-8 rounded-[2rem] shadow-sm border border-slate-200/60">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className="p-3 rounded-2xl bg-indigo-50 text-indigo-600"><Database size={22} /></div>
            <div>
              <h2 className="font-extrabold text-slate-900">Datos locales y copias de seguridad</h2>
              <p className="text-sm text-slate-500 mt-1">Guardados en este navegador con IndexedDB. No se sincronizan con otras computadoras.</p>
              <p className="text-xs text-amber-700 mt-2">Descargá copias periódicas y guardalas en otro dispositivo. Restaurar reemplaza los datos actuales de este navegador.</p>
            </div>
          </div>
          <div className="flex gap-3 shrink-0">
            <button type="button" onClick={onExportBackup} className="interactive-button inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-700"><Download size={17} /> Descargar copia</button>
            <button type="button" onClick={() => backupInput.current?.click()} className="interactive-button inline-flex items-center gap-2 px-4 py-3 rounded-xl border border-slate-200 text-slate-700 text-sm font-bold hover:bg-slate-50"><Upload size={17} /> Restaurar</button>
            <input ref={backupInput} type="file" accept="application/json,.json" className="hidden" onChange={async event => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (!file) return;
              if (!window.confirm('Restaurar esta copia reemplazará los datos guardados en este navegador, incluidas ventas, caja, devoluciones, compras, pagos y proveedores. ¿Continuar?')) return;
              await onImportBackup(file);
            }} />
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Register Balances */}
        <div className="interactive-card bg-white p-8 rounded-[2rem] shadow-sm border border-slate-200/60 overflow-hidden">
          <h3 className="text-xl font-extrabold text-slate-900 mb-2">Efectivo esperado por caja</h3>
          <p className="text-xs text-slate-500 mb-6">Saldo esperado local. El conteo y las diferencias quedan en Caja y arqueos; no se sincroniza entre equipos.</p>
          <div className="space-y-4">
            {registers.map(reg => (
              <div key={reg.id} className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl border border-slate-100">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-indigo-100 rounded-xl flex items-center justify-center text-indigo-600 font-bold">
                    {reg.id}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-800">{reg.name}</p>
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Local</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-black text-slate-900">{formatARS(reg.balance)}</p>
                  <p className="text-[10px] text-slate-500 font-bold">Efectivo registrado localmente</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Performance Chart */}
        <div className="interactive-card lg:col-span-2 bg-white p-8 rounded-[2rem] shadow-sm border border-slate-200/60 overflow-hidden">
          <h3 className="text-xl font-extrabold text-slate-900 mb-2">Ventas netas (7 días)</h3>
          <p className="mb-8 text-xs text-slate-500">Cada día resta anulaciones y devoluciones registradas en esa fecha.</p>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyData}>
                <defs>
                  <linearGradient id="colorTotal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.15}/>
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 12, fontWeight: 600}} dy={15} />
                <YAxis axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 12, fontWeight: 600}} />
                <Tooltip formatter={(value: number) => formatARS(value)} contentStyle={{ borderRadius: '20px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', padding: '10px' }} />
                <Area type="monotone" dataKey="total" stroke="#6366f1" strokeWidth={3} fillOpacity={1} fill="url(#colorTotal)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};

interface StatCardProps {
  title: string;
  value: string;
  trend?: string;
  isPositive?: boolean;
  icon: React.ReactNode;
  bgColor: string;
  alert?: boolean;
}

const StatCard: React.FC<StatCardProps> = ({ title, value, trend, isPositive = true, icon, bgColor, alert }) => (
  <div className={`interactive-card p-6 rounded-[2rem] bg-white border ${alert ? 'border-rose-200' : 'border-slate-200/60'} shadow-sm relative group hover:shadow-xl hover:shadow-slate-200/50 transition-all duration-300`}>
    <div className="flex justify-between items-start mb-6">
      <div className={`p-3.5 rounded-2xl ${bgColor} border-2 border-white shadow-md`} style={{ boxShadow: "0 6px 12px rgba(30,27,75,0.12), inset 0 3px 5px rgba(255,255,255,0.9)" }}>
        {icon}
      </div>
      {trend && (
        <div className={`flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-lg ${isPositive ? 'text-emerald-600 bg-emerald-50' : 'text-rose-600 bg-rose-50'}`}>
          {isPositive ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
          {trend}
        </div>
      )}
    </div>
    <p className="text-slate-500 text-xs font-bold uppercase tracking-wider mb-1">{title}</p>
    <p className="text-3xl font-black text-slate-900 tracking-tight">{value}</p>
  </div>
);

export default Dashboard;
