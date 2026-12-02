import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AsistenteService } from '../../../core/asistente/asistente.service';

/** Lo último que hizo o dijo el asistente, para la barra minimizada: se ve la acción en la página y su texto (spec 022, HU-7). */
@Component({
  selector: 'app-asistente-ultima',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (linea(); as l) {
      <p class="line-clamp-2 text-xs text-muted">
        @if (l.clave) { {{ l.clave | transloco: l.params }} } @else { {{ l.texto }} }
      </p>
    }
  `,
})
export class AsistenteUltima {
  private readonly asistente = inject(AsistenteService);
  protected readonly linea = computed(() => this.asistente.lineas().at(-1) ?? null);
}
