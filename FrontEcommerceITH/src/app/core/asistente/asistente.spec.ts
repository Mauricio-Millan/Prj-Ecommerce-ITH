import { provideHttpClient } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTransloco } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { GTM_ID_TOKEN } from '../analytics/analytics';
import { CartApi } from '../cart/cart.api';
import { CatalogApi } from '../catalog/catalog.api';
import { CurrencyService } from '../currency/currency.service';
import { InteractionLogger } from '../telemetry/interaction-logger';
import { interpretarComando } from '../voice/voice.logic';
import { AsistenteConfig } from './asistente.config';
import { digitosDictados, esFinConversacion, interpretarPago, tieneSecuenciaDeDigitos, vaAlAsistente } from './asistente.logic';
import { AsistenteService, MAX_ACCIONES } from './asistente.service';
import { CheckoutAsistido, CheckoutPuente, ResultadoVozPago } from './checkout-puente';
import { Contenido, ErrorIa, GeminiApi } from './gemini.api';
import { AvisoPago, PagoVozService } from './pago-voz.service';

const providers = [
  provideZonelessChangeDetection(),
  provideRouter([{ path: '**', children: [] }]),
  provideHttpClient(),
  provideTransloco({ config: { availableLangs: ['es-PE'], defaultLang: 'es-PE' } }),
  { provide: GTM_ID_TOKEN, useValue: '' },
];

describe('asistente.logic (spec 022)', () => {
  it('lee dígitos dictados y rechaza frases que dicen otra cosa', () => {
    expect(digitosDictados('uno dos tres cuatro cinco seis')).toBe('123456');
    expect(digitosDictados('código 123 456')).toBe('123456');
    expect(digitosDictados('mi celular es 987-654-321')).toBe('987654321');
    expect(digitosDictados('quiero dos monitores')).toBeNull();
    expect(digitosDictados('confirmar')).toBeNull();
  });

  it('CA-3.4: 6 dígitos seguidos no salen hacia la IA; medidas y precios sí', () => {
    for (const f of ['mi código es 123456', 'uno dos tres cuatro cinco seis', 'tarjeta 4242 4242 4242 4242', 'dni 7 0 1 2 3 4 5 6']) {
      expect(tieneSecuenciaDeDigitos(f)).withContext(f).toBeTrue();
    }
    for (const f of ['un monitor de 34 pulgadas para un escritorio de 100 por 60', 'agrega 2', 'una memoria ddr4 de 16 gb a 3200']) {
      expect(tieneSecuenciaDeDigitos(f)).withContext(f).toBeFalse();
    }
  });

  it('CA-4.4: solo la frase exacta confirma', () => {
    expect(interpretarPago('Confirmar pago.').tipo).toBe('confirmar');
    for (const f of ['sí', 'confirmar', 'no confirmar pago', 'quiero confirmar el pago luego', 'ok paga']) expect(interpretarPago(f).tipo).withContext(f).toBe('otra');
    expect(interpretarPago('cancelar').tipo).toBe('cancelar');
    expect(interpretarPago('pagar con Yape').tipo).toBe('iniciar');
    expect(interpretarPago('9 8 7 6 5 4 3 2 1')).toEqual({ tipo: 'celular', valor: '987654321' });
  });

  it('CA-2.1: los comandos conocidos son locales; el resto va al asistente', () => {
    for (const f of ['carrito', 'modo oscuro', 'volver', 'buscar memoria ram']) expect(vaAlAsistente(interpretarComando(f))).withContext(f).toBeFalse();
    for (const f of ['quiero un monitor para mi escritorio', 'pagar', 'buscar un monitor que entre en mi escritorio']) {
      expect(vaAlAsistente(interpretarComando(f))).withContext(f).toBeTrue();
    }
  });
});

describe('conversación (spec 022, HU-7)', () => {
  it('las frases de cierre terminan la conversación y una petición normal no', () => {
    for (const f of ['terminar conversación', 'Fin de la conversación.', 'detente', 'adiós', 'stop']) expect(esFinConversacion(f)).withContext(f).toBeTrue();
    for (const f of ['quiero un monitor', 'agrega al carrito', 'sí', 'confirmar pago']) expect(esFinConversacion(f)).withContext(f).toBeFalse();
  });
});

