import React from 'react';

interface PageHeadingProps {
  title: string;
  description: string;
  art: string;
  compact?: boolean;
}

const PageHeading: React.FC<PageHeadingProps> = ({ title, description, art, compact = false }) => (
  <header className={`flex items-center justify-between gap-4 ${compact ? '' : 'mb-1'}`}>
    <div className="min-w-0">
      <h1 className={`${compact ? 'text-xl' : 'text-3xl'} font-extrabold text-slate-900 tracking-tight`}>{title}</h1>
      <p className={`mt-1 text-slate-500 ${compact ? 'text-xs' : 'text-sm'}`}>{description}</p>
    </div>
    <div className={`${compact ? 'h-14 w-14 rounded-2xl' : 'h-20 w-20 rounded-[1.4rem] md:h-24 md:w-24 md:rounded-[1.7rem]'} flex shrink-0 items-center justify-center border-2 border-white bg-gradient-to-br from-white via-indigo-50 to-sky-100 p-1 shadow-lg`} style={{ boxShadow: '0 8px 16px rgba(43,55,115,0.16), inset 0 3px 5px rgba(255,255,255,0.95), inset 0 -3px 5px rgba(65,84,150,0.12)' }}>
      <img src={`/LUXEKIOSKO-PRO-ENTERPRISE/page-icons/${art}.png`} alt="" aria-hidden="true" className="block h-full w-full object-contain" />
    </div>
  </header>
);

export default PageHeading;
