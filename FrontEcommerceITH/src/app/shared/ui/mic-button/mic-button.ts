import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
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
        [class.bg-primary]="voz.estado() === 'escuchando'"
        [class.text-primary-foreground]="voz.estado() === 'escuchando'"
        [attr.aria-pressed]="voz.estado() === 'escuchando'"
        [attr.aria-label]="(voz.estado() === 'escuchando' ? 'voice.stop' : 'voice.button') | transloco"
        (click)="voz.alternar()"
      ><app-icon name="microfono" /></button>
    }
  `,
})
export class MicButton {
  protected readonly voz = inject(VoiceService);
}
