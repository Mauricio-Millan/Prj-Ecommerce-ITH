import { Catalogo, Producto } from '../catalog/catalog.models';
import { Medidas, cabeEnEscritorio, combinar, leerCm, medidasDe } from './ar.logic';

const CASE: Medidas = { ancho: 230, alto: 466, fondo: 453 };
const MONITOR: Medidas = { ancho: 815.3, alto: 457.7, fondo: 221.3 };

describe('medidasDe y leerCm (spec 021)', () => {
  it('sin alguna medida no hay cálculo', () => {
    const p = (especificaciones: Producto['especificaciones']) => ({ especificaciones });
    expect(medidasDe(p({ ancho_mm: 230, alto_mm: 466, fondo_mm: 453 }))).toEqual(CASE);
    expect(medidasDe(p({ ancho_mm: 230, alto_mm: 466 }))).toBeNull();
    expect(medidasDe(p({}))).toBeNull();
  });

  it('CA-3.5: centímetros con punto o coma; vacío, cero, negativos y texto no valen', () => {
    expect(leerCm('120')).toBe(1200);
    expect(leerCm(' 60,5 ')).toBe(605);
    expect(leerCm('')).toBeNull();
    for (const t of ['0', '-5', 'abc', '12cm', '1001']) expect(leerCm(t)).withContext(t).toBe('invalido');
  });
});

describe('cabeEnEscritorio (spec 021)', () => {
  it('CA-3.2: cabe y dice cuánto sobra por lado', () => {
    const r = cabeEnEscritorio({ ancho: 1200, fondo: 600, alto: null }, MONITOR);
    expect(r).toEqual({ cabe: true, lados: [{ lado: 'ancho', sobra: true, cm: 38.5 }, { lado: 'fondo', sobra: true, cm: 37.9 }] });
  });

  it('CA-3.3: los dos lado a lado caben en 120 × 60 y no en 100 × 60', () => {
    const juntos = combinar([MONITOR, CASE]);
    expect(juntos.ancho).toBeCloseTo(1045.3, 5);
    expect([juntos.fondo, juntos.alto]).toEqual([453, 466]);
    expect(cabeEnEscritorio({ ancho: 1200, fondo: 600, alto: null }, juntos).cabe).toBeTrue();
    const r = cabeEnEscritorio({ ancho: 1000, fondo: 600, alto: null }, juntos);
    expect(r.cabe).toBeFalse();
    expect(r.lados[0]).toEqual({ lado: 'ancho', sobra: false, cm: 4.5 });
  });

  it('medir justo cabe; faltar una décima de milímetro no se anuncia como 0', () => {
    expect(cabeEnEscritorio({ ancho: 230, fondo: 453, alto: 466 }, CASE).cabe).toBeTrue();
    const r = cabeEnEscritorio({ ancho: 229.8, fondo: 453, alto: null }, CASE);
    expect(r.lados[0]).toEqual({ lado: 'ancho', sobra: false, cm: 0.1 });
  });

  it('el alto solo cuenta si se indica el alto libre', () => {
    expect(cabeEnEscritorio({ ancho: 300, fondo: 500, alto: 400 }, CASE).cabe).toBeFalse();
    expect(cabeEnEscritorio({ ancho: 300, fondo: 500, alto: null }, CASE).cabe).toBeTrue();
  });
});

describe('modelos 3D del catálogo (spec 021, CA-2.2)', () => {
  it('cada .glb mide, en metros, lo que dice la ficha de su producto', async () => {
    const c: Catalogo = await (await fetch('data/seed/catalogo.json')).json();
    const conModelo = c.productos.filter((p) => p.modelo_3d);
    expect(conModelo.map((p) => p.sku).sort()).toEqual(['CASE-4000D', 'MON-SAM-S5-34']);
    for (const p of conModelo) {
      const datos = await (await fetch(p.modelo_3d!)).arrayBuffer();
      const vista = new DataView(datos);
      expect(vista.getUint32(0, true)).withContext(p.sku).toBe(0x46546c67); // "glTF"
      const json = JSON.parse(new TextDecoder().decode(new Uint8Array(datos, 20, vista.getUint32(12, true))));
      const limites: { min: number[]; max: number[] }[] = json.accessors.filter((a: { min?: number[] }) => a.min);
      const tamano = [0, 1, 2].map((i) => (Math.max(...limites.map((a) => a.max[i])) - Math.min(...limites.map((a) => a.min[i]))) * 1000);
      const m = medidasDe(p)!;
      [m.ancho, m.alto, m.fondo].forEach((esperado, i) => expect(tamano[i]).withContext(`${p.sku} eje ${i}`).toBeCloseTo(esperado, 1));
    }
  });
});
