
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
    <div className="space-y-8 pb-10 lg:space-y-3 lg:pb-2">
      <header>
        <div className="relative inline-block"><span className="pixar-sparkle" style={{ top: "-8px", right: "-18px" }} /><h1 className="text-3xl md:text-4xl lg:text-2xl font-extrabold text-indigo-950 tracking-tight">Panel de Control</h1></div>
        <p className="text-slate-500 font-medium lg:text-xs">Resumen de ventas netas, stock y cajas en este dispositivo</p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-3 stagger-children">
        <StatCard 
          title="Ventas netas del día" 
          value={formatARS(totalRevenue)}
          icon="sales" 
          bgColor="bg-emerald-50" 
        />
        <StatCard 
          title="Stock Crítico" 
          value={lowStockProducts.length.toString()} 
          trend="Acción requerida"
          isPositive={lowStockProducts.length === 0}
          icon="alert" 
          bgColor="bg-rose-50" 
          alert={lowStockProducts.length > 0}
        />
        <StatCard 
          title="Cajas configuradas" 
          value={registers.length.toString()} 
          icon="registers" 
          bgColor="bg-indigo-50" 
        />
        <StatCard 
          title="Productos cargados" 
          value={products.length.toString()} 
          icon="products" 
          bgColor="bg-amber-50" 
        />
      </div>

      <section className="interactive-card bg-white p-6 md:p-8 lg:p-4 rounded-[2rem] shadow-sm border border-slate-200/60">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5 lg:gap-3">
          <div className="flex items-start gap-4">
            <div className="p-3 lg:p-2 rounded-2xl bg-indigo-50 text-indigo-600"><Database size={22} /></div>
            <div>
              <h2 className="font-extrabold text-slate-900">Datos locales y copias de seguridad</h2>
              <p className="text-sm lg:text-xs text-slate-500 mt-1">Guardados en este navegador con IndexedDB. No se sincronizan con otras computadoras.</p>
              <p className="text-xs lg:text-[11px] text-amber-700 mt-2 lg:mt-1">Descargá copias periódicas y guardalas en otro dispositivo. Restaurar reemplaza los datos actuales de este navegador.</p>
            </div>
          </div>
          <div className="flex gap-3 lg:gap-2 shrink-0">
            <button type="button" onClick={onExportBackup} className="interactive-button inline-flex items-center gap-2 px-4 py-3 lg:px-3 lg:py-2 rounded-xl bg-slate-900 text-white text-sm lg:text-xs font-bold hover:bg-slate-700"><Download size={17} /> Descargar copia</button>
            <button type="button" onClick={() => backupInput.current?.click()} className="interactive-button inline-flex items-center gap-2 px-4 py-3 lg:px-3 lg:py-2 rounded-xl border border-slate-200 text-slate-700 text-sm lg:text-xs font-bold hover:bg-slate-50"><Upload size={17} /> Restaurar</button>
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

      <div className="grid grid-cols-1 gap-8 lg:gap-3">
        {/* Compact register balances: cards form a short strip on desktop. */}
        <section className="interactive-card bg-white p-6 lg:p-4 rounded-[2rem] shadow-sm border border-slate-200/60 overflow-hidden">
          <div className="mb-4 lg:mb-2 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <h3 className="text-xl lg:text-base font-extrabold text-slate-900">Efectivo esperado por caja</h3>
            <p className="text-xs text-slate-500">Saldo local; no se sincroniza entre equipos.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3 lg:gap-2">
            {registers.map(reg => (
              <div key={reg.id} className="flex items-center justify-between gap-2 p-3 lg:p-2.5 bg-slate-50 rounded-2xl border border-slate-100">
                <div className="flex min-w-0 items-center gap-2">
                  <div className="w-9 h-9 lg:w-8 lg:h-8 shrink-0 bg-indigo-100 rounded-xl flex items-center justify-center text-indigo-600 text-xs font-bold">{reg.id}</div>
                  <p className="truncate text-xs lg:text-[11px] font-bold text-slate-800">{reg.name}</p>
                </div>
                <p className="shrink-0 text-sm lg:text-xs font-black text-slate-900">{formatARS(reg.balance)}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Performance Chart */}
        <section className="interactive-card bg-white p-6 lg:p-4 rounded-[2rem] shadow-sm border border-slate-200/60 overflow-hidden">
          <div className="mb-4 lg:mb-1 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <h3 className="text-xl lg:text-base font-extrabold text-slate-900">Ventas netas (7 días)</h3>
            <p className="text-xs text-slate-500">Cada día resta anulaciones y devoluciones registradas en esa fecha.</p>
          </div>
          <div className="h-[300px] lg:h-[190px] xl:h-[210px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyData} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorTotal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.15}/>
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 11, fontWeight: 600}} dy={8} />
                <YAxis width={48} axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 10, fontWeight: 600}} />
                <Tooltip formatter={(value: number) => formatARS(value)} contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 8px 12px -2px rgb(0 0 0 / 0.1)', padding: '8px' }} />
                <Area type="monotone" dataKey="total" stroke="#6366f1" strokeWidth={3} fillOpacity={1} fill="url(#colorTotal)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  );
};

