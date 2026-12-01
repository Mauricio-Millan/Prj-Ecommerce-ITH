import { Injectable } from '@angular/core';

/** Modelo del plan gratuito (spec 022). Si Google lo cambia, se cambia solo aquí. */
export const GEMINI_MODELO = 'gemini-3.8-flash';
const ESPERA_MAXIMA_MS = 30_000;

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

export type TipoErrorIa = 'clave' | 'limite' | 'modelo' | 'red' | 'general';
export class ErrorIa extends Error {
  constructor(readonly tipo: TipoErrorIa) {
    super(tipo);
  }
}

/**
 * Única llamada a la API de Gemini (`generateContent`, sin estado en el servidor). La clave viaja en una cabecera, nunca en la dirección.
 * Devuelve el contenido del modelo TAL CUAL: sus `thoughtSignature` e `id` deben volver intactos en el siguiente turno.
 */
@Injectable({ providedIn: 'root' })
export class GeminiApi {
  async generar(clave: string, sistema: string, contenidos: readonly Contenido[], funciones: readonly object[], cancelar: AbortSignal): Promise<Contenido> {
    let respuesta: Response;
    try {
      respuesta = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODELO}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': clave },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: sistema }] }, contents: contenidos, tools: [{ functionDeclarations: funciones }] }),
        signal: AbortSignal.any([cancelar, AbortSignal.timeout(ESPERA_MAXIMA_MS)]),
      });
    } catch {
      throw new ErrorIa('red');
    }
    if (!respuesta.ok) throw new ErrorIa(await this.tipoDeError(respuesta));
    const cuerpo = (await respuesta.json().catch(() => null)) as { candidates?: { content?: Contenido }[] } | null;
    const contenido = cuerpo?.candidates?.[0]?.content;
    if (!contenido?.parts?.length) throw new ErrorIa('general');
    return contenido;
  }

  private async tipoDeError(r: Response): Promise<TipoErrorIa> {
    if (r.status === 429) return 'limite';
    if (r.status === 404) return 'modelo';
    if (r.status === 401 || r.status === 403) return 'clave';
    if (r.status === 400 && /API_KEY_INVALID|API key/i.test(await r.text().catch(() => ''))) return 'clave';
    return 'general';
  }
}