describe('PagoVozService (spec 022, HU-4)', () => {
  let pago: PagoVozService;
  let avisos: AvisoPago[];
  let pagos: number;
  let total: string;
  let resultado: ResultadoVozPago;
  let checkout: CheckoutAsistido;

  const decir = (t: string) => pago.manejar(t, (a) => avisos.push(a));
  const ultimo = () => avisos[avisos.length - 1]?.clave;

  beforeEach(() => {
    localStorage.clear();
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date(2026, 0, 1));
    TestBed.configureTestingModule({ providers });
    avisos = [];
    pagos = 0;
    total = 'S/ 100.00';
    resultado = 'aprobado';
    let codigo = '';
    let celular = '987654321';
    checkout = {
      paso: () => 1, listo: () => true, continuar: () => undefined, elegirYape: () => undefined, total: () => total,
      celular: () => celular, celularValido: () => /^9\d{8}$/.test(celular), codigoValido: () => /^\d{6}$/.test(codigo),
      fijarCelular: (v) => (celular = v), fijarCodigo: (v) => (codigo = v),
      pagarConYape: () => {
        pagos++;
        return Promise.resolve(resultado);
      },
    };
    TestBed.inject(CheckoutPuente).actual = checkout;
    TestBed.inject(AsistenteConfig).fijarPagoPorVoz(true);
    pago = TestBed.inject(PagoVozService);
  });
  afterEach(() => {
    jasmine.clock().uninstall();
    localStorage.clear();
  });

  it('CA-4.7: con el interruptor apagado no atiende nada', () => {
    TestBed.inject(AsistenteConfig).fijarPagoPorVoz(false);
    expect(decir('pagar con yape')).toBeFalse();
    expect(decir('confirmar pago')).toBeFalse();
    expect(pagos).toBe(0);
  });

  it('paga una sola vez, y solo tras el resumen y la frase exacta', async () => {
    expect(decir('confirmar pago')).toBeFalse(); // sin resumen no hay nada que confirmar
    decir('pagar con yape');
    decir('confirmar pago');
    expect(pagos).toBe(0);
    decir('uno dos tres cuatro cinco seis');
    expect(ultimo()).toBe('asistente.pago.confirmar');
    expect(avisos[avisos.length - 1].params).toEqual({ monto: 'S/ 100.00', celular: '•••••• 321' });
    decir('sí paga');
    expect(pagos).toBe(0);
    expect(ultimo()).toBe('asistente.pago.noPagado');
    decir('confirmar pago');
    decir('confirmar pago'); // mientras procesa
    expect(pagos).toBe(1);
    await Promise.resolve();
    expect(ultimo()).toBe('asistente.pago.aprobado');
    expect(pago.fase()).toBe('inactivo');
  });

  it('si venció el resumen o cambió el monto, vuelve a pedir la confirmación sin pagar', () => {
    decir('pagar con yape');
    decir('123456');
    jasmine.clock().mockDate(new Date(2026, 0, 1, 0, 1, 1));
    decir('confirmar pago');
    expect(pagos).toBe(0);
    expect(ultimo()).toBe('asistente.pago.confirmar');
    total = 'S/ 200.00';
    decir('confirmar pago');
    expect(pagos).toBe(0);
    expect(avisos[avisos.length - 1].params!['monto']).toBe('S/ 200.00');
    decir('confirmar pago');
    expect(pagos).toBe(1);
  });

  it('cancelar no paga; salir del checkout anula lo dictado', () => {
    decir('pagar con yape');
    decir('123456');
    decir('cancelar');
    expect(decir('confirmar pago')).toBeFalse();
    decir('pagar con yape');
    decir('123456');
    TestBed.inject(CheckoutPuente).actual = { ...checkout };
    expect(decir('confirmar pago')).toBeFalse();
    expect(pagos).toBe(0);
  });

  it('CA-4.5 y 6.1: tras un rechazo pide otro código y la telemetría no lleva dígitos ni montos', async () => {
    const track = spyOn(TestBed.inject(InteractionLogger), 'track');
    resultado = 'rechazado';
    decir('pagar con yape');
    decir('000000');
    decir('confirmar pago');
    await Promise.resolve();
    expect(pago.fase()).toBe('codigo');
    const enviado = JSON.stringify(track.calls.allArgs());
    expect(enviado).toContain('rechazado');
    expect(enviado).not.toMatch(/000000|987654321|S\//);
  });
});

