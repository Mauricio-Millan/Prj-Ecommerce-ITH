import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { DOCUMENT } from '@angular/common';
import { CUSTOM_ELEMENTS_SCHEMA, ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Escritorio, Medidas, cabeEnEscritorio, combinar, enCm, leerCm, medidasDe } from '../../../core/ar/ar.logic';
import { Producto } from '../../../core/catalog/catalog.models';
import { localStore } from '../../../core/storage/local-store';
import { InteractionLogger } from '../../../core/telemetry/interaction-logger';
import { Icon } from '../icon/icon';

export interface DatosAr {
  producto: Producto;
  /** Otro producto con medidas, para calcular los dos lado a lado. */
  otro: Producto | null;
}

/** Lo que se usa del componente web `model-viewer`. */
interface Visor extends HTMLElement {
  canActivateAR: boolean;
  cameraOrbit: string;
  getCameraOrbit(): { theta: number; phi: number; radius: number };
}

const KEY_ESCRITORIO = 'escritorio';
const ORBITA_INICIAL = '-30deg 75deg auto';
const PASO_GIRO = Math.PI / 8;

/**
 * "¿Cabe en mi escritorio?" (spec 021). Dos caminos hacia la misma respuesta: escribir las medidas del escritorio (funciona en cualquier
 * dispositivo y con lector de pantalla) y colocar el modelo a tamaño real con la cámara (si el dispositivo lo permite).
 * `model-viewer` se carga solo cuando se abre este diálogo. Raíz con `data-modal="ar"`.
 */
