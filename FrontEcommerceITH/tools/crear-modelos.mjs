// Genera los modelos 3D de la spec 021 a partir de las medidas del catálogo semilla. Uso: node tools/crear-modelos.mjs
// Cada producto con `modelo_3d` se escribe como un .glb en METROS, apoyado en el suelo (y = 0), centrado y mirando a +Z.
// Las medidas exteriores son las de la ficha; los detalles son ilustrativos. Si cambian las medidas, hay que volver a ejecutarlo.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));
const catalogo = JSON.parse(fs.readFileSync(PUBLIC + 'data/seed/catalogo.json', 'utf8'));

/** Color lineal RGB, metalizado, rugosidad y opacidad. */
const MATERIALES = {
  cuerpo: [[0.018, 0.018, 0.021], 0.4, 0.45],
  panel: [[0.035, 0.035, 0.04], 0.3, 0.5],
  malla: [[0.07, 0.07, 0.077], 0.6, 0.4],
  hueco: [[0.002, 0.002, 0.003], 0, 0.95],
  interior: [[0.05, 0.05, 0.056], 0.5, 0.55],
  aspas: [[0.14, 0.14, 0.15], 0.2, 0.5],
  metal: [[0.45, 0.45, 0.47], 0.9, 0.3],
  vidrio: [[0.03, 0.045, 0.06], 0, 0.05, 0.28],
};

/** Foto de la ficha usada como cara delantera del monitor, y el rectángulo (en píxeles de 800 × 800) que ocupa el equipo sin base. */
const FOTO_MONITOR = { archivo: 'images/productos/mon-s5-34-1.jpg', lado: 800, x0: 35, y0: 194, x1: 765, y1: 517 };

/** Sólido convexo: un polígono extruido a lo largo de un eje. Puntos en (x,y) para 'z', (x,z) para 'y' y (z,y) para 'x'. */
function prisma(material, eje, puntos, desde, hasta) {
  const en3d = ([u, v], w) => (eje === 'z' ? [u, v, w] : eje === 'y' ? [u, w, v] : [w, v, u]);
  const a = puntos.map((p) => en3d(p, desde));
  const b = puntos.map((p) => en3d(p, hasta));
  const lados = puntos.map((_, i) => [a[i], a[(i + 1) % a.length], b[(i + 1) % a.length], b[i]]);
  return { material, caras: [a, b, ...lados] };
}

