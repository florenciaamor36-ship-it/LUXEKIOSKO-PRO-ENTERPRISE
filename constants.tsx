import React from 'react';
import { Product, Category, AppView } from './types';

export const INITIAL_CATEGORIES: Category[] = [
  { id: '1', name: 'Golosinas' },
  { id: '2', name: 'Bebidas' },
  { id: '3', name: 'Cigarrillos' },
  { id: '4', name: 'Snacks' },
  { id: '5', name: 'Otros' },
];

export const INITIAL_PRODUCTS: Product[] = [
  { id: '1', name: 'Alfajor Jorgito Chocolate', price: 800, cost: 450, stock: 24, minStock: 10, category: 'Golosinas', barcode: '77901' },
  { id: '2', name: 'Coca Cola 500ml', price: 1200, cost: 700, stock: 15, minStock: 5, category: 'Bebidas', barcode: '77902' },
  { id: '3', name: 'Malboro Box 20', price: 2500, cost: 1800, stock: 8, minStock: 10, category: 'Cigarrillos', barcode: '77903' },
  { id: '4', name: 'Papas Lays Clásicas', price: 1500, cost: 900, stock: 12, minStock: 5, category: 'Snacks', barcode: '77904' },
];

const navArtwork = (file: string, alt: string) => (
  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/90 bg-gradient-to-br from-white/95 to-indigo-100 p-0.5 shadow-md" style={{ boxShadow: '0 4px 9px rgba(16,24,60,0.25), inset 0 2px 3px rgba(255,255,255,0.9)' }}>
    <img src={`/LUXEKIOSKO-PRO-ENTERPRISE/page-icons/${file}.png`} alt={alt} className="block h-full w-full object-contain" />
  </span>
);

export const NAVIGATION_ITEMS = [
  { id: AppView.DASHBOARD, label: 'Panel', icon: navArtwork('dashboard-3d', 'Panel') },
  { id: AppView.POS, label: 'Venta (POS)', icon: navArtwork('terminal-machine', 'Terminal de venta') },
  { id: AppView.INVENTORY, label: 'Inventario', icon: navArtwork('inventory-3d', 'Inventario') },
  { id: AppView.SALES, label: 'Historial', icon: navArtwork('sales-3d', 'Historial de ventas') },
  { id: AppView.PURCHASES, label: 'Compras', icon: navArtwork('purchases-3d', 'Compras y proveedores') },
  { id: AppView.CASH, label: 'Caja y arqueos', icon: navArtwork('cash-3d', 'Caja y arqueos') },
  { id: AppView.SUPPLIER_ACCOUNTS, label: 'Deudas a proveedores', icon: navArtwork('supplier-3d', 'Cuentas de proveedores') },
];
