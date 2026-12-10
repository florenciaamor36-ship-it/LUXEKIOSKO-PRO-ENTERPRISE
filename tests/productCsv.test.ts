import { describe, expect, it } from 'vitest';
import { parseProductCsv } from '../utils/productCsv';

describe('importación de productos CSV', () => {
  it('lee CSV separado por punto y coma, encabezados españoles y decimales con coma', () => {
    const result = parseProductCsv('\uFEFFnombre;precio;costo;stock;minimo;categoria;codigo\n"Alfajor, chocolate";1.250,50;700,25;24;5;Golosinas;7790000000012');
    expect(result.errors).toEqual([]);
    expect(result.products).toEqual([{
      name: 'Alfajor, chocolate', price: 1250.5, cost: 700.25, stock: 24,
      minStock: 5, category: 'Golosinas', barcode: '7790000000012',
    }]);
  });

  it('lee tabulaciones y aplica valores seguros a columnas opcionales ausentes', () => {
    const result = parseProductCsv('name\tprice\tsku\nGalletitas\t850\tABC-1');
    expect(result.errors).toEqual([]);
    expect(result.products[0]).toMatchObject({ name: 'Galletitas', price: 850, cost: 0, stock: 0, minStock: 0, category: 'Sin categoría', barcode: 'ABC-1' });
  });

  it('rechaza filas incompletas, cantidades negativas y códigos repetidos', () => {
    const result = parseProductCsv('nombre,precio,codigo,stock\nA,10,001,2\nB,-5,002,-1\nC,3,001,1');
    expect(result.products).toHaveLength(1);
    expect(result.errors).toHaveLength(2);
    expect(result.errors.join(' ')).toContain('precio inválido');
    expect(result.errors.join(' ')).toContain('código repetido');
  });

  it('rechaza encabezados faltantes y comillas sin cerrar', () => {
    expect(parseProductCsv('nombre,costo\nA,2').errors[0]).toContain('Faltan columnas');
    expect(parseProductCsv('nombre,precio,codigo\n"A,10,001').errors[0]).toContain('comilla sin cerrar');
  });
});
