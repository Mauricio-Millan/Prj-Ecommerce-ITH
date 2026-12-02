import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { ToastService } from '../../shared/ui/toast/toast';
import { cabeEnEscritorio, combinar, leerCm, medidasDe } from '../ar/ar.logic';
import { SessionApi } from '../auth/session.api';
import { AddToCart } from '../cart/add-to-cart';
import { CartApi } from '../cart/cart.api';
import { CatalogApi } from '../catalog/catalog.api';
import { Producto } from '../catalog/catalog.models';
import { CurrencyService } from '../currency/currency.service';
import { precioPenCentimos } from '../currency/money';
import { LanguageService } from '../i18n/language.service';
import { ArmadorStore } from '../builder/armador.store';
import { OMITIDO } from '../builder/builder.models';
import { candidatas, obligatorio, pieza, precioCentimos } from '../builder/builder.logic';
import { PASOS, PasoId, defDePaso } from '../builder/pasos';
import { MotivoTraductor } from '../../pages/armador/motivo-traductor';
import { SearchApi } from '../search/search.api';
import { InteractionLogger } from '../telemetry/interaction-logger';
import { AsistenteConfig } from './asistente.config';
import { HERRAMIENTAS, instrucciones, tieneSecuenciaDeDigitos } from './asistente.logic';
import { CheckoutPuente } from './checkout-puente';
import { Contenido, ErrorIa, GEMINI_MODELOS, GeminiApi, Parte } from './gemini.api';

/** Acciones que puede pedir la IA con una sola frase antes de detenerse (CA-5.2). */
export const MAX_ACCIONES = 20;
const MAX_OPCIONES = 10;
const MAX_RESULTADOS = 6;
/** El modelo que ya respondió va primero: si el principal está saturado, no se vuelve a esperar en cada frase. */
const ordenar = (preferido?: string) => (preferido ? [preferido, ...GEMINI_MODELOS.filter((m) => m !== preferido)] : GEMINI_MODELOS);

/** Una línea de la conversación: lo que dijo la persona o la IA (texto), o una nota de la tienda (clave de traducción). */
export interface Linea {
  de: 'persona' | 'asistente' | 'accion' | 'aviso';
  texto?: string;
  clave?: string;
  params?: Record<string, string>;
}

type Resultado = Record<string, unknown>;
const fallo = (motivo: string): Resultado => ({ ok: false, motivo });

/**
 * El asistente de compra (spec 022): envía la frase a la IA y ejecuta las acciones que pide, con los servicios de la tienda.
 * Cada argumento se valida aquí; la IA no toca la pantalla ni puede pagar. A la IA solo vuelven datos de productos, carrito y totales.
 */
@Injectable({ providedIn: 'root' })
export class AsistenteService {
  private readonly router = inject(Router);
  private readonly catalog = inject(CatalogApi);
  private readonly search = inject(SearchApi);
  private readonly cart = inject(CartApi);
  private readonly addToCart = inject(AddToCart);
  private readonly session = inject(SessionApi);
  private readonly currency = inject(CurrencyService);
  private readonly puente = inject(CheckoutPuente);
  private readonly gemini = inject(GeminiApi);
  private readonly config = inject(AsistenteConfig);
  private readonly lang = inject(LanguageService).lang;
  private readonly toast = inject(ToastService);
  private readonly armador = inject(ArmadorStore);
  private readonly motivos = inject(MotivoTraductor);
  private readonly transloco = inject(TranslocoService);
  private readonly logger = inject(InteractionLogger);

  readonly lineas = signal<Linea[]>([]);
  readonly ocupado = signal(false);

  /** Conversación que se reenvía a la IA; solo en memoria y solo con turnos completos. */
  private historial: Contenido[] = [];
  /** El modelo que escribió el historial. */
  private modelo: string | undefined;
  private enCurso: AbortController | null = null;

