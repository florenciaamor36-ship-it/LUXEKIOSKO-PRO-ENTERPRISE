const arsFormatter = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function formatARS(amount: number | null | undefined): string {
  return arsFormatter.format(Number.isFinite(amount) ? Number(amount) : 0);
}
