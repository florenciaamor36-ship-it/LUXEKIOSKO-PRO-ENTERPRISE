import type { StockMovement } from '../types';

export function stockMovementLabel(type: StockMovement['type']): string {
  const labels: Record<StockMovement['type'], string> = {
    sale: 'Venta',
    sale_void: 'Anulación de venta',
    sale_return: 'Devolución',
    adjustment: 'Ajuste manual',
    purchase: 'Compra recibida',
  };
  return labels[type];
}

function csvText(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function stockMovementsToCsv(movements: StockMovement[]): string {
  const header = ['Fecha y hora', 'Producto', 'ID producto', 'Tipo', 'Variación unidades', 'Referencia', 'Motivo'];
  const rows = movements.map(movement => [
    csvText(new Date(movement.timestamp).toLocaleString('es-AR')),
    csvText(movement.productName),
    csvText(movement.productId),
    csvText(stockMovementLabel(movement.type)),
    String(movement.quantityDelta),
    csvText(movement.referenceId),
    csvText(movement.reason || ''),
  ]);
  return `\uFEFF${[header.map(csvText).join(','), ...rows.map(row => row.join(','))].join('\r\n')}`;
}