  async enviar(dicho: string): Promise<void> {
    const texto = dicho.trim();
    const clave = this.config.clave();
    if (!texto || !clave || !this.config.activo() || this.ocupado()) return;
    if (tieneSecuenciaDeDigitos(texto)) {
      this.anotar({ de: 'aviso', clave: 'asistente.digitos' });
      this.logger.track('ai_turn', { resultado: 'bloqueado', acciones: 0, ms: 0 });
      return;
    }

    const control = new AbortController();
    this.enCurso = control;
    this.ocupado.set(true);
    this.anotar({ de: 'persona', texto });
    const inicio = performance.now();
    const contenidos: Contenido[] = [...this.historial, { role: 'user', parts: [{ text: texto }] }];
    let acciones = 0;
    let resultado = 'ok';
    let modeloTurno = this.modelo;

    try {
      for (;;) {
        // Tras una acción se sigue con el mismo modelo: las firmas de su razonamiento solo valen para él.
        const { contenido: respuesta, modelo } = await this.gemini.generar(clave, this.sistema(), contenidos, HERRAMIENTAS, control.signal, acciones === 0 ? ordenar(modeloTurno) : [modeloTurno!], modeloTurno);
        if (control.signal.aborted) return;
        modeloTurno = modelo;
        contenidos.push(respuesta);
        const llamadas = respuesta.parts.flatMap((p) => (p.functionCall ? [p.functionCall] : []));

        if (!llamadas.length) {
          const dichoPorIa = respuesta.parts.filter((p) => !p.thought).map((p) => p.text ?? '').join('').trim();
          if (dichoPorIa) {
            this.anotar({ de: 'asistente', texto: dichoPorIa });
            this.config.decir(dichoPorIa, this.lang());
          }
          this.historial = contenidos;
          this.modelo = modeloTurno;
          return;
        }

        const partes: Parte[] = [];
        for (const l of llamadas) {
          if (++acciones > MAX_ACCIONES) {
            resultado = 'demasiadas';
            this.anotar({ de: 'aviso', clave: 'asistente.demasiadas' });
            return;
          }
          const salida = await this.ejecutar(l.name, l.args ?? {});
          if (control.signal.aborted) return;
          partes.push({ functionResponse: { id: l.id, name: l.name, response: salida } });
        }
        contenidos.push({ role: 'user', parts: partes });
      }
    } catch (e) {
      if (control.signal.aborted) return;
      resultado = e instanceof ErrorIa ? e.tipo : 'general';
      this.anotar({ de: 'aviso', clave: `asistente.error.${resultado}`, params: { detalle: e instanceof ErrorIa ? e.detalle : '' } });
    } finally {
      if (control.signal.aborted) resultado = 'detenido';
      if (this.enCurso === control) {
        this.enCurso = null;
        this.ocupado.set(false);
      }
      this.logger.track('ai_turn', { resultado, acciones: Math.min(acciones, MAX_ACCIONES), ms: Math.round(performance.now() - inicio) });
    }
  }

  /** "Detente" o cerrar el panel: no se ejecuta nada pendiente (CA-2.7). */
  detener(): void {
    this.enCurso?.abort();
    this.enCurso = null;
    this.ocupado.set(false);
    this.config.callar();
  }

  reiniciar(): void {
    this.detener();
    this.historial = [];
    this.modelo = undefined;
    this.lineas.set([]);
  }

  private anotar(linea: Linea): void {
    this.lineas.update((l) => [...l, linea]);
  }

  private hecho(accion: string, params?: Record<string, string>): void {
    this.anotar({ de: 'accion', clave: `asistente.accion.${accion}`, params });
  }