const rect = (u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
/** Bloque definido por sus dos esquinas, en milímetros. */
const bloque = (material, [x0, y0, z0], [x1, y1, z1]) => prisma(material, 'z', rect(x0, y0, x1, y1), z0, z1);
const polar = (u, v, r, t) => [u + r * Math.cos(t), v + r * Math.sin(t)];
const disco = (material, eje, [u, v], r, desde, hasta) =>
  prisma(material, eje, Array.from({ length: 24 }, (_, i) => polar(u, v, r, (i * Math.PI) / 12)), desde, hasta);

/** Ventilador mirando a ±Z: marco redondo, siete aspas y centro. */
function ventilador(x, y, z0, z1) {
  const anillo = Array.from({ length: 24 }, (_, i) => {
    const [t0, t1] = [(i * Math.PI) / 12, ((i + 1) * Math.PI) / 12];
    return prisma('malla', 'z', [polar(x, y, 52, t0), polar(x, y, 60, t0), polar(x, y, 60, t1), polar(x, y, 52, t1)], z0, z1);
  });
  const aspas = Array.from({ length: 7 }, (_, i) => {
    const t = (i * 2 * Math.PI) / 7;
    return prisma('aspas', 'z', [polar(x, y, 17, t), polar(x, y, 50, t + 0.15), polar(x, y, 50, t + 0.65), polar(x, y, 17, t + 0.5)], z0 + 6, z0 + 9);
  });
  return [...anillo, ...aspas, disco('interior', 'z', [x, y], 19, z0 + 3, z1 - 2)];
}

const serie = (n, f) => Array.from({ length: n }, (_, i) => f(i));

/** Case ATX: panel de vidrio a la izquierda (mirando el frente), frente de rejilla e interior vacío con dos ventiladores. */
function caseAtx({ ancho_mm: a, alto_mm: h, fondo_mm: d }) {
  const x = a / 2;
  const z = d / 2;
  const pie = 18;
  const frente = z - 21; // donde termina el chasis y empieza el panel delantero
  return [
    ...[-x + 8, x - 40].flatMap((px) => [-z + 20, z - 65].map((pz) => bloque('panel', [px, 0, pz], [px + 32, pie, pz + 45]))),
    // Chasis
    bloque('cuerpo', [-x, pie, -z + 1], [x, pie + 6, frente]),
    bloque('cuerpo', [-x, h - 8, -z + 1], [x, h - 2, frente]),
    bloque('cuerpo', [x - 4, pie + 6, -z + 4.5], [x, h - 8, frente]),
    bloque('cuerpo', [-x, pie + 6, -z + 1], [x, h - 8, -z + 4.5]),
    // Panel trasero: puertos, ventilador, siete ranuras y hueco de la fuente
    bloque('metal', [8, h - 170, -z], [52, h - 30, -z + 1]),
    disco('interior', 'z', [-45, h - 96], 56, -z, -z + 1),
    ...serie(7, (i) => bloque('malla', [-80, h - 190 - i * 22, -z], [55, h - 176 - i * 22, -z + 1])),
    bloque('interior', [-75, pie + 14, -z], [75, pie + 96, -z + 1]),
    // Techo: rejilla y botones junto al frente
    ...serie(15, (i) => bloque('malla', [-80 + i * 11, h - 2, -z + 45], [-75 + i * 11, h, frente - 80])),
    disco('metal', 'y', [-62, frente - 28], 8, h - 2, h),
    ...serie(2, (i) => bloque('hueco', [-35 + i * 24, h - 2, frente - 32], [-20 + i * 24, h - 1, frente - 24])),
    bloque('hueco', [20, h - 2, frente - 34], [31, h - 1, frente - 22]),
    disco('hueco', 'y', [52, frente - 28], 4, h - 2, h - 1),
    // Frente: fondo oscuro, marco y rejilla
    bloque('hueco', [-x, pie, frente], [x, h, frente + 3]),
    bloque('cuerpo', [-x, pie, frente + 3], [-x + 13, h, z]),
    bloque('cuerpo', [x - 13, pie, frente + 3], [x, h, z]),
    bloque('cuerpo', [-x + 13, h - 22, frente + 3], [x - 13, h, z]),
    bloque('cuerpo', [-x + 13, pie, frente + 3], [x - 13, pie + 34, z]),
    ...serie(48, (i) => bloque('malla', [-x + 13, pie + 36 + i * 8, z - 3], [x - 13, pie + 39 + i * 8, z - 1])),
    ...serie(7, (i) => bloque('panel', [-x + 36 + i * 26, pie + 34, z - 7], [-x + 39 + i * 26, h - 22, z - 3.5])),
    bloque('metal', [-18, pie + 14, z - 0.5], [18, pie + 20, z]),
    // Ventana lateral de vidrio templado con su marco y dos tornillos
    bloque('cuerpo', [-x + 1, pie + 6, -z + 4.5], [-x + 5, pie + 24, frente]),
    bloque('cuerpo', [-x + 1, h - 22, -z + 4.5], [-x + 5, h - 8, frente]),
    bloque('cuerpo', [-x + 1, pie + 24, -z + 4.5], [-x + 5, h - 22, -z + 24]),
    bloque('vidrio', [-x + 2, pie + 24, -z + 24], [-x + 3.5, h - 22, frente]),
    ...[pie + 70, h - 70].map((y) => disco('metal', 'x', [-z + 14, y], 6, -x, -x + 1)),
    // Interior: cubierta de la fuente, bandeja de la placa con pasacables y soportes, ventiladores incluidos
    bloque('interior', [-x + 6, pie + 6, -z + 5], [x - 5, pie + 118, z - 85]),
    ...serie(6, (i) => bloque('hueco', [-x + 5.2, pie + 40, -z + 70 + i * 22], [-x + 6, pie + 92, -z + 80 + i * 22])),
    bloque('interior', [x - 55, pie + 118, -z + 5], [x - 51, h - 8, z - 130]),
    ...serie(3, (i) => bloque('hueco', [x - 56, pie + 160 + i * 85, z - 165], [x - 55, pie + 215 + i * 85, z - 145])),
    ...[-z + 40, -z + 130, -z + 220].flatMap((sz) => [pie + 160, pie + 290, h - 55].map((sy) => disco('metal', 'x', [sz, sy], 3, x - 59, x - 55))),
    ...ventilador(-45, h - 96, -z + 5, -z + 30),
    ...ventilador(-20, h - 150, frente - 26, frente - 1),
  ];
}

/** Monitor: panel delgado con la foto al frente, caja trasera, cuello y base en Y. El ancho de la base (475 mm) está estimado de la foto. */
function monitor({ ancho_mm: a, alto_mm: h, fondo_mm: f, alto_sin_base_mm: hp, fondo_sin_base_mm: fp }) {
  const abajo = h - hp; // borde inferior de la pantalla
  const frente = f / 2 - 60; // la pantalla queda algo detrás del borde delantero de la base
  const atras = frente - fp;
  const { lado, x0, y0, x1, y1 } = FOTO_MONITOR;
  const [u0, v0, u1, v1] = [x0, y0, x1, y1].map((p) => p / lado);
  const base = 237.5;
  return [
    bloque('cuerpo', [-a / 2, abajo, frente - 13], [a / 2, h, frente - 0.5]),
    {
      material: 'foto',
      caras: [[[-a / 2, abajo, frente], [a / 2, abajo, frente], [a / 2, h, frente], [-a / 2, h, frente]]],
      uv: [[u0, v1], [u1, v1], [u1, v0], [u0, v0]],
    },
    prisma('panel', 'x', [[frente - 13, abajo + 12], [frente - 13, h - 55], [atras, h - 105], [atras, abajo + 35]], -a * 0.33, a * 0.33),
    ...serie(10, (i) => bloque('hueco', [-135 + i * 30, abajo + 45, atras - 0.5], [-115 + i * 30, abajo + 51, atras])),
    // Cuello y su anclaje
    disco('panel', 'z', [0, abajo + 125], 38, atras - 8, atras),
    prisma('cuerpo', 'y', [[-17, atras - 22], [17, atras - 22], [20, atras - 8], [-20, atras - 8]], 9, abajo + 140),
    // Base: dos brazos hacia delante y un apoyo trasero
    disco('cuerpo', 'y', [0, atras - 15], 27, 0, 14),
    ...[-1, 1].map((s) => prisma('cuerpo', 'y', [[0, atras - 40], [s * base, f / 2 - 16], [s * base, f / 2], [0, atras + 6]], 0, 9)),
    prisma('cuerpo', 'y', [[-20, atras - 15], [20, atras - 15], [11, -f / 2], [-11, -f / 2]], 0, 9),
  ];
}

const resta = (p, q) => p.map((v, i) => v - q[i]);
const cruz = ([a, b, c], [d, e, f]) => [b * f - c * e, c * d - a * f, a * e - b * d];
const punto = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
const media = (v) => [0, 1, 2].map((i) => v.reduce((s, p) => s + p[i], 0) / v.length);

/** Triángulos planos de un conjunto de sólidos, en metros, con las caras orientadas hacia fuera. */
function geometria(solidos) {
  const posiciones = [];
  const normales = [];
  const uv = [];
  const indices = [];
  for (const s of solidos) {
    const centro = media(s.caras.flat());
    for (const original of s.caras) {
      let cara = original;
      let n = cruz(resta(cara[1], cara[0]), resta(cara[2], cara[0]));
      // La cara suelta de la foto ya está escrita mirando a +Z.
      if (!s.uv && punto(n, resta(media(cara), centro)) < 0) {
        cara = [...cara].reverse();
        n = n.map((v) => -v);
      }
      const largo = Math.hypot(...n);
      const primero = posiciones.length / 3;
      for (const p of cara) {
        posiciones.push(...p.map((v) => v / 1000));
        normales.push(...n.map((v) => v / largo));
      }
      if (s.uv) uv.push(...s.uv.flat());
      for (let i = 1; i < cara.length - 1; i++) indices.push(primero, primero + i, primero + i + 1);
    }
  }
  return { posiciones: new Float32Array(posiciones), normales: new Float32Array(normales), uv: new Float32Array(uv), indices: new Uint16Array(indices) };
}

function glb(nombre, solidos) {
  const trozos = [];
  const bufferViews = [];
  const accessors = [];
  let largo = 0;
  const guardar = (bytes, target) => {
    bufferViews.push({ buffer: 0, byteOffset: largo, byteLength: bytes.length, target });
    const relleno = Buffer.alloc((4 - (bytes.length % 4)) % 4);
    trozos.push(bytes, relleno);
    largo += bytes.length + relleno.length;
    return bufferViews.length - 1;
  };
  const agregar = (datos, type, target, conLimites) => {
    const porElemento = { VEC3: 3, VEC2: 2, SCALAR: 1 }[type];
    const componentType = datos instanceof Uint16Array ? 5123 : 5126;
    const a = { bufferView: guardar(Buffer.from(datos.buffer), target), componentType, count: datos.length / porElemento, type };
    if (conLimites) {
      const eje = (i) => [...datos].filter((_, n) => n % 3 === i);
      a.min = [0, 1, 2].map((i) => Math.min(...eje(i)));
      a.max = [0, 1, 2].map((i) => Math.max(...eje(i)));
    }
    return accessors.push(a) - 1;
  };
  const materials = [];
  const extra = {};
  // Una sola malla por material: menos trabajo de dibujo en el celular.
  const primitives = [...new Set(solidos.map((s) => s.material))].map((m) => {
    const g = geometria(solidos.filter((s) => s.material === m));
    const attributes = { POSITION: agregar(g.posiciones, 'VEC3', 34962, true), NORMAL: agregar(g.normales, 'VEC3', 34962) };
    if (m === 'foto') {
      attributes.TEXCOORD_0 = agregar(g.uv, 'VEC2', 34962);
      extra.images = [{ bufferView: guardar(fs.readFileSync(PUBLIC + FOTO_MONITOR.archivo)), mimeType: 'image/jpeg' }];
      extra.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }];
      extra.textures = [{ source: 0, sampler: 0 }];
      // La foto brilla por sí sola, como una pantalla encendida, sin depender de la luz de la sala.
      materials.push({ name: m, pbrMetallicRoughness: { baseColorFactor: [0, 0, 0, 1], metallicFactor: 0, roughnessFactor: 1 }, emissiveFactor: [1, 1, 1], emissiveTexture: { index: 0 } });
    } else {
      const [color, metallicFactor, roughnessFactor, opacidad = 1] = MATERIALES[m];
      materials.push({ name: m, pbrMetallicRoughness: { baseColorFactor: [...color, opacidad], metallicFactor, roughnessFactor }, ...(opacidad < 1 && { alphaMode: 'BLEND' }) });
    }
    return { attributes, indices: agregar(g.indices, 'SCALAR', 34963), material: materials.length - 1 };
  });
  const json = {
    asset: { version: '2.0', generator: 'ByteZone crear-modelos' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: nombre }],
    meshes: [{ primitives }],
    materials,
    ...extra,
    buffers: [{ byteLength: largo }],
    bufferViews,
    accessors,
  };
  const texto = Buffer.from(JSON.stringify(json));
  const cuerpoJson = Buffer.concat([texto, Buffer.alloc((4 - (texto.length % 4)) % 4, 0x20)]);
  const binario = Buffer.concat(trozos);
  const cabecera = (...n) => Buffer.from(new Uint32Array(n).buffer);
  return Buffer.concat([
    cabecera(0x46546c67, 2, 12 + 8 + cuerpoJson.length + 8 + binario.length),
    cabecera(cuerpoJson.length, 0x4e4f534a), cuerpoJson,
    cabecera(binario.length, 0x004e4942), binario,
  ]);
}

