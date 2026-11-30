import React from 'react';
import { AppView } from '../types';
import { ChevronRight } from 'lucide-react';

interface SidebarProps {
  currentView: AppView;
  onViewChange: (view: AppView) => void;
  items: { id: AppView; label: string; icon: React.ReactNode }[];
}

const Sidebar: React.FC<SidebarProps> = ({ currentView, onViewChange, items }) => {
  return (
    <aside className="w-20 md:w-72 sidebar-gradient text-slate-200 flex flex-col h-screen sticky top-0 transition-all duration-500 z-50 relative overflow-hidden">
      {/* Destellos Pixar en la barra lateral */}
      <span className="pixar-sparkle" style={{ top: '18px', left: '16px' }} />
      <span className="pixar-sparkle" style={{ top: '54px', right: '22px', animationDelay: '0.9s' }} />

      <div className="p-6 flex items-center gap-4 border-b border-white/10 relative">
        <div
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-white p-1 transform hover:-rotate-3 hover:scale-110 transition-transform"
          style={{
            background: 'linear-gradient(145deg, #fff2b8 0%, #f4b532 100%)',
            boxShadow: '0 8px 18px rgba(245, 158, 11, 0.4), inset 0 3px 5px rgba(255,255,255,0.9)'
          }}
        >
          <img src="/LUXEKIOSKO-PRO-ENTERPRISE/page-icons/luxekiosko-logo.png" alt="Logo LuxeKiosko" className="block h-full w-full rounded-xl object-contain" />
        </div>
        <div className="hidden md:block">
          <h1 className="pixar-logo-text font-extrabold text-2xl tracking-wide leading-none">LuxeKiosko</h1>
          <span
            className="inline-block mt-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold text-amber-200 uppercase tracking-widest border border-amber-300/40"
            style={{ background: 'rgba(255, 255, 255, 0.1)' }}
          >
            Enterprise 3D
          </span>
        </div>
      </div>
      
      <nav className="flex-1 p-4 space-y-2.5 mt-4 overflow-y-auto">
        <p className="hidden md:block text-[11px] font-extrabold text-amber-200/60 uppercase tracking-widest ml-3 mb-3">Menú Principal</p>
        {items.map((item) => {
          const active = currentView === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onViewChange(item.id)}
              style={
                active
                  ? {
                      background: 'linear-gradient(180deg, #ffd166 0%, #f59e0b 100%)',
                      boxShadow: '0 10px 20px rgba(245, 158, 11, 0.35), inset 0 4px 7px rgba(255, 255, 255, 0.85), inset 0 -4px 8px rgba(180, 83, 9, 0.45)',
                    }
                  : undefined
              }
              className={`interactive-button w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl transition-all duration-300 group ${
                active
                  ? 'text-slate-950 border-2 border-white translate-x-1 font-extrabold'
                  : 'bg-white/5 border border-white/10 hover:bg-white/15 hover:text-white'
              }`}
            >
              <span className={`transition-transform duration-300 ${active ? 'scale-110 text-slate-900' : 'group-hover:scale-110 text-amber-200'}`}>
                {item.icon}
              </span>
              <span className="hidden md:block font-bold text-sm flex-1 text-left">{item.label}</span>
              {active && <ChevronRight size={15} className="hidden md:block text-slate-900/70" />}
            </button>
          );
        })}
      </nav>

      <div className="p-5">
        <div
          className="hidden md:flex items-center gap-3 p-3.5 rounded-2xl border border-white/20"
          style={{
            background: 'linear-gradient(180deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0.05) 100%)',
            boxShadow: 'inset 0 2px 4px rgba(255,255,255,0.25)'
          }}
        >
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center font-extrabold text-slate-900 border border-white"
            style={{ background: 'linear-gradient(180deg, #67e8f9 0%, #0284c7 100%)', color: '#fff' }}
          >
            AD
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-extrabold text-white truncate">Admin Luxe</p>
            <p className="text-[10px] text-amber-200/80 font-bold">Kiosco Pro • Local</p>
          </div>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
