import { Injectable } from '@angular/core';

/**
 * Modelos del plan gratuito, del preferido al de respaldo (spec 022). Si uno está saturado (503) o sin cupo (429), se prueba el siguiente.
 * Si Google cambia los nombres, se cambian solo aquí.
 */
export const GEMINI_MODELOS = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'];
const ESPERA_MAXIMA_MS = 30_000;
const INTENTOS_POR_MODELO = 2;

export interface LlamadaFuncion {
  id?: string;
  name: string;
  args?: Record<string, unknown>;
}
export interface Parte {
  text?: string;
  thought?: boolean;
  thoughtSignature?: string;
  functionCall?: LlamadaFuncion;
  functionResponse?: { id?: string; name: string; response: Record<string, unknown> };
}
export interface Contenido {
  role: 'user' | 'model';
  parts: Parte[];
}
export interface RespuestaIa {
  contenido: Contenido;
  /** El modelo que respondió: sus firmas de razonamiento solo valen para él. */
  modelo: string;
}

export type TipoErrorIa = 'clave' | 'limite' | 'modelo' | 'ocupado' | 'red' | 'general';
export class ErrorIa extends Error {
  /** `detalle`: el estado HTTP y el mensaje de Google, para poder diagnosticar (nunca incluye la clave). */
  constructor(readonly tipo: TipoErrorIa, readonly detalle = '') {
    super(tipo);
  }
}

/** Las firmas de razonamiento de un modelo no las acepta otro: al cambiar de modelo se quitan. */
const sinFirmas = (contenidos: readonly Contenido[]): Contenido[] =>
  contenidos.map((c) => ({ ...c, parts: c.parts.map(({ thoughtSignature: _, ...parte }) => parte) }));

/**
 * Única llamada a la API de Gemini (`generateContent`, sin estado en el servidor). La clave viaja en una cabecera, nunca en la dirección.
 * Devuelve el contenido del modelo TAL CUAL: sus `thoughtSignature` e `id` deben volver intactos en el siguiente turno.
 * Reintenta una vez si el modelo está saturado y pasa al siguiente modelo si sigue saturado, sin cupo o no existe.
 */
@Injectable({ providedIn: 'root' })
export class GeminiApi {
  /** Pausa antes de reintentar; las pruebas la ponen en 0. */
  esperaMs = 700;

  async generar(
    clave: string, sistema: string, contenidos: readonly Contenido[], funciones: readonly object[], cancelar: AbortSignal,
    modelos: readonly string[] = GEMINI_MODELOS, modeloPrevio?: string,
  ): Promise<RespuestaIa> {
    let ultimo = new ErrorIa('general');
    for (const modelo of modelos) {
      const historial = modeloPrevio && modeloPrevio !== modelo ? sinFirmas(contenidos) : contenidos;
      for (let intento = 0; intento < INTENTOS_POR_MODELO; intento++) {
        try {
          return { contenido: await this.llamar(modelo, clave, sistema, historial, funciones, cancelar), modelo };
        } catch (e) {
          if (!(e instanceof ErrorIa)) throw e;
          ultimo = e;
          // Clave inválida, sin red o una petición mala: otro modelo no lo arregla.
          if (e.tipo === 'clave' || e.tipo === 'red' || e.tipo === 'general') throw e;
          if (e.tipo !== 'ocupado') break; // sin cupo o sin ese modelo: directo al siguiente
          if (intento + 1 < INTENTOS_POR_MODELO) await new Promise((r) => setTimeout(r, this.esperaMs));
        }
      }
    }
    throw ultimo;
  }

  private async llamar(modelo: string, clave: string, sistema: string, contenidos: readonly Contenido[], funciones: readonly object[], cancelar: AbortSignal): Promise<Contenido> {
    let respuesta: Response;
    try {
      respuesta = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': clave },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: sistema }] }, contents: contenidos, tools: [{ functionDeclarations: funciones }] }),
        signal: AbortSignal.any([cancelar, AbortSignal.timeout(ESPERA_MAXIMA_MS)]),
      });
    } catch {
      throw new ErrorIa('red');
    }
    if (!respuesta.ok) throw await this.errorDe(respuesta);
    const cuerpo = (await respuesta.json().catch(() => null)) as { candidates?: { content?: Contenido }[] } | null;
    const contenido = cuerpo?.candidates?.[0]?.content;
    if (!contenido?.parts?.length) throw new ErrorIa('general', 'respuesta vacía');
    return contenido;
  }

  private async errorDe(r: Response): Promise<ErrorIa> {
    const texto = await r.text().catch(() => '');
    const mensaje = (() => {
      try {
        return String((JSON.parse(texto) as { error?: { message?: string } }).error?.message ?? '');
      } catch {
        return '';
      }
    })();
    const detalle = `HTTP ${r.status}${mensaje ? `: ${mensaje.slice(0, 110)}` : ''}`;
    if (r.status === 429) return new ErrorIa('limite', detalle);
    if (r.status === 404) return new ErrorIa('modelo', detalle);
    if (r.status === 401 || r.status === 403) return new ErrorIa('clave', detalle);
    if (r.status === 400 && /API_KEY_INVALID|API key/i.test(texto)) return new ErrorIa('clave', detalle);
    if (r.status >= 500) return new ErrorIa('ocupado', detalle);
    return new ErrorIa('general', detalle);
  }
}
