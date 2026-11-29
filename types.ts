
export interface Product {
  id: string;
  name: string;
  price: number;
  cost: number;
  stock: number;
  minStock: number;
  category: string;
  barcode: string;
}

export interface SaleItem {
  productId: string;
  name: string;
  quantity: number;
  price: number;
  total: number;
}

export interface Sale {
  id: string;
  timestamp: Date;
  items: SaleItem[];
  total: number;
  paymentMethod: 'cash' | 'card' | 'transfer';
  registerId: string;
  amountReceived?: number;
  change?: number;
}

export interface SaleVoid {
  id: string;
  saleId: string;
  timestamp: Date;
  reason: string;
  paymentMethod: Sale['paymentMethod'];
  cashReversed: number;
}

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  quantityDelta: number;
  type: 'sale' | 'sale_void' | 'adjustment';
  referenceId: string;
  timestamp: Date;
  reason?: string;
}

export interface RegisterSession {
  id: string;
  name: string;
  cart: SaleItem[];
  balance: number; // Total de cobros en efectivo registrados; no equivale a arqueo de caja
}

export enum AppView {
  DASHBOARD = 'dashboard',
  INVENTORY = 'inventory',
  POS = 'pos',
  SALES = 'sales'
}

export interface Category {
  id: string;
  name: string;
}