describe('GeminiApi (spec 022)', () => {
  const pedir = () => new GeminiApi().generar('clave-secreta', 'sistema', [], [], new AbortController().signal);
  const responder = (cuerpo: unknown, status = 200) => spyOn(window, 'fetch').and.resolveTo(new Response(JSON.stringify(cuerpo), { status }));

  it('la clave va en la cabecera, nunca en la dirección, y devuelve el contenido intacto', async () => {
    const contenido = { role: 'model', parts: [{ functionCall: { id: 'a1', name: 'ver_carrito' }, thoughtSignature: 'firma' }] };
    const espia = responder({ candidates: [{ content: contenido }] });
    expect((await pedir()).contenido).toEqual(contenido as Contenido);
    const [url, opciones] = espia.calls.mostRecent().args as [string, RequestInit];
    expect(url).not.toContain('clave-secreta');
    expect((opciones.headers as Record<string, string>)['x-goog-api-key']).toBe('clave-secreta');
  });

  it('CA-5.1: distingue clave inválida, límite, red y respuesta vacía', async () => {
    const espia = responder({ error: { details: [{ reason: 'API_KEY_INVALID' }] } }, 400);
    await expectAsync(pedir()).toBeRejectedWith(new ErrorIa('clave'));
    espia.and.resolveTo(new Response('{}', { status: 429 }));
    await expectAsync(pedir()).toBeRejectedWith(new ErrorIa('limite'));
    espia.and.rejectWith(new TypeError('sin red'));
    await expectAsync(pedir()).toBeRejectedWith(new ErrorIa('red'));
    espia.and.resolveTo(new Response('{}', { status: 200 }));
    await expectAsync(pedir()).toBeRejectedWith(new ErrorIa('general'));
  });
});

describe('GeminiApi: servicio saturado y cambio de modelo (spec 022)', () => {
  const OK = { candidates: [{ content: { role: 'model', parts: [{ text: 'hola' }] } }] };
  const api = () => Object.assign(new GeminiApi(), { esperaMs: 0 });
  const generar = (g: GeminiApi, modelos?: string[], previo?: string, historial: Contenido[] = []) => g.generar('k', 's', historial, [], new AbortController().signal, modelos, previo);
  /** Responde en orden; una respuesta nueva por llamada porque un cuerpo solo se lee una vez. */
  const guion = (respuestas: (() => Response)[]) => {
    const urls: string[] = [];
    const cuerpos: string[] = [];
    spyOn(window, 'fetch').and.callFake((url: RequestInfo | URL, op?: RequestInit) => {
      urls.push(String(url).split('/models/')[1].split(':')[0]);
      cuerpos.push(String(op?.body));
      return Promise.resolve(respuestas[Math.min(urls.length, respuestas.length) - 1]());
    });
    return { urls, cuerpos };
  };
  const saturado = () => new Response(JSON.stringify({ error: { message: 'The model is overloaded.' } }), { status: 503 });

  it('503: reintenta el mismo modelo y luego pasa al siguiente', async () => {
    const llamadas = guion([saturado, saturado, () => new Response(JSON.stringify(OK))]);
    const r = await generar(api());
    expect(llamadas.urls).toEqual(['gemini-3.8-flash', 'gemini-3.8-flash', 'gemini-3.6-flash']);
    expect(r.modelo).toBe('gemini-3.6-flash');
  });

  it('503 en todos los modelos: error "ocupado" con el detalle de Google', async () => {
    const llamadas = guion([saturado]);
    const error = await generar(api()).catch((e: ErrorIa) => e);
    expect(error).toBeInstanceOf(ErrorIa);
    expect((error as ErrorIa).tipo).toBe('ocupado');
    expect((error as ErrorIa).detalle).toContain('HTTP 503');
    expect((error as ErrorIa).detalle).toContain('overloaded');
    expect(llamadas.urls.length).toBe(6);
  });

  it('sin cupo (429) pasa directo al siguiente modelo, sin reintentar el mismo', async () => {
    const llamadas = guion([() => new Response('{}', { status: 429 }), () => new Response(JSON.stringify(OK))]);
    await generar(api());
    expect(llamadas.urls).toEqual(['gemini-3.8-flash', 'gemini-3.6-flash']);
  });

  it('una clave inválida no prueba otros modelos', async () => {
    const llamadas = guion([() => new Response('{}', { status: 403 })]);
    await expectAsync(generar(api())).toBeRejectedWith(new ErrorIa('clave'));
    expect(llamadas.urls.length).toBe(1);
  });

  it('al cambiar de modelo se quitan las firmas de razonamiento del historial', async () => {
    const historial: Contenido[] = [{ role: 'model', parts: [{ functionCall: { name: 'ver_carrito' }, thoughtSignature: 'firma-de-otro-modelo' }] }];
    const llamadas = guion([() => new Response(JSON.stringify(OK))]);
    await generar(api(), ['gemini-3.6-flash'], 'gemini-3.8-flash', historial);
    expect(llamadas.cuerpos[0]).not.toContain('firma-de-otro-modelo');
  });
});

