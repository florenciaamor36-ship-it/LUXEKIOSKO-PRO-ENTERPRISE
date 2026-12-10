import type { Product } from '../types';

export type NewProduct = Omit<Product, 'id'>;

export interface ProductCsvParseResult {
  products: NewProduct[];
  errors: string[];
}

const HEADER_ALIASES: Record<keyof NewProduct, string[]> = {
  name: ['nombre', 'producto', 'descripcion', 'description', 'name'],
  price: ['precio', 'precio venta', 'precio de venta', 'price', 'sale price'],
  cost: ['costo', 'costo unitario', 'cost', 'unit cost'],
  stock: ['stock', 'existencia', 'existencias', 'cantidad', 'stock inicial'],
  minStock: ['minimo', 'minimo critico', 'stock minimo', 'min stock', 'minimum stock'],
  category: ['categoria', 'rubro', 'category'],
  barcode: ['codigo', 'codigo de barras', 'codigo barras', 'cod barras', 'barcode', 'sku'],
};

function normalizeHeader(value: string): string {
  return value.trim().toLocaleLowerCase('es-AR')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
}

function parseRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const input = text.replace(/^\uFEFF/, '');

  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    if (quoted) {
      if (char === '"' && input[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"' && field.length === 0) {
      quoted = true;
    } else if (char === delimiter) {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && input[i + 1] === '\n') i += 1;
      row.push(field);
      if (row.some(value => value.trim() !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }
  if (quoted) throw new Error('Hay una comilla sin cerrar en el archivo CSV.');
  row.push(field);
  if (row.some(value => value.trim() !== '')) rows.push(row);
  return rows;
}

function chooseDelimiter(headerLine: string): string {
  const counts = new Map<string, number>([[',', 0], [';', 0], ['\t', 0]]);
  let quoted = false;
  for (let i = 0; i < headerLine.length; i += 1) {
    const char = headerLine[i];
    if (char === '"' && headerLine[i + 1] === '"' && quoted) {
      i += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (!quoted && counts.has(char)) {
      counts.set(char, (counts.get(char) || 0) + 1);
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

function parseNumber(value: string): number | null {
  let normalized = value.trim().replace(/\s/g, '').replace(/\$/g, '').replace(/ARS/gi, '');
  if (!normalized) return null;
  if (normalized.includes(',') && normalized.includes('.')) {
    if (normalized.lastIndexOf(',') > normalized.lastIndexOf('.')) {
      normalized = normalized.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = normalized.replace(/,/g, '');
    }
  } else if (normalized.includes(',')) {
    normalized = /^-?\d{1,3}(,\d{3})+$/.test(normalized)
      ? normalized.replace(/,/g, '')
      : /^-?\d+,\d{3}$/.test(normalized)
        ? normalized.replace(',', '')
        : normalized.replace(',', '.');
  } else if (/^-?\d{1,3}\.\d{3}$/.test(normalized)) {
    normalized = normalized.replace('.', '');
  }
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export function parseProductCsv(text: string): ProductCsvParseResult {
  const cleaned = text.trim();
  if (!cleaned) return { products: [], errors: ['El archivo está vacío.'] };
  let rows: string[][];
  try {
    const firstLine = cleaned.split(/\r?\n/, 1)[0].replace(/^\uFEFF/, '');
    rows = parseRows(cleaned, chooseDelimiter(firstLine));
  } catch (error) {
    return { products: [], errors: [error instanceof Error ? error.message : 'No se pudo leer el CSV.'] };
  }
  if (rows.length < 2) return { products: [], errors: ['El CSV debe incluir encabezados y al menos un producto.'] };

  const headers = rows[0].map(normalizeHeader);
  const columns = {} as Record<keyof NewProduct, number>;
  const missing: string[] = [];
  (Object.keys(HEADER_ALIASES) as Array<keyof NewProduct>).forEach(key => {
    const index = headers.findIndex(header => HEADER_ALIASES[key].includes(header));
    if (index >= 0) columns[key] = index;
    else if (key === 'stock' || key === 'minStock' || key === 'cost' || key === 'category') columns[key] = -1;
    else missing.push(key);
  });
  if (missing.length) {
    return { products: [], errors: [`Faltan columnas obligatorias: ${missing.join(', ')}. Encabezados requeridos: nombre, precio, código o SKU.`] };
  }

  const products: NewProduct[] = [];
  const errors: string[] = [];
  const seenBarcodes = new Set<string>();
  rows.slice(1).forEach((row, index) => {
    const line = index + 2;
    const value = (key: keyof NewProduct) => columns[key] < 0 ? '' : (row[columns[key]] || '').trim();
    const name = value('name');
    const barcode = value('barcode');
    const price = parseNumber(value('price'));
    const cost = columns.cost < 0 || !value('cost') ? 0 : parseNumber(value('cost'));
    const stock = columns.stock < 0 || !value('stock') ? 0 : parseNumber(value('stock'));
    const minStock = columns.minStock < 0 || !value('minStock') ? 0 : parseNumber(value('minStock'));
    const category = value('category') || 'Sin categoría';
    const rowErrors: string[] = [];

    if (!name) rowErrors.push('falta nombre');
    if (!barcode) rowErrors.push('falta código/SKU');
    if (price === null || price < 0) rowErrors.push('precio inválido');
    if (cost === null || cost < 0) rowErrors.push('costo inválido');
    if (stock === null || stock < 0 || !Number.isInteger(stock)) rowErrors.push('stock debe ser entero no negativo');
    if (minStock === null || minStock < 0 || !Number.isInteger(minStock)) rowErrors.push('mínimo debe ser entero no negativo');

    const normalizedBarcode = barcode.toLocaleLowerCase('es-AR');
    if (normalizedBarcode && seenBarcodes.has(normalizedBarcode)) rowErrors.push('código repetido dentro del archivo');
    if (normalizedBarcode) seenBarcodes.add(normalizedBarcode);

    if (rowErrors.length) {
      errors.push(`Fila ${line}: ${rowErrors.join(', ')}.`);
      return;
    }
    products.push({ name, barcode, price: price!, cost: cost!, stock: stock!, minStock: minStock!, category });
  });

  if (!products.length && !errors.length) errors.push('No hay productos para importar.');
  return { products, errors };
}
