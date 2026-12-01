import { Injectable } from '@angular/core';

export type ResultadoVozPago = 'aprobado' | 'rechazado' | 'sin_respuesta' | 'otro';

/** Lo único que la voz puede hacer en el checkout (spec 022). No expone nombre, dirección ni DNI. */
export interface CheckoutAsistido {
  /** 0 = envío; 1 = revisión y pago. */
  paso(): number;
  /** Ya cargaron los datos que necesita para continuar. */
  listo(): boolean;
  continuar(): void;
  elegirYape(): void;
  total(): string;
  celular(): string;
  celularValido(): boolean;
  codigoValido(): boolean;
  fijarCelular(valor: string): void;
  fijarCodigo(valor: string): void;
  /** Paga con las mismas validaciones del botón; solo con Yape y en el paso de pago. */
  pagarConYape(): Promise<ResultadoVozPago>;
}

/** El checkout se registra aquí mientras está abierto; así la voz no depende de la pantalla ni la pantalla de la voz. */
@Injectable({ providedIn: 'root' })
export class CheckoutPuente {
  actual: CheckoutAsistido | null = null;

  /** La pantalla se crea un instante después de navegar: espera a que esté lista. */
  async esperar(ms = 3000): Promise<CheckoutAsistido | null> {
    const limite = Date.now() + ms;
    while (!this.actual?.listo() && Date.now() < limite) await new Promise((r) => setTimeout(r, 50));
    return this.actual;
  }
}