describe('AsistenteService (spec 022, HU-2 y HU-3)', () => {
  let asistente: AsistenteService;
  let cart: CartApi;
  let pedidos: Contenido[][];
  let guion: Contenido[];

  const llama = (name: string, args: Record<string, unknown> = {}, id = 'c1'): Contenido => ({ role: 'model', parts: [{ functionCall: { id, name, args }, thoughtSignature: 'f' }] });
  const dice = (text: string): Contenido => ({ role: 'model', parts: [{ text }] });
  const respuestaDe = (turno: number) => pedidos[turno][pedidos[turno].length - 1].parts[0].functionResponse!;

  beforeEach(async () => {
    localStorage.clear();
    pedidos = [];
    guion = [];
    const gemini: Pick<GeminiApi, 'generar'> = {
      generar: (_c, _s, contenidos) => {
        pedidos.push(structuredClone([...contenidos]));
        return Promise.resolve({ contenido: guion.shift() ?? dice('Listo'), modelo: 'm1' });
      },
    };
    TestBed.configureTestingModule({ providers: [...providers, { provide: GeminiApi, useValue: gemini }] });
    await firstValueFrom(TestBed.inject(CatalogApi).precargar());
    const config = TestBed.inject(AsistenteConfig);
    config.guardarClave('clave-secreta');
    config.aceptar();
    asistente = TestBed.inject(AsistenteService);
    cart = TestBed.inject(CartApi);
  });
  afterEach(() => localStorage.clear());

  it('ejecuta la acción, devuelve su resultado con el mismo id y conserva el turno del modelo', async () => {
    const track = spyOn(TestBed.inject(InteractionLogger), 'track');
    guion = [llama('agregar_al_carrito', { sku: 'MON-SAM-S5-34', cantidad: 2 }, 'abc'), dice('Agregué dos monitores.')];
    await asistente.enviar('agrega dos monitores samsung');
    expect(cart.items()).toEqual([{ sku: 'MON-SAM-S5-34', cantidad: 2 }]);
    expect(respuestaDe(1)).toEqual(jasmine.objectContaining({ id: 'abc', name: 'agregar_al_carrito', response: jasmine.objectContaining({ agregadas: 2 }) }));
    expect(pedidos[1][1].parts[0].thoughtSignature).toBe('f');
    expect(asistente.lineas().map((l) => l.de)).toEqual(['persona', 'accion', 'asistente']);
    expect(JSON.stringify(track.calls.allArgs())).not.toMatch(/clave-secreta|monitores/);
  });

  it('CA-2.4: valida los argumentos y no existe una acción para pagar', async () => {
    guion = [llama('agregar_al_carrito', { sku: 'NO-EXISTE' }), llama('agregar_al_carrito', { sku: 'MON-SAM-S5-34', cantidad: -3 }), llama('pagar')];
    await asistente.enviar('haz cosas raras');
    expect(cart.items()).toEqual([]);
    for (const turno of [1, 2, 3]) expect(respuestaDe(turno).response['ok']).withContext(`turno ${turno}`).toBeFalse();
  });

  it('comprueba el espacio con las medidas de la ficha', async () => {
    guion = [llama('comprobar_espacio', { skus: ['MON-SAM-S5-34', 'CASE-4000D'], ancho_cm: 100, fondo_cm: 60 })];
    await asistente.enviar('caben los dos');
    expect(respuestaDe(1).response['cabe']).toBeFalse();
  });

  it('CA-3.1 y 3.3: sin sesión no avanza al pago y no envía datos personales', async () => {
    cart.agregar('MON-SAM-S5-34', 1, 5);
    guion = [llama('ir_al_pago')];
    await asistente.enviar('quiero pagar');
    expect(respuestaDe(1).response['ok']).toBeFalse();
    expect(String(respuestaDe(1).response['motivo'])).toContain('iniciar sesión');
  });

  it('CA-3.4: una frase con un código no se envía', async () => {
    await asistente.enviar('mi código es 123456');
    expect(pedidos.length).toBe(0);
    expect(asistente.lineas()[0].clave).toBe('asistente.digitos');
  });

  it('CA-5.2: se detiene tras demasiadas acciones', async () => {
    guion = Array.from({ length: MAX_ACCIONES + 3 }, () => llama('ver_carrito'));
    await asistente.enviar('mira el carrito muchas veces');
    expect(pedidos.length).toBe(MAX_ACCIONES + 1);
    expect(asistente.lineas().at(-1)!.clave).toBe('asistente.demasiadas');
    expect(asistente.ocupado()).toBeFalse();
  });

  it('CA-2.7: "detente" impide la acción pendiente', async () => {
    guion = [llama('agregar_al_carrito', { sku: 'MON-SAM-S5-34' })];
    const turno = asistente.enviar('agrega el monitor');
    asistente.detener();
    await turno;
    expect(cart.items()).toEqual([]);
    expect(asistente.ocupado()).toBeFalse();
  });

  describe('"Arma tu PC" (HU-8)', () => {
    type Opcion = { sku: string; precio: number };
    const ultima = () => {
      const p = pedidos[pedidos.length - 1];
      return p[p.length - 1].parts[0].functionResponse!.response;
    };
    const turno = async (...pasos: Contenido[]) => {
      guion = [...pasos, dice('Listo')];
      await asistente.enviar('arma una pc');
      return ultima();
    };

    it('abre el armador y ofrece solo piezas compatibles y con stock, de la más barata a la más cara', async () => {
      const r = await turno(llama('abrir_armador'));
      expect(r['siguiente_paso']).toBe('cpu');
      const opciones = r['opciones_del_siguiente_paso'] as Opcion[];
      expect(opciones.length).toBeGreaterThan(0);
      expect(opciones.map((o) => o.precio)).toEqual([...opciones.map((o) => o.precio)].sort((a, b) => a - b));
    });

    it('rechaza lo que no es una opción, un paso inválido y omitir un paso obligatorio', async () => {
      await turno(llama('abrir_armador'));
      expect((await turno(llama('armador_elegir', { paso: 'cpu', sku: 'NO-EXISTE' })))['ok']).toBeFalse();
      expect((await turno(llama('armador_elegir', { paso: 'volante', sku: 'X' })))['ok']).toBeFalse();
      expect((await turno(llama('armador_omitir', { paso: 'placa' })))['ok']).toBeFalse();
      expect((await turno(llama('armador_agregar_al_carrito')))['ok']).toBeFalse();
      expect(cart.items()).toEqual([]);
    });

    it('fija el presupuesto en soles y rechaza valores no válidos', async () => {
      await firstValueFrom(TestBed.inject(CurrencyService).init());
      expect((await turno(llama('armador_presupuesto', { soles: -5 })))['ok']).toBeFalse();
      const r = await turno(llama('armador_presupuesto', { soles: 3375 }));
      expect(r['presupuesto']).toBe(3375);
    });

    it('arma una PC completa solo con las acciones de la IA y la agrega al carrito', async () => {
      let r = await turno(llama('abrir_armador'));
      for (let i = 0; i < 8; i++) {
        const paso = r['siguiente_paso'] as string | undefined;
        expect(paso).withContext(`paso ${i + 1}`).toBeDefined();
        const opciones = r['opciones_del_siguiente_paso'] as Opcion[];
        expect(opciones.length).withContext(`opciones de ${paso}`).toBeGreaterThan(0);
        r = await turno(llama('armador_elegir', { paso, sku: opciones[0].sku }));
        expect(r['ok']).withContext(`elegir en ${paso}`).toBeTrue();
      }
      expect(r['completo']).toBeTrue();
      expect(r['conflictos']).toEqual([]);
      const piezas = (r['piezas'] as { sku: string }[]).map((p) => p.sku);
      const agregado = await turno(llama('armador_agregar_al_carrito'));
      expect(agregado['ok']).toBeTrue();
      expect(cart.items().map((l) => l.sku).sort()).toEqual([...piezas].sort());
    });
  });

  it('sin aceptar el aviso no se envía nada', async () => {
    TestBed.inject(AsistenteConfig).borrarClave();
    await asistente.enviar('hola');
    expect(pedidos.length).toBe(0);
  });
});
