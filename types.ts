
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

export type SalePaymentMethod = 'cash' | 'card' | 'transfer';

export interface SalePayment {
  method: SalePaymentMethod;
  amount: number;
}

export interface Sale {
  id: string;
  timestamp: Date;
  items: SaleItem[];
  total: number;
  paymentMethod: SalePaymentMethod | 'mixed';
  paymentBreakdown?: SalePayment[];
  registerId: string;
  cashSessionId?: string;
  amountReceived?: number;
  change?: number;
}

export interface SaleReturnItem {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  total: number;
  restock: boolean;
}

export interface SaleReturn {
  id: string;
  saleId: string;
  registerId: string;
  cashSessionId?: string;
  timestamp: Date;
  reason: string;
  paymentMethod: Sale['paymentMethod'];
  items: SaleReturnItem[];
  total: number;
  cashRefundAmount?: number;
  externalRefundAmount?: number;
  externalRefundPending: boolean;
}

export interface Supplier {
  id: string;
  name: string;
  phone: string;
  notes: string;
  createdAt: Date;
}

export interface PurchaseItem {
  productId: string;
  productName: string;
  quantity: number;
  unitCost: number;
  total: number;
}

export interface Purchase {
  id: string;
  supplierId: string;
  supplierName: string;
  timestamp: Date;
  items: PurchaseItem[];
  total: number;
  note: string;
}

export interface SupplierPayment {
  id: string;
  purchaseId: string;
  supplierId: string;
  supplierName: string;
  timestamp: Date;
  amount: number;
  method: 'cash' | 'transfer' | 'card' | 'other';
  cashSessionId?: string;
  note: string;
}

export interface SaleVoid {
  id: string;
  saleId: string;
  timestamp: Date;
  reason: string;
  paymentMethod: Sale['paymentMethod'];
  cashReversed: number;
  externalReversalPending?: boolean;
}

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  quantityDelta: number;
  type: 'sale' | 'sale_void' | 'sale_return' | 'adjustment' | 'purchase';
  referenceId: string;
  timestamp: Date;
  reason?: string;
}

export interface CashSession {
  id: string;
  registerId: string;
  registerName: string;
  openedAt: Date;
  openingAmount: number;
  status: 'open' | 'closed';
  closedAt?: Date;
  expectedAmount?: number;
  countedAmount?: number;
  difference?: number;
}

export interface CashOperation {
  id: string;
  registerId: string;
  cashSessionId: string;
  type: 'income' | 'expense' | 'sale' | 'refund' | 'supplier_payment';
  amount: number;
  reason: string;
  timestamp: Date;
}

export interface RegisterSession {
  id: string;
  name: string;
  cart: SaleItem[];
  balance: number; // Efectivo esperado en el cajón; no se considera contado hasta el cierre del turno.
}

export enum AppView {
  DASHBOARD = 'dashboard',
  INVENTORY = 'inventory',
  POS = 'pos',
  SALES = 'sales',
  PURCHASES = 'purchases',
  CASH = 'cash',
  SUPPLIER_ACCOUNTS = 'supplier-accounts'
}

export interface Category {
  id: string;
  name: string;
}