  private sistema(): string {
    // Sin parámetros ni códigos de pedido en la dirección.
    const pagina = this.router.url.split(/[?#]/)[0].replace(/^\/(pedido|cuenta\/pedidos)\/.*$/, '/$1');
    return instrucciones({ idioma: this.lang(), pagina, conSesion: !!this.session.usuario(), pagoPorVoz: this.config.pagoPorVoz() });
  }

  // ───────────── acciones ─────────────

  private productos(): readonly Producto[] {
    let lista: readonly Producto[] = [];
    this.catalog.todos().subscribe((p) => (lista = p)).unsubscribe();
    return lista;
  }

  private buscarSku(sku: unknown): Producto | undefined {
    return this.productos().find((p) => p.activo && p.sku === String(sku ?? '').trim().toUpperCase());
  }

  private soles(usd: number): number | undefined {
    const tc = this.currency.exchangeRate();
    return tc ? precioPenCentimos(usd, Number(tc.valor)) / 100 : undefined;
  }

  private resumen(p: Producto): Resultado {
    return { sku: p.sku, nombre: p.nombre, precio_soles: this.soles(p.precio_usd), precio_usd: p.precio_usd, stock: p.stock };
  }

  private carrito(): Resultado {
    const todos = this.productos();
    const lineas = this.cart.items().flatMap(({ sku, cantidad }) => {
      const p = todos.find((x) => x.sku === sku);
      return p ? [{ p, cantidad }] : [];
    });
    const sumar = (precio: (p: Producto) => number) => Math.round(lineas.reduce((s, l) => s + precio(l.p) * l.cantidad, 0) * 100) / 100;
    return {
      ok: true,
      productos: lineas.map(({ p, cantidad }) => ({ ...this.resumen(p), cantidad })),
      total_usd: sumar((p) => p.precio_usd),
      total_soles: this.currency.exchangeRate() ? sumar((p) => this.soles(p.precio_usd)!) : undefined,
    };
  }

  private async ejecutar(nombre: string, args: Record<string, unknown>): Promise<Resultado> {
    switch (nombre) {
      case 'buscar_productos': {
        const q = String(args['texto'] ?? '').trim().slice(0, 100);
        if (!q) return fallo('Falta el texto a buscar');
        await this.router.navigate(['/buscar'], { queryParams: { q } });
        let hallados: Producto[] = [];
        this.search.buscar(q).subscribe((r) => (hallados = [...(r.exacta ? [r.exacta] : []), ...r.resultados.map((x) => x.producto)])).unsubscribe();
        this.hecho('buscar', { q });
        return { ok: true, productos: hallados.filter((p) => p.activo).slice(0, MAX_RESULTADOS).map((p) => this.resumen(p)) };
      }
      case 'ver_producto': {
        const p = this.buscarSku(args['sku']);
        if (!p) return fallo('No hay un producto con ese SKU');
        await this.router.navigate(['/producto', p.sku]);
        this.hecho('ver', { nombre: p.nombre });
        return { ok: true, ...this.resumen(p), descripcion: p.descripcion, garantia_meses: p.garantia_meses, especificaciones: p.especificaciones };
      }
      case 'comprobar_espacio': {
        const pedidos = Array.isArray(args['skus']) ? args['skus'].map((s) => this.buscarSku(s)) : [];
        const medidas = pedidos.map((p) => (p ? medidasDe(p) : null));
        if (!medidas.length || medidas.some((m) => !m)) return fallo('Falta un producto o sus medidas');
        const [ancho, fondo, alto] = ['ancho_cm', 'fondo_cm', 'alto_cm'].map((k) => leerCm(String(args[k] ?? '')));
        if (typeof ancho !== 'number' || typeof fondo !== 'number' || alto === 'invalido') return fallo('Medidas del escritorio no válidas');
        const ajuste = cabeEnEscritorio({ ancho, fondo, alto }, combinar(medidas.map((m) => m!)));
        this.hecho(ajuste.cabe ? 'cabe' : 'noCabe');
        return { ok: true, cabe: ajuste.cabe, diferencias_cm: ajuste.lados };
      }
      case 'ver_carrito':
        await this.router.navigateByUrl('/carrito');
        this.hecho('carrito');
        return this.carrito();
      case 'agregar_al_carrito': {
        const p = this.buscarSku(args['sku']);
        const cantidad = Number(args['cantidad'] ?? 1);
        if (!p) return fallo('No hay un producto con ese SKU');
        if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 99) return fallo('Cantidad no válida');
        if (p.stock <= 0) return fallo('Producto agotado');
        const unidades = () => this.cart.items().find((l) => l.sku === p.sku)?.cantidad ?? 0;
        const antes = unidades();
        this.addToCart.agregar(p, cantidad, 'asistente');
        const agregadas = unidades() - antes;
        if (!agregadas) return fallo('Ya están en el carrito todas las unidades disponibles');
        this.hecho('agregar', { n: String(agregadas), nombre: p.nombre });
        return { ...this.carrito(), agregadas };
      }
      case 'quitar_del_carrito': {
        const p = this.buscarSku(args['sku']);
        const quitada = p ? this.cart.eliminar(p.sku) : null;
        if (!p || !quitada) return fallo('Ese producto no está en el carrito');
        this.toast.show('asistente.quitado', 'info', [{ clave: 'cart.undo', ejecutar: () => this.cart.restaurar(quitada) }]);
        this.hecho('quitar', { nombre: p.nombre });
        return this.carrito();
      }
      case 'ir_al_pago': {
        if (!this.cart.items().length) return fallo('El carrito está vacío');
        if (!this.puente.actual) await this.router.navigateByUrl('/checkout'); // sin sesión, el guard lleva a iniciarla
        if (!this.session.usuario()) return fallo('El cliente debe iniciar sesión con teclado o tacto y volver a pedirlo');
        const c = await this.puente.esperar();
        if (!c) return fallo('No se pudo abrir el pago; revisa el carrito');
        this.hecho('pago');
        return { ok: true, paso: c.paso() === 0 ? 'envio' : 'revision_y_pago' };
      }
      case 'continuar_envio': {
        const c = this.puente.actual ? await this.puente.esperar() : null;
        if (!c) return fallo('Primero hay que ir al pago');
        if (c.paso() === 0) c.continuar();
        if (c.paso() !== 1) return fallo('Faltan datos de envío o DNI: el cliente debe completarlos en el formulario');
        this.hecho('envio');
        return { ok: true, total: c.total() };
      }
      case 'elegir_yape': {
        const c = this.puente.actual;
        if (!c || c.paso() !== 1) return fallo('Primero hay que llegar a la revisión del pedido');
        c.elegirYape();
        this.hecho('yape');
        return { ok: true, total: c.total() };
      }
      default:
        return nombre === 'abrir_armador' || nombre.startsWith('armador_') ? this.armadorAccion(nombre, args) : fallo('Acción no disponible');
    }
  }

  // ───────────── "Arma tu PC" ─────────────

  private paso(valor: unknown): PasoId | null {
    return PASOS.find((p) => p.id === valor)?.id ?? null;
  }

  /** Las piezas de un paso que se pueden elegir ahora: compatibles con lo ya elegido y con stock, de la más barata a la más cara. */
  private opciones(paso: PasoId): Resultado[] {
    const tc = this.armador.tc();
    return candidatas(paso, this.armador.armado(), this.armador.ctx())
      .filter((c) => c.evaluacion.compatible && c.producto.stock > 0)
      .slice(0, MAX_OPCIONES)
      .map(({ producto: p, evaluacion }) => ({
        sku: p.sku, nombre: p.nombre, precio: precioCentimos(p, tc) / 100, stock: p.stock,
        ...Object.fromEntries(defDePaso(paso).specs.filter((k) => p.especificaciones[k] !== undefined).map((k) => [k, p.especificaciones[k]])),
        ...(evaluacion.sinDatos && { aviso: 'No se pudo verificar toda la compatibilidad' }),
      }));
  }

  private estadoArmador(): Resultado {
    const a = this.armador.armado();
    const ctx = this.armador.ctx();
    const e = this.armador.estado();
    const tc = this.armador.tc();
    const actual = a.pasoActual === 'resumen' ? null : this.paso(a.pasoActual);
    return {
      ok: true,
      moneda: tc ? 'PEN' : 'USD',
      piezas: PASOS.map((d) => {
        const p = pieza(a, d.id, ctx);
        return { paso: d.id, estado: a.piezas[d.id] === OMITIDO ? 'omitido' : p ? 'elegida' : 'pendiente', obligatorio: obligatorio(d.id, a, ctx).obligatorio, ...(p && { sku: p.sku, nombre: p.nombre, precio: precioCentimos(p, tc) / 100 }) };
      }),
      faltan: e.faltantes,
      conflictos: e.conflictos.map((c) => ({ paso: c.afectado, motivo: this.motivos.texto(c.motivo) })),
      total: e.totalCentimos / 100,
      presupuesto: a.presupuestoCentimos === null ? null : a.presupuestoCentimos / 100,
      restante: e.restanteCentimos === null ? null : e.restanteCentimos / 100,
      completo: e.completo,
      ...(actual && { siguiente_paso: actual, opciones_del_siguiente_paso: this.opciones(actual) }),
    };
  }

  /** Todas las acciones del armador abren la página primero: así la persona ve lo que hace la IA. */
  private async armadorAccion(nombre: string, args: Record<string, unknown>): Promise<Resultado> {
    if (!this.router.url.startsWith('/armador')) await this.router.navigateByUrl('/armador');
    const a = this.armador;
    a.refrescar();
    const paso = this.paso(args['paso']);
    switch (nombre) {
      case 'abrir_armador':
        this.hecho('armador');
        return this.estadoArmador();
      case 'armador_opciones':
        if (!paso) return fallo('Paso no válido');
        a.irA(paso);
        return { ok: true, paso, obligatorio: obligatorio(paso, a.armado(), a.ctx()).obligatorio, opciones: this.opciones(paso) };
      case 'armador_elegir': {
        if (!paso) return fallo('Paso no válido');
        const c = candidatas(paso, a.armado(), a.ctx()).find((x) => x.producto.sku === String(args['sku'] ?? '').trim().toUpperCase());
        if (!c) return fallo('Ese SKU no es una opción de este paso');
        if (!c.evaluacion.compatible) return fallo(`No es compatible: ${c.evaluacion.motivos.map((m) => this.motivos.texto(m)).join('; ')}`);
        if (c.producto.stock <= 0) return fallo('Está agotado');
        a.irA(paso);
        a.elegir(paso, c.producto.sku);
        this.hecho('armadorElegir', { nombre: c.producto.nombre });
        return this.estadoArmador();
      }
      case 'armador_omitir':
        if (!paso) return fallo('Paso no válido');
        if (obligatorio(paso, a.armado(), a.ctx()).obligatorio) return fallo('Ese paso es obligatorio');
        a.omitir(paso);
        this.hecho('armadorOmitir', { paso: this.transloco.translate(`builder.step.${paso}`) });
        return this.estadoArmador();
      case 'armador_presupuesto': {
        const soles = Number(args['soles']);
        if (!a.tc()) return fallo('El presupuesto se fija en soles y ahora no hay tipo de cambio');
        if (!Number.isFinite(soles) || soles <= 0 || soles > 1_000_000) return fallo('Presupuesto no válido');
        a.fijarPresupuesto(Math.round(soles * 100));
        this.hecho('armadorPresupuesto', { monto: String(soles) });
        return this.estadoArmador();
      }
      case 'armador_agregar_al_carrito':
        if (!a.estado().completo) return { ok: false, motivo: 'El armado no está completo', faltan: a.estado().faltantes };
        a.enviarAlCarrito();
        this.hecho('armadorCarrito');
        return this.carrito();
      default:
        return fallo('Acción no disponible');
    }
  }
}
