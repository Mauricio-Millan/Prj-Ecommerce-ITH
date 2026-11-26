import { Producto } from '../catalog/catalog.models';

/** Espacio que ocupa un producto, en milímetros (spec 021). */
export interface Medidas {
  ancho: number;
  alto: number;
  fondo: number;
}

/** Medidas del escritorio en milímetros; `alto` libre es opcional (una repisa encima). */
export interface Escritorio {
  ancho: number;
  fondo: number;
  alto: number | null;
}

export type Lado = keyof Medidas;

export interface Ajuste {
  cabe: boolean;
  /** `cm` siempre positivo; `sobra` dice si es holgura o falta. */
  lados: { lado: Lado; sobra: boolean; cm: number }[];
}

const MAXIMO_CM = 1000;

/** `null` si al producto le falta alguna medida: sin datos no se calcula nada (CA-3.5). */
export function medidasDe(p: Pick<Producto, 'especificaciones'>): Medidas | null {
  const [ancho, alto, fondo] = ['ancho_mm', 'alto_mm', 'fondo_mm'].map((k) => Number(p.especificaciones[k]));
  return ancho > 0 && alto > 0 && fondo > 0 ? { ancho, alto, fondo } : null;
}

/** Lo que escribe la persona, en centímetros → milímetros. `null` = vacío; `'invalido'` = no es un número mayor que 0. Acepta coma decimal. */
export function leerCm(texto: string): number | null | 'invalido' {
  const t = texto.trim().replace(',', '.');
  if (!t) return null;
  const n = /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
  return n > 0 && n <= MAXIMO_CM ? n * 10 : 'invalido';
}

/** Varios productos uno al lado del otro: se suman los anchos y manda el mayor fondo y alto (CA-3.3). */
export function combinar(lista: readonly Medidas[]): Medidas {
  return {
    ancho: lista.reduce((s, m) => s + m.ancho, 0),
    fondo: Math.max(0, ...lista.map((m) => m.fondo)),
    alto: Math.max(0, ...lista.map((m) => m.alto)),
  };
}

/** ¿Cabe? (CA-3.2). El alto solo se compara si la persona indicó el alto libre. Medir justo cuenta como que cabe. */
export function cabeEnEscritorio(e: Escritorio, m: Medidas): Ajuste {
  const lados: Ajuste['lados'] = (['ancho', 'fondo', 'alto'] as const).flatMap((lado) => {
    const disponible = e[lado];
    if (disponible === null) return [];
    const diferencia = Math.round((disponible - m[lado]) * 10) / 10; // mm, sin residuos de coma flotante
    const sobra = diferencia >= 0;
    // Una falta de décimas de milímetro nunca se anuncia como "faltan 0 cm".
    const cm = Math.round(Math.abs(diferencia)) / 10;
    return [{ lado, sobra, cm: sobra ? cm : Math.max(0.1, cm) }];
  });
  return { cabe: lados.every((l) => l.sobra), lados };
}

/** Milímetros → centímetros con una décima. */
export const enCm = (mm: number): number => Math.round(mm) / 10;