interface StatCardProps {
  title: string;
  value: string;
  trend?: string;
  isPositive?: boolean;
  icon: "sales" | "alert" | "registers" | "products";
  bgColor: string;
  alert?: boolean;
}

const StatCard: React.FC<StatCardProps> = ({ title, value, trend, isPositive = true, icon, bgColor, alert }) => (
  <div className={`interactive-card p-6 lg:p-4 rounded-[2rem] bg-white border ${alert ? 'border-rose-200' : 'border-slate-200/60'} shadow-sm relative group hover:shadow-xl hover:shadow-slate-200/50 transition-all duration-300`}>
    <div className="flex justify-between items-start mb-6 lg:mb-3">
      <div className={`flex h-[88px] w-[88px] lg:h-[64px] lg:w-[64px] shrink-0 items-center justify-center rounded-[1.5rem] border-2 border-white p-2 shadow-lg ${bgColor}`} style={{ boxShadow: "0 8px 16px rgba(30,27,75,0.18), inset 0 3px 5px rgba(255,255,255,0.85)" }}>
        <DashboardIcon type={icon} />
      </div>
      {trend && (
        <div className={`flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-lg ${isPositive ? 'text-emerald-600 bg-emerald-50' : 'text-rose-600 bg-rose-50'}`}>
          {isPositive ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
          {trend}
        </div>
      )}
    </div>
    <p className="text-slate-500 text-xs lg:text-[11px] font-bold uppercase tracking-wider mb-1">{title}</p>
    <p className="text-3xl lg:text-2xl font-black text-slate-900 tracking-tight">{value}</p>
  </div>
);


const DashboardIcon: React.FC<{ type: "sales" | "alert" | "registers" | "products" }> = ({ type }) => {
  const common = { width: 72, height: 72, viewBox: "0 0 160 160", role: "img" as const, style: { display: "block", width: "100%", height: "100%", overflow: "visible" as const } };
  if (type === "sales") return <svg {...common} aria-label="Ventas">
    <defs><linearGradient id="salesGreen" x1="36" y1="55" x2="130" y2="140" gradientUnits="userSpaceOnUse"><stop stopColor="#72F0B4"/><stop offset=".5" stopColor="#20BD82"/><stop offset="1" stopColor="#087657"/></linearGradient><linearGradient id="salesGold" x1="103" y1="86" x2="130" y2="116" gradientUnits="userSpaceOnUse"><stop stopColor="#FFF2A8"/><stop offset="1" stopColor="#E6951C"/></linearGradient></defs>
    <g strokeLinejoin="round"><path d="M47 48c0-6 4-10 10-10h65c5 0 9 4 9 10v40H47V48Z" fill="#137B5D" stroke="#075C47" strokeWidth="4"/><path d="M57 48h16v31H57zM79 40h16v39H79zM101 45h16v34h-16z" fill="#B5EC78" stroke="#398849" strokeWidth="3"/><path d="M35 78c0-8 6-14 14-14h70c9 0 16 7 16 16v43c0 9-7 16-16 16H51c-9 0-16-7-16-16V78Z" fill="url(#salesGreen)" stroke="#087656" strokeWidth="4"/><path d="M38 81c4-8 10-12 19-12h61c6 0 11 2 14 7" stroke="#E5FFF0" strokeWidth="4" strokeLinecap="round" opacity=".8"/><path d="M119 88h15v30h-15c-8 0-14-6-14-15s6-15 14-15Z" fill="#087656" stroke="#075B47" strokeWidth="3"/><circle cx="120" cy="103" r="7" fill="url(#salesGold)" stroke="#B66C16" strokeWidth="2"/><path d="M49 128c15 6 55 6 70 0" stroke="#C9FFE3" strokeWidth="3" strokeLinecap="round" opacity=".75"/></g>
  </svg>;
  if (type === "alert") return <svg {...common} aria-label="Alerta de stock crítico">
    <defs><linearGradient id="alertPink" x1="44" y1="33" x2="119" y2="132" gradientUnits="userSpaceOnUse"><stop stopColor="#FFB8C5"/><stop offset=".5" stopColor="#F45C83"/><stop offset="1" stopColor="#C92555"/></linearGradient><linearGradient id="alertMark" x1="78" y1="55" x2="88" y2="109" gradientUnits="userSpaceOnUse"><stop stopColor="#FFF"/><stop offset="1" stopColor="#FFE6A0"/></linearGradient></defs>
    <path d="M69 31c5-9 17-9 22 0l48 81c6 10-1 23-13 23H34c-12 0-19-13-13-23l48-81Z" fill="url(#alertPink)" stroke="#B9214C" strokeWidth="5" strokeLinejoin="round"/><path d="M76 39c3-5 9-5 12 0l39 66c4 7 0 15-9 15H43c-9 0-13-8-9-15l42-66Z" fill="#FFCDD7" opacity=".55"/><path d="M74 56c0-5 3-8 7-8s7 3 7 8v35c0 5-3 8-7 8s-7-3-7-8V56Z" fill="url(#alertMark)" stroke="#C64065" strokeWidth="2"/><circle cx="81" cy="112" r="8" fill="url(#alertMark)" stroke="#C64065" strokeWidth="2"/><path d="M45 107 72 59" stroke="#FFF" strokeWidth="4" strokeLinecap="round" opacity=".65"/>
  </svg>;
  if (type === "registers") return <svg {...common} aria-label="Cajas">
    <defs><linearGradient id="registerBlue" x1="34" y1="23" x2="126" y2="98" gradientUnits="userSpaceOnUse"><stop stopColor="#9DEEFF"/><stop offset=".45" stopColor="#47B7F2"/><stop offset="1" stopColor="#245FC4"/></linearGradient><linearGradient id="registerScreen" x1="49" y1="38" x2="111" y2="80" gradientUnits="userSpaceOnUse"><stop stopColor="#D5FAFF"/><stop offset="1" stopColor="#55C9F1"/></linearGradient><linearGradient id="registerBase" x1="31" y1="114" x2="128" y2="145" gradientUnits="userSpaceOnUse"><stop stopColor="#79D6FF"/><stop offset="1" stopColor="#245EB8"/></linearGradient></defs>
    <g strokeLinejoin="round"><path d="M34 31c0-8 6-14 14-14h69c8 0 14 6 14 14v51c0 8-6 14-14 14H48c-8 0-14-6-14-14V31Z" fill="url(#registerBlue)" stroke="#1D55A4" strokeWidth="5"/><path d="M44 31c0-3 2-5 5-5h66c3 0 5 2 5 5v43H44V31Z" fill="url(#registerScreen)" stroke="#D6FAFF" strokeWidth="2"/><path d="M50 34c16-7 39-7 56-3" stroke="#FFF" strokeWidth="4" strokeLinecap="round" opacity=".75"/><path d="M54 66V56h9v10m7 0V50h9v16m7 0V44h9v22m7 0V39h9v27" stroke="#347EC7" strokeWidth="5" strokeLinecap="round"/><path d="M67 96h29v17H67z" fill="#A8DDF6" stroke="#467EA8" strokeWidth="3"/><path d="M59 114c0-3 2-5 5-5h36c4 0 6 2 6 5v8H59v-8Z" fill="#D4F3FF" stroke="#467EA8" strokeWidth="3"/><path d="M29 122c0-6 4-10 10-10h79c6 0 10 4 10 10v9c0 6-4 10-10 10H39c-6 0-10-4-10-10v-9Z" fill="url(#registerBase)" stroke="#1D4F9A" strokeWidth="4"/><path d="M42 120h72" stroke="#E9FBFF" strokeWidth="4" strokeLinecap="round" opacity=".75"/></g><path d="M130 43v12m-6-6h12" stroke="#FFE274" strokeWidth="3" strokeLinecap="round"/>
  </svg>;
  return <svg {...common} aria-label="Productos">
    <defs><linearGradient id="boxFront" x1="38" y1="68" x2="106" y2="136" gradientUnits="userSpaceOnUse"><stop stopColor="#FFF0A7"/><stop offset=".5" stopColor="#FFC548"/><stop offset="1" stopColor="#DD851C"/></linearGradient><linearGradient id="boxSide" x1="103" y1="65" x2="139" y2="128" gradientUnits="userSpaceOnUse"><stop stopColor="#F9B445"/><stop offset="1" stopColor="#BB6717"/></linearGradient><linearGradient id="boxTop" x1="41" y1="45" x2="124" y2="91" gradientUnits="userSpaceOnUse"><stop stopColor="#FFF8CE"/><stop offset="1" stopColor="#F8BB42"/></linearGradient></defs>
    <g strokeLinejoin="round"><path d="m34 64 48-28 49 28v61c0 6-4 10-10 10H44c-6 0-10-4-10-10V64Z" fill="url(#boxFront)" stroke="#B96D18" strokeWidth="4"/><path d="m82 36 49 28v61c0 6-4 10-10 10H82V36Z" fill="url(#boxSide)" stroke="#A85B12" strokeWidth="4"/><path d="m34 64 48-28 49 28-49 28-48-28Z" fill="url(#boxTop)" stroke="#C78320" strokeWidth="4"/><path d="M75 44v82c0 5 3 8 7 9V36l-7 8Z" fill="#FFE477" stroke="#C78320" strokeWidth="2"/><path d="M43 70v49c0 4 2 6 6 6h18" stroke="#FFF8D8" strokeWidth="4" strokeLinecap="round" opacity=".8"/><path d="m95 53 8-5 8 5v9l-8 5-8-5v-9Z" fill="#FFF4BC" stroke="#C78320" strokeWidth="2"/><path d="M99 57h8m-4-4v8" stroke="#E39A27" strokeWidth="2" strokeLinecap="round"/></g><path d="M129 20l3 7 7 3-7 3-3 7-3-7-7-3 7-3 3-7Z" fill="#FFDA68" stroke="#E8A42C" strokeWidth="2" strokeLinejoin="round"/>
  </svg>;
};

export default Dashboard;
