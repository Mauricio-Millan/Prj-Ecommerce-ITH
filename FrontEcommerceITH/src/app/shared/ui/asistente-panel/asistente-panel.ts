import { ChangeDetectionStrategy, Component, ElementRef, effect, inject, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AsistenteConfig } from '../../../core/asistente/asistente.config';
import { AsistenteService } from '../../../core/asistente/asistente.service';
import { CAMPO } from '../form-classes';

const PRIMARIO = 'min-h-11 rounded-control bg-primary px-4 font-semibold text-primary-foreground hover:bg-primary-hover';
const SECUNDARIO = 'min-h-11 rounded-control border border-border-control px-4 font-semibold hover:bg-surface-muted';

/**
 * Panel del asistente de compra (spec 022): clave, aviso de privacidad, conversación, campo para escribir e interruptores.
 * Las respuestas de la IA se muestran como texto (interpolación), nunca como HTML.
 */
@Component({
  selector: 'app-asistente-panel',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid gap-3 border-t border-border pt-3 text-sm">
      <h3 class="font-semibold">{{ 'asistente.titulo' | transloco }}</h3>

      @if (!config.clave()) {
        <form class="grid gap-2" (submit)="$event.preventDefault(); config.guardarClave(clave.value)">
          <label for="asistente-clave" class="font-semibold">{{ 'asistente.clave' | transloco }}</label>
          <input #clave id="asistente-clave" type="password" autocomplete="off" spellcheck="false" aria-describedby="asistente-clave-ayuda" [class]="campo" />
          <p id="asistente-clave-ayuda" class="text-muted">{{ 'asistente.claveAyuda' | transloco }}</p>
          <button type="submit" data-track="voz.asistente-guardar-clave" [class]="primario">{{ 'asistente.guardar' | transloco }}</button>
        </form>
      } @else if (!config.aceptado()) {
        <div class="grid gap-2 rounded-control bg-surface-muted p-3">
          <p>{{ 'asistente.aviso' | transloco }}</p>
          <div class="flex flex-wrap gap-2">
            <button type="button" data-track="voz.asistente-aceptar" [class]="primario" (click)="config.aceptar()">{{ 'asistente.aceptar' | transloco }}</button>
            <button type="button" data-track="voz.asistente-rechazar" [class]="secundario" (click)="config.borrarClave()">{{ 'asistente.rechazar' | transloco }}</button>
          </div>
        </div>
      } @else {
        <div #registro role="log" class="grid max-h-32 gap-1 overflow-y-auto" tabindex="0" [attr.aria-label]="'asistente.conversacion' | transloco">
          @for (l of asistente.lineas(); track $index) {
            <p [class.font-semibold]="l.de === 'asistente'" [class.text-muted]="l.de === 'accion'">
              @if (l.de === 'persona' || l.de === 'asistente') {
                <span class="font-semibold">{{ 'asistente.de.' + l.de | transloco }}:</span> {{ l.texto }}
              } @else {
                {{ l.clave! | transloco: l.params }}
              }
            </p>
          } @empty {
            <p class="text-muted">{{ 'asistente.ejemplo' | transloco }}</p>
          }
        </div>

        @if (asistente.ocupado()) {
          <div class="flex items-center justify-between gap-2">
            <p role="status">{{ 'asistente.pensando' | transloco }}</p>
            <button type="button" data-track="voz.asistente-detener" [class]="secundario" (click)="asistente.detener()">{{ 'asistente.detener' | transloco }}</button>
          </div>
        }

        <form class="flex items-end gap-2" (submit)="$event.preventDefault(); enviar(mensaje)">
          <label class="grid flex-1 gap-1 font-semibold">{{ 'asistente.escribir' | transloco }}<input #mensaje type="text" maxlength="300" autocomplete="off" [class]="campo" /></label>
          <button type="submit" data-track="voz.asistente-enviar" [class]="primario" [disabled]="asistente.ocupado()">{{ 'asistente.enviar' | transloco }}</button>
        </form>
      }

      <details>
        <summary data-track="voz.asistente-ajustes" class="min-h-11 cursor-pointer py-3 font-semibold">{{ 'asistente.ajustes' | transloco }}</summary>
      <label class="flex min-h-11 items-center gap-2">
        <input type="checkbox" class="size-5" data-track="voz.asistente-leer" [checked]="config.leer()" (change)="config.fijarLeer($any($event.target).checked)" />
        {{ 'asistente.leer' | transloco }}
      </label>
      <label class="flex min-h-11 items-center gap-2">
        <input type="checkbox" class="size-5" data-track="voz.asistente-pago-voz" [checked]="config.pagoPorVoz()" (change)="config.fijarPagoPorVoz($any($event.target).checked)" />
        {{ 'asistente.pagoPorVoz' | transloco }}
      </label>
      @if (config.pagoPorVoz()) {
        <p class="rounded-control bg-surface-muted p-2 font-semibold">{{ 'asistente.pagoSimulado' | transloco }}</p>
      }
      @if (config.clave()) {
        <button type="button" data-track="voz.asistente-borrar-clave" class="justify-self-start" [class]="secundario" (click)="asistente.reiniciar(); config.borrarClave()">{{ 'asistente.borrarClave' | transloco }}</button>
      }
      </details>
    </div>
  `,
})
export class AsistentePanel {
  protected readonly config = inject(AsistenteConfig);
  protected readonly asistente = inject(AsistenteService);
  private readonly registro = viewChild<ElementRef<HTMLElement>>('registro');
  protected readonly campo = CAMPO;
  protected readonly primario = PRIMARIO;
  protected readonly secundario = SECUNDARIO;

  constructor() {
    // La última línea siempre a la vista.
    effect(() => {
      this.asistente.lineas();
      const el = this.registro()?.nativeElement;
      if (el) queueMicrotask(() => (el.scrollTop = el.scrollHeight));
    });
  }

  protected enviar(campo: HTMLInputElement): void {
    const texto = campo.value;
    campo.value = '';
    void this.asistente.enviar(texto);
  }
}
