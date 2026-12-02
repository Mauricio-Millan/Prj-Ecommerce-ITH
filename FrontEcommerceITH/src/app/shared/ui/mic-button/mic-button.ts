import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AsistenteConfig } from '../../../core/asistente/asistente.config';
import { VoiceService } from '../../../core/voice/voice.service';
import { Icon } from '../icon/icon';

/** Botón del micrófono (spec 020, CA-1.1): en el encabezado de la tienda y en el del checkout. No se muestra si el navegador no reconoce voz. */
@Component({
  selector: 'app-mic-button',
  imports: [TranslocoPipe, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (voz.disponible) {
      <button
        type="button"
        data-zone="voz"
        data-track="voz.hablar"
        class="inline-flex min-h-11 min-w-11 items-center justify-center rounded-control hover:bg-surface-muted"
        [class.bg-primary]="activo()"
        [class.text-primary-foreground]="activo()"
        [attr.aria-pressed]="activo()"
        [attr.aria-label]="etiqueta() | transloco"
        (click)="voz.alternar()"
      ><app-icon name="microfono" /></button>
    }
  `,
})
export class MicButton {
  protected readonly voz = inject(VoiceService);
  private readonly config = inject(AsistenteConfig);
  protected readonly activo = computed(() => this.voz.estado() === 'escuchando' || this.voz.conversando());
  /** Con el asistente activo, un toque abre la conversación; la etiqueta lo dice. */
  protected readonly etiqueta = computed(() =>
    this.voz.conversando() ? 'voice.conversation.stop' : this.voz.estado() === 'escuchando' ? 'voice.stop' : this.config.activo() ? 'voice.conversation.start' : 'voice.button',
  );
}