@Component({
  selector: 'app-ar-viewer-dialog',
  imports: [TranslocoPipe, Icon],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div data-modal="ar" data-zone="ar" class="flex h-dvh w-screen flex-col bg-surface shadow-overlay sm:h-auto sm:max-h-[92vh] sm:w-[min(44rem,94vw)] sm:rounded-card">
      <div class="flex items-center justify-between gap-2 border-b border-border px-4 py-2">
        <h2 id="ar-titulo" class="text-lg font-semibold">{{ 'ar.title' | transloco }}</h2>
        <button type="button" class="inline-flex min-h-11 min-w-11 items-center justify-center rounded-control hover:bg-surface-muted" [attr.aria-label]="'common.close' | transloco" (click)="ref.close()">
          <app-icon name="cerrar" />
        </button>
      </div>

      <div class="grid content-start gap-4 overflow-y-auto p-4">
        <p class="text-sm font-semibold">{{ datos.producto.nombre }}</p>

        @if (estado() === 'error') {
          <div role="alert" class="grid gap-2 rounded-card border border-border bg-surface-muted p-3">
            <p class="flex items-start gap-2 text-sm font-semibold"><app-icon name="advertencia" [size]="20" /> {{ 'ar.loadError' | transloco }}</p>
            <button type="button" class="min-h-11 justify-self-start rounded-control border border-border-control px-4 text-sm font-semibold hover:bg-surface" (click)="cargar()">{{ 'ar.retry' | transloco }}</button>
          </div>
        } @else {
          @if (estado() === 'cargando') {
            <p role="status" class="text-sm text-muted">{{ 'ar.loading' | transloco }}</p>
          }
          @if (libreria()) {
            <model-viewer
              #visor
              class="block h-72 w-full rounded-card border border-border bg-surface-muted"
              [attr.src]="url"
              [attr.alt]="'ar.modelAlt' | transloco: dimensiones"
              camera-controls
              touch-action="pan-y"
              camera-orbit="-30deg 75deg auto"
              shadow-intensity="1"
              ar
              ar-modes="webxr scene-viewer quick-look"
              ar-scale="fixed"
              ar-placement="floor"
              (load)="alCargar()"
              (error)="estado.set('error')"
              (ar-status)="alEstadoAr($any($event).detail.status)"
            >
              <div slot="progress-bar"></div>
              <!-- model-viewer muestra este botón solo si el dispositivo puede abrir la realidad aumentada. -->
              <button slot="ar-button" type="button" data-track="ar.ver-en-escritorio" class="absolute bottom-3 left-1/2 min-h-11 -translate-x-1/2 rounded-control bg-primary px-4 text-sm font-semibold whitespace-nowrap text-primary-foreground" (click)="registrarSesion('iniciada')">{{ 'ar.viewInSpace' | transloco }}</button>
            </model-viewer>
          }
          @if (estado() === 'listo') {
            <div class="flex flex-wrap gap-2">
              <button type="button" data-track="ar.girar" class="min-h-11 rounded-control border border-border-control px-3 text-sm font-semibold hover:bg-surface-muted" (click)="girar(-1)">{{ 'ar.rotateLeft' | transloco }}</button>
              <button type="button" data-track="ar.girar" class="min-h-11 rounded-control border border-border-control px-3 text-sm font-semibold hover:bg-surface-muted" (click)="girar(1)">{{ 'ar.rotateRight' | transloco }}</button>
              <button type="button" data-track="ar.reiniciar-vista" class="min-h-11 rounded-control border border-border-control px-3 text-sm font-semibold hover:bg-surface-muted" (click)="reiniciar()">{{ 'ar.resetView' | transloco }}</button>
            </div>
            <p class="text-sm text-muted">{{ (soportaAr() ? 'ar.instruction' : 'ar.noAr') | transloco }}</p>
          }
          @if (falloAr()) {
            <p role="alert" class="flex items-start gap-2 text-sm font-semibold"><app-icon name="advertencia" [size]="20" /> {{ 'ar.arFailed' | transloco }}</p>
          }
        }

        <div class="grid gap-1 text-sm">
          <h3 class="font-semibold">{{ 'ar.dims' | transloco }}</h3>
          <p>{{ 'ar.dimsValue' | transloco: dimensiones }}</p>
          @if (sinBase) {
            <p>{{ 'ar.dimsNoStand' | transloco: sinBase }}</p>
          }
          <p class="text-xs text-muted">{{ 'ar.note' | transloco }}</p>
        </div>

        <fieldset class="grid gap-3 rounded-card border border-border p-3 sm:grid-cols-3">
          <legend class="px-1 font-semibold">{{ 'ar.desk' | transloco }}</legend>
          @for (c of campos; track c.clave) {
            <div class="grid content-start gap-1">
              <label [for]="'ar-' + c.clave" class="text-sm font-semibold">{{ c.etiqueta | transloco }}</label>
              <input
                [id]="'ar-' + c.clave"
                type="text"
                inputmode="decimal"
                class="min-h-11 w-full rounded-control border bg-surface px-3 text-sm placeholder:text-muted"
                [class]="lectura()[c.clave] === 'invalido' ? 'border-danger' : 'border-border-control'"
                [placeholder]="'ar.example' | transloco: { n: c.ejemplo }"
                [value]="texto()[c.clave]"
                [attr.aria-invalid]="lectura()[c.clave] === 'invalido'"
                [attr.aria-describedby]="lectura()[c.clave] === 'invalido' ? 'ar-' + c.clave + '-error' : null"
                (input)="escribir(c.clave, $any($event.target).value)"
                (change)="registrarAjuste()"
              />
              @if (lectura()[c.clave] === 'invalido') {
                <p [id]="'ar-' + c.clave + '-error'" class="flex items-start gap-1 text-sm font-medium text-danger"><app-icon name="advertencia" [size]="16" /> {{ 'ar.invalid' | transloco }}</p>
              }
            </div>
          }
          @if (datos.otro; as otro) {
            <label class="flex min-h-11 items-center gap-2 text-sm sm:col-span-3">
              <input type="checkbox" class="size-5" data-track="ar.incluir-otro" [checked]="conOtro()" (change)="conOtro.set($any($event.target).checked); registrarAjuste()" />
              {{ 'ar.include' | transloco: { nombre: otro.nombre } }}
            </label>
          }
        </fieldset>

        <!-- El resultado se anuncia al cambiar (WCAG 4.1.3); ícono y texto, nunca solo color. -->
        <div role="status" aria-live="polite" class="grid gap-1">
          @if (resultado(); as r) {
            <p class="flex items-center gap-2 text-lg font-semibold" [class]="r.cabe ? 'text-success' : 'text-danger'">
              <app-icon [name]="r.cabe ? 'compatible' : 'incompatible'" [size]="24" /> {{ (r.cabe ? 'ar.fits' : 'ar.fitsNot') | transloco }}
            </p>
            <ul class="text-sm">
              @for (l of r.lados; track l.lado) {
                <li>{{ (l.sobra ? 'ar.over' : 'ar.missing') | transloco: { cm: l.cm, lado: ('ar.side.' + l.lado | transloco) } }}</li>
              }
            </ul>
            @if (conOtro()) {
              <p class="text-sm text-muted">{{ 'ar.sideBySide' | transloco }}</p>
            }
          } @else {
            <p class="text-sm text-muted">{{ 'ar.fill' | transloco }}</p>
          }
        </div>

        @if (dibujo(); as d) {
          <figure class="grid gap-1">
            <figcaption class="text-sm font-semibold">{{ 'ar.drawingTitle' | transloco }}</figcaption>
            <svg class="max-h-64 w-full" [attr.viewBox]="d.vista" role="img" [attr.aria-label]="'ar.drawing' | transloco: d.texto">
              <rect x="0" y="0" [attr.width]="d.ancho" [attr.height]="d.fondo" class="fill-surface-muted stroke-border-control" stroke-width="6" />
              @for (p of d.piezas; track $index) {
                <rect [attr.x]="p.x" [attr.y]="0" [attr.width]="p.ancho" [attr.height]="p.fondo" class="fill-transparent" [class]="resultado()?.cabe ? 'stroke-success' : 'stroke-danger'" stroke-width="10" [attr.stroke-dasharray]="resultado()?.cabe ? null : '30 18'" />
              }
            </svg>
          </figure>
        }
      </div>
    </div>
  `,
})
export class ArViewerDialog {
  protected readonly ref = inject(DialogRef);
  protected readonly datos = inject<DatosAr>(DIALOG_DATA);
  private readonly logger = inject(InteractionLogger);
  private readonly visor = viewChild<ElementRef<Visor>>('visor');
  private readonly inicio = performance.now();

  private readonly medidas = medidasDe(this.datos.producto)!;
  /** Dirección absoluta: el visor de Android la descarga fuera de la página, y la tienda se sirve bajo una subcarpeta. */
  protected readonly url = new URL(this.datos.producto.modelo_3d ?? '', inject(DOCUMENT).baseURI).href;
  protected readonly dimensiones = { nombre: this.datos.producto.nombre, ancho: enCm(this.medidas.ancho), alto: enCm(this.medidas.alto), fondo: enCm(this.medidas.fondo) };
  protected readonly sinBase = this.datos.producto.especificaciones['alto_sin_base_mm']
    ? { alto: enCm(Number(this.datos.producto.especificaciones['alto_sin_base_mm'])), fondo: enCm(Number(this.datos.producto.especificaciones['fondo_sin_base_mm'])) }
    : null;

  protected readonly campos = [
    { clave: 'ancho', etiqueta: 'ar.deskWidth', ejemplo: 120 },
    { clave: 'fondo', etiqueta: 'ar.deskDepth', ejemplo: 60 },
    { clave: 'alto', etiqueta: 'ar.deskHeight', ejemplo: 50 },
  ] as const;

  protected readonly libreria = signal(false);
  protected readonly estado = signal<'cargando' | 'listo' | 'error'>('cargando');
  protected readonly soportaAr = signal(false);
  protected readonly falloAr = signal(false);
  protected readonly conOtro = signal(false);
  /** Las medidas se recuerdan en este navegador (CA-3.6, WCAG 3.3.7). */
  protected readonly texto = signal({ ancho: '', fondo: '', alto: '', ...localStore.get<Record<string, string>>(KEY_ESCRITORIO) });

  protected readonly lectura = computed(() => ({ ancho: leerCm(this.texto().ancho), fondo: leerCm(this.texto().fondo), alto: leerCm(this.texto().alto) }));

  private readonly escritorio = computed<Escritorio | null>(() => {
    const { ancho, fondo, alto } = this.lectura();
    if (typeof ancho !== 'number' || typeof fondo !== 'number' || alto === 'invalido') return null; // sin datos no se afirma que cabe (CA-3.5)
    return { ancho, fondo, alto };
  });

  private readonly productos = computed<Medidas[]>(() => {
    const otro = this.conOtro() && this.datos.otro ? medidasDe(this.datos.otro) : null;
    return otro ? [this.medidas, otro] : [this.medidas];
  });

  protected readonly resultado = computed(() => {
    const e = this.escritorio();
    return e ? cabeEnEscritorio(e, combinar(this.productos())) : null;
  });

  /** Vista superior a escala, en milímetros: el escritorio y los productos uno al lado del otro. */
  protected readonly dibujo = computed(() => {
    const e = this.escritorio();
    if (!e) return null;
    const total = combinar(this.productos());
    let x = 0;
    const piezas = this.productos().map((m) => {
      const pieza = { x, ancho: m.ancho, fondo: m.fondo };
      x += m.ancho;
      return pieza;
    });
    return {
      ancho: e.ancho,
      fondo: e.fondo,
      piezas,
      vista: `-10 -10 ${Math.max(e.ancho, total.ancho) + 20} ${Math.max(e.fondo, total.fondo) + 20}`,
      texto: { ancho: enCm(e.ancho), fondo: enCm(e.fondo), usoAncho: enCm(total.ancho), usoFondo: enCm(total.fondo) },
    };
  });

  constructor() {
    void this.cargar();
  }

  protected async cargar(): Promise<void> {
    this.libreria.set(false);
    this.estado.set('cargando');
    try {
      await import('@google/model-viewer');
      this.libreria.set(true);
    } catch {
      this.estado.set('error');
    }
  }

  protected alCargar(): void {
    this.estado.set('listo');
    const soporta = !!this.visor()?.nativeElement.canActivateAR;
    this.soportaAr.set(soporta);
    this.logger.track('ar_open', { sku: this.datos.producto.sku, soporta_ra: soporta });
    if (!soporta) this.registrarSesion('no_disponible');
  }

  protected alEstadoAr(status: string): void {
    if (status === 'failed') {
      this.falloAr.set(true);
      this.registrarSesion('fallida');
    } else if (status === 'object-placed') {
      this.registrarSesion('colocado');
    }
  }

  protected registrarSesion(resultado: 'iniciada' | 'colocado' | 'fallida' | 'no_disponible'): void {
    if (resultado === 'iniciada') this.falloAr.set(false);
    this.logger.track('ar_session', { sku: this.datos.producto.sku, resultado, ms: Math.round(performance.now() - this.inicio) });
  }

  protected escribir(campo: 'ancho' | 'fondo' | 'alto', valor: string): void {
    this.texto.update((t) => ({ ...t, [campo]: valor }));
    localStore.set(KEY_ESCRITORIO, this.texto());
  }

  /** Solo el resultado: las medidas del escritorio no se registran (CA-5.2). */
  protected registrarAjuste(): void {
    const r = this.resultado();
    if (r) this.logger.track('ar_fit', { sku: this.datos.producto.sku, resultado: r.cabe ? 'cabe' : 'no_cabe' });
  }

  protected girar(sentido: -1 | 1): void {
    const v = this.visor()?.nativeElement;
    if (!v) return;
    const o = v.getCameraOrbit();
    v.cameraOrbit = `${o.theta + sentido * PASO_GIRO}rad ${o.phi}rad ${o.radius}m`;
  }

  protected reiniciar(): void {
    const v = this.visor()?.nativeElement;
    if (v) v.cameraOrbit = ORBITA_INICIAL;
  }
}
