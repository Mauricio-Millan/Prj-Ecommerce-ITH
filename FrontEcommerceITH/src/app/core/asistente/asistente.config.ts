import { Injectable, computed, signal } from '@angular/core';
import { localStore } from '../storage/local-store';

/**
 * Preferencias del asistente (spec 022, HU-1). Viven solo en este navegador. La clave de la API nunca va en el código, en el sitio
 * publicado ni en la telemetría: la pega la persona en su dispositivo.
 * shortcut: la clave en el navegador vale para una demostración propia; si otras personas usan el asistente, pasarla a un servidor intermedio.
 */
@Injectable({ providedIn: 'root' })
export class AsistenteConfig {
  readonly clave = signal(localStore.get<string>('ia_clave'));
  readonly aceptado = signal(localStore.get<boolean>('ia_aviso') === true);
  readonly leer = signal(localStore.get<boolean>('ia_leer') === true);
  /** Interruptor de demostración, apagado de inicio (CA-4.1). */
  readonly pagoPorVoz = signal(localStore.get<boolean>('ia_pago_voz') === true);
  readonly activo = computed(() => !!this.clave() && this.aceptado());
  /** En la conversación el asistente siempre habla, aunque la lectura esté apagada: así se sabe cuándo es el turno de la persona. */
  readonly forzarLectura = signal(false);
  /** Mientras habla, el micrófono se queda cerrado para no oírlo a él (spec 022, HU-7). */
  readonly hablando = signal(false);
  private actual: SpeechSynthesisUtterance | null = null;

  guardarClave(texto: string): void {
    const clave = texto.trim();
    if (!clave) return;
    this.clave.set(clave);
    localStore.set('ia_clave', clave);
  }

  borrarClave(): void {
    this.clave.set(null);
    this.aceptado.set(false);
    localStore.remove('ia_clave');
    localStore.remove('ia_aviso');
  }

  aceptar(): void {
    this.aceptado.set(true);
    localStore.set('ia_aviso', true);
  }

  fijarLeer(valor: boolean): void {
    this.leer.set(valor);
    localStore.set('ia_leer', valor);
    if (!valor) this.callar();
  }

  fijarPagoPorVoz(valor: boolean): void {
    this.pagoPorVoz.set(valor);
    localStore.set('ia_pago_voz', valor);
  }

  /** Lee en voz alta si la persona lo activó (CA-2.9) o si hay una conversación abierta. */
  decir(texto: string, idioma: string): void {
    if ((!this.leer() && !this.forzarLectura()) || !globalThis.speechSynthesis) return;
    this.callar();
    const frase = new SpeechSynthesisUtterance(texto);
    frase.lang = idioma === 'en-US' ? 'en-US' : 'es-PE';
    this.actual = frase;
    this.hablando.set(true);
    // Algunos celulares no avisan cuando termina de hablar: un plazo evita dejar el micrófono cerrado para siempre.
    const plazo = setTimeout(() => fin(), 4000 + texto.length * 90);
    const fin = () => {
      clearTimeout(plazo);
      if (this.actual === frase) {
        this.actual = null;
        this.hablando.set(false);
      }
    };
    frase.onend = fin;
    frase.onerror = fin;
    globalThis.speechSynthesis.speak(frase);
  }

  callar(): void {
    this.actual = null;
    this.hablando.set(false);
    globalThis.speechSynthesis?.cancel();
  }
}