fs.mkdirSync(PUBLIC + 'models', { recursive: true });
for (const p of catalogo.productos.filter((x) => x.modelo_3d)) {
  const slug = catalogo.categorias.find((c) => c.id === p.categoria_id).slug;
  const e = p.especificaciones;
  const solidos = (slug === 'monitores' ? monitor : caseAtx)(e);
  // Autocomprobación: la caja que envuelve al modelo debe medir exactamente lo que dice la ficha.
  const vertices = solidos.flatMap((s) => s.caras.flat());
  for (const [i, esperado] of [e.ancho_mm, e.alto_mm, e.fondo_mm].entries()) {
    const medido = Math.max(...vertices.map((v) => v[i])) - Math.min(...vertices.map((v) => v[i]));
    if (!(Math.abs(medido - esperado) < 0.01)) throw new Error(`${p.sku}: eje ${i} mide ${medido} y la ficha dice ${esperado}`);
  }
  if (Math.abs(Math.min(...vertices.map((v) => v[1]))) > 0.01) throw new Error(`${p.sku}: no está apoyado en y = 0`);
  const archivo = glb(p.sku, solidos);
  fs.writeFileSync(PUBLIC + p.modelo_3d, archivo);
  console.log(`${p.sku}: ${p.modelo_3d} · ${e.ancho_mm} × ${e.alto_mm} × ${e.fondo_mm} mm · ${Math.round(archivo.length / 1024)} KB`);
}
