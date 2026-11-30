import React from 'react';
import { LayoutDashboard, Package, ShoppingCart, History, Truck, Wallet, CreditCard } from 'lucide-react';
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

export const NAVIGATION_ITEMS = [
  {
    id: AppView.DASHBOARD,
    label: 'Panel',
    icon: (
      <span className="pixar-icon-orb orb-amber w-9 h-9">
        <LayoutDashboard size={18} strokeWidth={2.5} />
      </span>
    ),
  },
  {
    id: AppView.POS,
    label: 'Venta (POS)',
    icon: (
      <span className="pixar-icon-orb orb-emerald w-9 h-9">
        <ShoppingCart size={18} strokeWidth={2.5} />
      </span>
    ),
  },
  {
    id: AppView.INVENTORY,
    label: 'Inventario',
    icon: (
      <span className="pixar-icon-orb orb-cyan w-9 h-9">
        <Package size={18} strokeWidth={2.5} />
      </span>
    ),
  },
  {
    id: AppView.SALES,
    label: 'Historial',
    icon: (
      <span className="pixar-icon-orb orb-pink w-9 h-9">
        <History size={18} strokeWidth={2.5} />
      </span>
    ),
  },
  {
    id: AppView.PURCHASES,
    label: 'Compras',
    icon: (
      <span className="pixar-icon-orb orb-violet w-9 h-9">
        <Truck size={18} strokeWidth={2.5} />
      </span>
    ),
  },
  {
    id: AppView.CASH,
    label: 'Caja y arqueos',
    icon: (
      <span className="pixar-icon-orb orb-indigo w-9 h-9">
        <Wallet size={18} strokeWidth={2.5} />
      </span>
    ),
  },
  {
    id: AppView.SUPPLIER_ACCOUNTS,
    label: 'Deudas a proveedores',
    icon: (
      <span className="pixar-icon-orb orb-rose w-9 h-9">
        <CreditCard size={18} strokeWidth={2.5} />
      </span>
    ),
  },
];
