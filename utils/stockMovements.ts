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

function localDateBoundary(value: string, endOfDay = false): number | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return NaN;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day, endOfDay ? 23 : 0, endOfDay ? 59 : 0, endOfDay ? 59 : 0, endOfDay ? 999 : 0);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return NaN;
  return date.getTime();
}

export function filterStockMovements(
  movements: StockMovement[],
  options: { kind?: 'all' | StockMovement['type']; query?: string; from?: string; to?: string },
): StockMovement[] {
  const term = (options.query || '').trim().toLocaleLowerCase('es-AR');
  const from = localDateBoundary(options.from || '');
  const to = localDateBoundary(options.to || '', true);
  if (Number.isNaN(from) || Number.isNaN(to) || (from !== null && to !== null && from > to)) return [];
  return movements.filter(item => {
    const timestamp = new Date(item.timestamp).getTime();
    if (!Number.isFinite(timestamp)) return false;
    if (options.kind && options.kind !== 'all' && item.type !== options.kind) return false;
    if (from !== null && timestamp < from) return false;
    if (to !== null && timestamp > to) return false;
    const haystack = `${item.productName} ${item.productId} ${item.referenceId} ${item.reason || ''}`.toLocaleLowerCase('es-AR');
    return !term || haystack.includes(term);
  });
}

export function stockMovementTotals(movements: StockMovement[]) {
  return movements.reduce((totals, item) => {
    if (item.quantityDelta > 0) totals.incoming += item.quantityDelta;
    if (item.quantityDelta < 0) totals.outgoing += Math.abs(item.quantityDelta);
    return totals;
  }, { incoming: 0, outgoing: 0 });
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
