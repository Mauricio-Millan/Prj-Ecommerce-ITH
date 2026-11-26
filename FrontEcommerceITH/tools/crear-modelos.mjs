// Genera los modelos 3D simples de la spec 021 a partir de las medidas del catálogo semilla. Uso: node tools/crear-modelos.mjs
// Cada producto con `modelo_3d` se escribe como un .glb en METROS, apoyado en el suelo (y = 0), centrado y mirando a +Z.
// El case es un bloque; el monitor, pantalla + cuello + base. Si cambian las medidas, hay que volver a ejecutar este script.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));
const catalogo = JSON.parse(fs.readFileSync(PUBLIC + 'data/seed/catalogo.json', 'utf8'));

/** Color lineal RGB, metalizado y rugosidad. */
const MATERIALES = {
  cuerpo: [[0.02, 0.02, 0.025], 0.3, 0.6],
  frente: [[0.08, 0.08, 0.09], 0.2, 0.8],
  vidrio: [[0.05, 0.09, 0.14], 0.6, 0.15],
  pantalla: [[0.06, 0.12, 0.35], 0.1, 0.25],
};

/** Bloque definido por sus dos esquinas, en milímetros. */
const bloque = (material, [x0, y0, z0], [x1, y1, z1]) => ({ material, min: [x0, y0, z0], max: [x1, y1, z1] });

function piezas(slug, { ancho_mm: a, alto_mm: h, fondo_mm: f, alto_sin_base_mm: hp, fondo_sin_base_mm: fp }) {
  if (slug === 'monitores') {
    const abajo = h - hp; // borde inferior de la pantalla
    const frente = f / 2 - 60; // la pantalla queda algo detrás del borde delantero de la base
    return [
      // Base: el fondo es el de la ficha; el ancho (45 % de la pantalla) es solo ilustrativo.
      bloque('cuerpo', [-a * 0.225, 0, -f / 2], [a * 0.225, 12, f / 2]),
      bloque('cuerpo', [-30, 12, frente - fp - 25], [30, abajo + hp * 0.4, frente - fp]),
      bloque('cuerpo', [-a / 2, abajo, frente - fp], [a / 2, h, frente - 1]),
      bloque('pantalla', [-a / 2 + 8, abajo + 14, frente - 1], [a / 2 - 8, h - 8, frente]),
    ];
  }
  return [
    bloque('cuerpo', [-a / 2, 0, -f / 2], [a / 2 - 2, h, f / 2 - 2]),
    bloque('frente', [-a / 2, 0, f / 2 - 2], [a / 2, h, f / 2]), // panel delantero
    bloque('vidrio', [a / 2 - 2, 20, -f / 2 + 20], [a / 2, h - 20, f / 2 - 20]), // ventana lateral
  ];
}

/** Las 6 caras de un bloque, con sus normales, en metros. */
function geometria({ min, max }) {
  const [x0, y0, z0] = min.map((v) => v / 1000);
  const [x1, y1, z1] = max.map((v) => v / 1000);
  const caras = [
    [[0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]],
    [[0, 0, -1], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]],
    [[1, 0, 0], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]],
    [[-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]],
    [[0, 1, 0], [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]]],
    [[0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]],
  ];
  return {
    posiciones: new Float32Array(caras.flatMap(([, v]) => v.flat())),
    normales: new Float32Array(caras.flatMap(([n]) => [n, n, n, n].flat())),
    indices: new Uint16Array(caras.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((j) => i * 4 + j))),
  };
}

function glb(nombre, lista) {
  const trozos = [];
  const bufferViews = [];
  const accessors = [];
  let largo = 0;
  const agregar = (datos, componentType, type, target, conLimites) => {
    const bytes = Buffer.from(datos.buffer);
    bufferViews.push({ buffer: 0, byteOffset: largo, byteLength: bytes.length, target });
    const relleno = Buffer.alloc((4 - (bytes.length % 4)) % 4);
    trozos.push(bytes, relleno);
    largo += bytes.length + relleno.length;
    const porElemento = type === 'VEC3' ? 3 : 1;
    const a = { bufferView: bufferViews.length - 1, componentType, count: datos.length / porElemento, type };
    if (conLimites) {
      const eje = (i) => [...datos].filter((_, n) => n % 3 === i);
      a.min = [0, 1, 2].map((i) => Math.min(...eje(i)));
      a.max = [0, 1, 2].map((i) => Math.max(...eje(i)));
    }
    return accessors.push(a) - 1;
  };
  const nombres = Object.keys(MATERIALES);
  const primitives = lista.map((p) => {
    const g = geometria(p);
    return {
      attributes: { POSITION: agregar(g.posiciones, 5126, 'VEC3', 34962, true), NORMAL: agregar(g.normales, 5126, 'VEC3', 34962) },
      indices: agregar(g.indices, 5123, 'SCALAR', 34963),
      material: nombres.indexOf(p.material),
    };
  });
  const json = {
    asset: { version: '2.0', generator: 'ByteZone crear-modelos' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: nombre }],
    meshes: [{ primitives }],
    materials: nombres.map((n) => {
      const [color, metallicFactor, roughnessFactor] = MATERIALES[n];
      return { name: n, pbrMetallicRoughness: { baseColorFactor: [...color, 1], metallicFactor, roughnessFactor } };
    }),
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
  const lista = piezas(slug, p.especificaciones);
  // Autocomprobación: la caja que envuelve al modelo debe medir exactamente lo que dice la ficha.
  const e = p.especificaciones;
  for (const [i, esperado] of [e.ancho_mm, e.alto_mm, e.fondo_mm].entries()) {
    const medido = Math.max(...lista.map((b) => b.max[i])) - Math.min(...lista.map((b) => b.min[i]));
    if (!(Math.abs(medido - esperado) < 0.01)) throw new Error(`${p.sku}: eje ${i} mide ${medido} y la ficha dice ${esperado}`);
  }
  fs.writeFileSync(PUBLIC + p.modelo_3d, glb(p.sku, lista));
  console.log(`${p.sku}: ${p.modelo_3d} · ${e.ancho_mm} × ${e.alto_mm} × ${e.fondo_mm} mm`);
}
