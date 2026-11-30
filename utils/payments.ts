import type { Sale, SalePayment, SalePaymentMethod } from '../types';

export const roundMoney = (amount: number) => Math.round((amount + Number.EPSILON) * 100) / 100;

export function getSalePaymentBreakdown(sale: Pick<Sale, 'paymentMethod' | 'total' | 'paymentBreakdown'>): SalePayment[] {
  if (sale.paymentBreakdown?.length) return sale.paymentBreakdown;
  return [{ method: sale.paymentMethod === 'mixed' ? 'card' : sale.paymentMethod, amount: sale.total }];
}

export function getCashPaymentAmount(sale: Pick<Sale, 'paymentMethod' | 'total' | 'paymentBreakdown'>): number {
  return roundMoney(getSalePaymentBreakdown(sale)
    .filter((payment) => payment.method === 'cash')
    .reduce((sum, payment) => sum + payment.amount, 0));
}

export function getPaymentMethodLabel(method: SalePaymentMethod | 'mixed'): string {
  switch (method) {
    case 'cash': return 'Efectivo';
    case 'card': return 'Tarjeta';
    case 'transfer': return 'Transferencia';
    case 'mixed': return 'Pago dividido';
  }
}
