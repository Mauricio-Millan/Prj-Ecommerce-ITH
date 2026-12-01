import { Injectable, inject, signal } from '@angular/core';
import { InteractionLogger } from '../telemetry/interaction-logger';
import { AsistenteConfig } from './asistente.config';
import { VIGENCIA_CONFIRMACION_MS, interpretarPago } from './asistente.logic';
import { CheckoutAsistido, CheckoutPuente } from './checkout-puente';

export interface AvisoPago {
  clave: string;
  params?: Record<string, string>;
  tipo: 'info' | 'exito' | 'aviso';
}
type Fase = 'inactivo' | 'codigo' | 'confirmar' | 'pagando';

const oculto = (celular: string) => `•••••• ${celular.slice(-3)}`;

/**
 * Pago con Yape SIMULADO por voz (spec 022, HU-4). Todo se interpreta en el navegador: la IA no interviene y los dígitos no salen hacia ella.
 * Paga únicamente la frase exacta "confirmar pago", después del resumen, dentro de 60 segundos y con el mismo monto.
 */
@Injectable({ providedIn: 'root' })
export class PagoVozService {
  private readonly config = inject(AsistenteConfig);
  private readonly puente = inject(CheckoutPuente);
  private readonly logger = inject(InteractionLogger);

  readonly fase = signal<Fase>('inactivo');
  private checkout: CheckoutAsistido | null = null;
  private resumen = { monto: '', desde: 0 };

  reiniciar(): void {
    if (this.fase() !== 'pagando') this.fase.set('inactivo');
  }

  /** `true` si la frase es del pago y ya se atendió: en ese caso no pasa a los comandos ni a la IA. */
  manejar(texto: string, avisar: (a: AvisoPago) => void): boolean {
    const checkout = this.puente.actual;
    // Si se salió del checkout (o se volvió a entrar), lo dictado antes ya no vale.
    if (checkout !== this.checkout) {
      this.checkout = checkout;
      this.fase.set('inactivo');
    }
    if (!this.config.pagoPorVoz() || !checkout) return false;
    const orden = interpretarPago(texto);

    if (this.fase() === 'inactivo') {
      if (orden.tipo !== 'iniciar' || checkout.paso() !== 1) return false;
      checkout.elegirYape();
      this.fase.set('codigo');
      this.registrar('iniciado');
      avisar(this.pedirDato(checkout));
      return true;
    }
    if (this.fase() === 'pagando') {
      avisar({ clave: 'asistente.pago.procesando', tipo: 'info' });
      return true;
    }
    if (orden.tipo === 'cancelar') {
      this.fase.set('inactivo');
      this.registrar('cancelado');
      avisar({ clave: 'asistente.pago.cancelado', tipo: 'info' });
      return true;
    }
    if (orden.tipo === 'celular' || orden.tipo === 'codigo') {
      if (orden.tipo === 'celular') checkout.fijarCelular(orden.valor);
      else checkout.fijarCodigo(orden.valor);
      avisar(checkout.celularValido() && checkout.codigoValido() ? this.pedirConfirmacion(checkout) : this.pedirDato(checkout));
      return true;
    }
    if (orden.tipo === 'confirmar' && this.fase() === 'confirmar') {
      this.confirmar(checkout, avisar);
      return true;
    }
    avisar({ clave: this.fase() === 'confirmar' ? 'asistente.pago.noPagado' : 'asistente.pago.repetir', tipo: 'aviso' });
    return true;
  }

  private pedirDato(c: CheckoutAsistido): AvisoPago {
    this.fase.set('codigo');
    return c.celularValido()
      ? { clave: 'asistente.pago.pedirCodigo', params: { celular: oculto(c.celular()) }, tipo: 'info' }
      : { clave: 'asistente.pago.pedirCelular', tipo: 'info' };
  }

  private pedirConfirmacion(c: CheckoutAsistido): AvisoPago {
    this.fase.set('confirmar');
    this.resumen = { monto: c.total(), desde: Date.now() };
    return { clave: 'asistente.pago.confirmar', params: { monto: this.resumen.monto, celular: oculto(c.celular()) }, tipo: 'info' };
  }

  private confirmar(checkout: CheckoutAsistido, avisar: (a: AvisoPago) => void): void {
    // Venció el resumen o cambió el monto: se repite y se vuelve a pedir la confirmación.
    if (Date.now() - this.resumen.desde > VIGENCIA_CONFIRMACION_MS || checkout.total() !== this.resumen.monto) {
      this.registrar('vencido');
      avisar(this.pedirConfirmacion(checkout));
      return;
    }
    this.fase.set('pagando');
    avisar({ clave: 'asistente.pago.procesando', tipo: 'info' });
    void checkout.pagarConYape().then((r) => {
      this.registrar(r);
      // Tras un rechazo el código se borra: se puede dictar otro (CA-4.5).
      this.fase.set(r === 'rechazado' ? 'codigo' : 'inactivo');
      avisar({ clave: `asistente.pago.${r}`, tipo: r === 'aprobado' ? 'exito' : 'aviso' });
    });
  }

  /** Solo el resultado: nunca los dígitos ni el monto (CA-6.1). */
  private registrar(resultado: string): void {
    this.logger.track('voice_payment', { resultado });
  }
}
