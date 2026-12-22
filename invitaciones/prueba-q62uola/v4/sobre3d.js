/* La entrada «sobre» en 3D (Three.js y GSAP): un sobre de pie, con la solapa en arco y sellado con lacre, del que sale
   la pieza «Arco» tal como se imprime (eventos/<slug>/arco.glb, generado con arco_glb.py).
   El lienzo es transparente: detrás está el paisaje de la web, de noche, y amanece con la pieza delante.
   Escucha:  invitacion:cargada, invitacion:despertar (primer toque), invitacion:abrir (segundo), invitacion:amanece, invitacion:marcha
   Lanza:    invitacion:lista, invitacion:revelada (la pieza ya está de frente), invitacion:sin3d
   La idea: el sobre guarda la invitación sin montar. Al abrirlo sale la pieza en blanco y, detrás, un remolino de
   hojas doradas; cada hoja y cada letra vuela a su sitio, el lacre roto se vuelve a unir y la sella, y la luz del
   amanecer atraviesa el calado. Las curvas son suaves: crece poco a poco y solo hay un golpe, el del sello. */
const escenario = document.getElementById("escenario");
const lienzo = escenario?.querySelector(".lienzo");
const modelo = escenario?.dataset.modelo;
const raiz = document.documentElement;
const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;

if (lienzo && modelo) {
  arrancar().catch((err) => {
    console.warn("Sobre 3D no disponible:", err);
    dispatchEvent(new CustomEvent("invitacion:sin3d"));
  });
}

async function arrancar() {
  const [THREE, { GLTFLoader }, { RoomEnvironment }] = await Promise.all([
    import("three"), import("three/addons/loaders/GLTFLoader.js"), import("three/addons/environments/RoomEnvironment.js")]);

  const css = getComputedStyle(raiz);
  const color = (v, defecto) => css.getPropertyValue(v).trim() || defecto;
  const C = { pieza: color("--marfil", "#F4EFE6"), oro: color("--oro", "#C9A25E"), sobre: color("--sobre", "#F7F4EE"),
    forro: color("--forro", "#24332A"), lacre: color("--lacre", "#6A1E28") };

  /* ------------------------------------------------ dibujo, luz y calidad */
  const gamaBaja = (navigator.hardwareConcurrency || 4) <= 4 || (navigator.deviceMemory || 4) <= 3 || /[?&]gama=baja/.test(location.search);
  const DPR_MAX = Math.min(devicePixelRatio, gamaBaja ? 1.5 : 2);
  let dpr = DPR_MAX;
  const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(dpr);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const escena = new THREE.Scene();
  escena.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
  const camara = new THREE.PerspectiveCamera(24, 1, .1, 60);
  const foco = new THREE.DirectionalLight(0xfff0d8, 1);      // de arriba a la izquierda, como una lámpara de mesa
  foco.position.set(-2.2, 3.4, 4.6);
  foco.castShadow = true;
  foco.shadow.mapSize.setScalar(gamaBaja ? 1024 : 2048);
  Object.assign(foco.shadow.camera, { left: -1.9, right: 1.9, top: 2.7, bottom: -2.3, near: 1, far: 12 });
  foco.shadow.radius = 5; foco.shadow.bias = -.0006; foco.shadow.normalBias = .006;
  const cielo = new THREE.HemisphereLight(0xdfe6ff, 0x3a3340, 1);
  const canto = new THREE.DirectionalLight(0xffc98a, 0);     // contraluz del amanecer
  canto.position.set(2.6, .8, -2.2);
  const dentro = new THREE.PointLight(0xffd9a0, 0, 3, 1.4);  // la luz que guarda el sobre
  const pasa = new THREE.PointLight(0xfff0d0, 0, 4, 1.4);    // el brillo que recorre el dorado
  escena.add(foco, foco.target, cielo, canto, dentro, pasa);

  function lienzo2d(w, h, pinta, srgb = true) {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    pinta(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 4;
    return t;
  }

  /* ------------------------------------------------ la pieza impresa */
  const MM = 1.5 / 120, ANCHO = 80 * MM, ALTO = 120 * MM;    // de milímetros a unidades de la escena
  const gltf = await new GLTFLoader().loadAsync(modelo);
  const partes = {};
  gltf.scene.traverse((o) => { if (o.isMesh) partes[o.name] = o; });
  // sobre un fondo claro, el dorado se oscurece para que se lea; sobre uno más oscuro que él, se deja como está
  const oroPieza = new THREE.Color(C.oro), claridad = (c) => c.r * .21 + c.g * .72 + c.b * .07;
  if (claridad(new THREE.Color(C.pieza)) > claridad(oroPieza)) oroPieza.multiplyScalar(.66);
  const MAT = {
    fondo: new THREE.MeshStandardMaterial({ color: C.pieza, roughness: .72, envMapIntensity: .8 }),
    detalle: new THREE.MeshStandardMaterial({ color: oroPieza, roughness: .42, metalness: .5, envMapIntensity: 1.1 }),
    lacre: new THREE.MeshPhysicalMaterial({ color: C.lacre, vertexColors: true, roughness: .46, clearcoat: .3, clearcoatRoughness: .4, envMapIntensity: .7 }),
  };
  const deParte = (nombre, material) => {
    const o = partes[nombre], m = new THREE.Mesh(o.geometry, material);
    m.position.copy(o.position); m.scale.copy(o.scale);
    m.castShadow = m.receiveShadow = true;
    return m;
  };
  const pieza = new THREE.Group();
  pieza.add(deParte("fondo", MAT.fondo));
  /* El dorado, suelto: cada hoja y cada letra es un trozo que vuela por su cuenta en el sombreador (una sola malla).
     Los trozos grandes (el filete, la celosía) no vuelan: se dibujan de abajo arriba, como un hilo que sube. */
  const V = { uVuelo: { value: 1 }, uHilo: { value: 1 }, uAdios: { value: 0 }, uBoca: { value: -40 }, uLibre: { value: 0 } };
  const VUELO = `
    uniform float uVuelo, uHilo, uAdios, uBoca, uLibre;
    attribute vec3 centro; attribute vec4 azar;               // azar: orden, giro, radio, tipo (0 vuela, 1 hilo, 2 hoja libre)
    varying float vHilo;
    mat3 rota(vec3 e, float a) {
      float c = cos(a), s = sin(a), k = 1. - c;
      return mat3(c + e.x*e.x*k, e.y*e.x*k + e.z*s, e.z*e.x*k - e.y*s, e.x*e.y*k - e.z*s, c + e.y*e.y*k, e.z*e.y*k + e.x*s, e.x*e.z*k + e.y*s, e.y*e.z*k - e.x*s, c + e.z*e.z*k);
    }
    vec3 remolino(float u, float f, float r) {                // sale por la boca del sobre y sube en espiral
      float a = f * 6.283 + u * 12., R = 6. + (34. + 34. * r) * smoothstep(0., .45, u);
      return vec3(cos(a) * R, mix(uBoca, 74. + 40. * r, smoothstep(0., .8, u)), sin(a) * R * .8 + 14.);
    }
    vec3 vuela(vec3 p, inout vec3 n) {
      vHilo = -1.;
      vec3 eje = normalize(vec3(sin(azar.y * 40.), cos(azar.y * 23.), .4)), l = p - centro;
      if (azar.w > 1.5) {                                      // hojas libres: el remolino que luego pasa junto a la cámara
        float u = clamp(uLibre * 1.75 - azar.x * .75, 0., 1.);
        vec3 h = remolino(u * .95, azar.y, azar.z + .5 * u);
        h += vec3(cos(azar.y * 31.), .5 + azar.z, 2.2) * 95. * pow(u, 3.);
        mat3 m = rota(eje, u * 13. + azar.y * 9.);
        n = m * n;
        return h + m * l * smoothstep(0., .12, u) * (1. - smoothstep(.9, 1., u));
      }
      if (azar.w > .5) { vHilo = p.y / 120.; return p + vec3(0., 0., 0.); }
      float u = clamp((uVuelo * 1.9 - azar.x) / .9, 0., 1.), e = smoothstep(.42, 1., u);
      vec3 c = mix(remolino(u, azar.y, azar.z), centro, e * e * (3. - 2. * e));
      float adios = clamp(uAdios * 1.7 - azar.y * .7, 0., 1.);  // al final se van con el viento, hacia el invitado
      c += vec3(cos(azar.y * 50.) * 70., 60. + 90. * azar.z, 330.) * adios * adios;
      mat3 m = rota(eje, (1. - e) * (9. + azar.y * 5.) + adios * 6.);
      n = m * n;
      return c + m * l * smoothstep(0., .1, u) * mix(1.5, 1., e);
    }`;
  const volador = (mat, clave) => {
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, V);
      sh.vertexShader = VUELO + "\n" + sh.vertexShader
        .replace("#include <beginnormal_vertex>", "vec3 objectNormal = normal; vuela(position, objectNormal);")
        .replace("#include <begin_vertex>", "vec3 nada = vec3(0., 0., 1.); vec3 transformed = vuela(position, nada);");
      sh.fragmentShader = "uniform float uHilo; varying float vHilo;\n" + sh.fragmentShader
        .replace("#include <clipping_planes_fragment>", "if (vHilo > uHilo) discard;\n#include <clipping_planes_fragment>");
    };
    mat.customProgramCacheKey = () => "vuela" + clave;
    return mat;
  };
  const llegadas = [];                                        // cuándo encaja cada trozo (valor de uVuelo), para que suene justo entonces
  let suenan = 0;
  function trozos(o) {                                        // separa la malla en trozos unidos y dice cuál es cada vértice
    const g = o.geometry, P = g.attributes.position, n = P.count, xyz = new Float32Array(n * 3), padre = Int32Array.from({ length: n }, (_, i) => i);
    const raizDe = (i) => { while (padre[i] !== i) i = padre[i] = padre[padre[i]]; return i; };
    const vistos = new Map();
    for (let i = 0; i < n; i++) {
      xyz[i * 3] = P.getX(i) * o.scale.x + o.position.x; xyz[i * 3 + 1] = P.getY(i) * o.scale.x + o.position.y; xyz[i * 3 + 2] = P.getZ(i) * o.scale.x + o.position.z;
      const k = `${P.getX(i).toFixed(4)},${P.getY(i).toFixed(4)}`;   // las paredes son verticales: basta la planta
      if (vistos.has(k)) padre[raizDe(i)] = raizDe(vistos.get(k)); else vistos.set(k, i);
    }
    const I = g.index.array;
    for (let i = 0; i < I.length; i += 3) { padre[raizDe(I[i])] = raizDe(I[i + 1]); padre[raizDe(I[i + 1])] = raizDe(I[i + 2]); }
    const cajas = new Map();
    for (let i = 0; i < n; i++) {
      const c = raizDe(i), x = xyz[i * 3], y = xyz[i * 3 + 1];
      let b = cajas.get(c); if (!b) cajas.set(c, b = [x, y, x, y]);
      b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y);
    }
    const datos = new Map();
    for (const [c, b] of cajas) {
      const x = (b[0] + b[2]) / 2, y = (b[1] + b[3]) / 2, r = Math.hypot(x, y - 80), k = (x + 40) / 80;
      const grande = Math.max(b[2] - b[0], b[3] - b[1]) > 24;
      // orden de llegada: la corona de hojas desde abajo, el lema, los nombres y la fecha, como se lee
      const orden = y > 56 ? (r > 33.5 ? .3 + .3 * k : .42 * (y - 56) / 60) : y > 38 ? .5 + .2 * k : y > 24 ? .62 + .2 * k : y > 19 ? .8 : .78 + .2 * k;
      datos.set(c, [x, y, 1.8, orden + Math.random() * .03, Math.random(), Math.random(), grande ? 1 : 0]);
    }
    for (const d of datos.values()) if (!d[6]) llegadas.push({ v: (.81 + d[3]) / 1.9, x: d[0] / 40, letra: d[1] < 56, tono: d[1] < 56 ? .1 + .7 * (d[0] + 40) / 80 : (d[1] - 56) / 62 });
    llegadas.sort((a, b) => a.v - b.v);
    const centro = new Float32Array(n * 3), azar = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const d = datos.get(raizDe(i)); centro.set(d.slice(0, 3), i * 3); azar.set(d.slice(3), i * 4); }
    const s = new THREE.BufferGeometry();
    s.setAttribute("position", new THREE.BufferAttribute(xyz, 3));
    s.setAttribute("normal", g.attributes.normal); s.setIndex(g.index);
    s.setAttribute("centro", new THREE.BufferAttribute(centro, 3)); s.setAttribute("azar", new THREE.BufferAttribute(azar, 4));
    return s;
  }
  function hojasLibres(n) {                                   // hojas de olivo un poco curvadas, sin sitio en la pieza
    const pos = [], nor = [], cen = [], az = [], S = 6;
    for (let k = 0; k < n; k++) {
      const largo = 6 + Math.random() * 6, a = [k / n, Math.random(), Math.random(), 2];
      const p = (i, l) => { const t = i / S, w = Math.sin(Math.PI * Math.pow(t, .85)) * largo * .19; return [l * w, (t - .5) * largo, (l ? -.35 : .35) - 4 * (t - .5) ** 2 * largo * .09]; };
      for (let i = 0; i < S; i++) for (const l of [-1, 1]) for (const v of [[p(i, 0), p(i, l), p(i + 1, l)], [p(i, 0), p(i + 1, l), p(i + 1, 0)]]) {
        for (const q of l > 0 ? v : [v[0], v[2], v[1]]) { pos.push(...q); const m = new THREE.Vector3(q[0] * .5, q[1] * .12, 1).normalize(); nor.push(m.x, m.y, m.z); cen.push(0, 0, 0); az.push(...a); }
      }
    }
    const g = new THREE.BufferGeometry();
    for (const [nombre, datos, t] of [["position", pos, 3], ["normal", nor, 3], ["centro", cen, 3], ["azar", az, 4]]) g.setAttribute(nombre, new THREE.Float32BufferAttribute(datos, t));
    return g;
  }
  const matSombra = () => volador(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), "S");
  const dorado = new THREE.Mesh(trozos(partes.detalle), volador(MAT.detalle, "D"));
  const libres = new THREE.Mesh(hojasLibres(gamaBaja ? 110 : 190), volador(new THREE.MeshStandardMaterial({ color: C.oro, roughness: .3, metalness: .75, envMapIntensity: 1.5, side: THREE.DoubleSide }), "L"));
  for (const m of [dorado, libres]) { m.frustumCulled = false; m.receiveShadow = m === dorado; m.castShadow = true; m.customDepthMaterial = matSombra(); pieza.add(m); }
  // el fondo del sello, algo más oscuro: así se leen las iniciales también de frente, como en la cera de verdad
  for (const n of ["lacre", "lacre_a", "lacre_b"]) {
    const o = partes[n], p = o.geometry.attributes.position, tono = new Float32Array(p.count * 3).fill(1);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) * o.scale.x + o.position.x, y = p.getY(i) * o.scale.x + o.position.y, z = p.getZ(i) * o.scale.x + o.position.z;
      if (Math.hypot(x, y) < 12.6 && z < 1.2) tono.fill(.42, i * 3, i * 3 + 3);
    }
    o.geometry.setAttribute("color", new THREE.BufferAttribute(tono, 3));
  }
  const selloPieza = deParte("lacre", MAT.lacre);
  selloPieza.position.add(new THREE.Vector3(0, 80, 2));
  pieza.add(selloPieza);
  pieza.position.set(0, -60 * MM, -1 * MM);
  pieza.scale.setScalar(MM);
  const pivote = new THREE.Group(), carta = new THREE.Group();
  pivote.add(pieza); carta.add(pivote);

  /* ------------------------------------------------ el sobre: de pie, con la solapa y la boca en curva, como el arco */
  const W = ANCHO + .13, H = ALTO + .15, Z = { atras: -.018, frente: .05, solapa: .055 };
  const BOCA = .3;                                            // cuánto baja la boca del bolsillo en el centro
  const R0 = (Z.solapa - Z.atras) / 2, LB = Math.PI * R0;     // radio y largo del pliegue de la solapa
  const HOMBRO = LB + .02, F = HOMBRO + W * .56, LT = .34;    // la solapa: un tramo recto y luego un arco
  const PX = gamaBaja ? 520 : 760;                            // píxeles de textura por unidad

  const textoCanvas = (g, txt, x, y, tam, maximo) => {
    g.textAlign = "center"; g.textBaseline = "middle";
    do { g.font = `500 ${tam}px Fraunces, Georgia, serif`; tam *= .94; } while (g.measureText(txt).width > maximo && tam > 10);
    g.fillText(txt, x, y);
  };
  // cada cara lleva dos lienzos: color y material (G = rugosidad, B = metal), para que el oro brille como estampado en caliente
  const grano = lienzo2d(256, 256, (g, w, h) => {
    const img = g.createImageData(w, h);
    for (let i = 0; i < img.data.length; i += 4) { img.data[i] = img.data[i + 1] = img.data[i + 2] = 118 + Math.random() * 20; img.data[i + 3] = 255; }
    g.putImageData(img, 0, 0);
    g.lineWidth = 1;
    for (let i = 0; i < 420; i++) {                           // fibras del papel de algodón
      const x = Math.random() * w, y = Math.random() * h, a = Math.random() * 6.3, l = 5 + Math.random() * 14;
      g.strokeStyle = `rgba(${Math.random() < .5 ? "255,255,255" : "0,0,0"},.1)`;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l, y + Math.sin(a) * l, x + Math.cos(a + .7) * l * 1.6, y + Math.sin(a + .7) * l * 1.6); g.stroke();
    }
  }, false);
  grano.wrapS = grano.wrapT = THREE.RepeatWrapping;
  function papel(alto, dibuja) {
    const w = Math.round(W * PX), h = Math.round(alto * PX), ctx = [];
    const map = lienzo2d(w, h, (g) => ctx.push(g)), mat = lienzo2d(w, h, (g) => ctx.push(g), false);
    const pintar = () => {
      ctx[0].fillStyle = C.sobre; ctx[0].fillRect(0, 0, w, h);
      ctx[1].fillStyle = "rgb(0,225,0)"; ctx[1].fillRect(0, 0, w, h);
      const gr = ctx[0].createLinearGradient(0, 0, w, h);
      ["#B98F49", "#E3C27A", "#BF954E", "#DDBA70"].forEach((c, i) => gr.addColorStop(i / 3, c));
      ctx.forEach((g, i) => { g.strokeStyle = g.fillStyle = i ? "rgb(0,84,235)" : gr; g.lineJoin = g.lineCap = "round"; dibuja(g, w, h, !i); });
      map.needsUpdate = mat.needsUpdate = true;
    };
    pintar();
    return { pintar, material: () => new THREE.MeshStandardMaterial({ map, roughnessMap: mat, metalnessMap: mat, roughness: 1, metalness: 1, bumpMap: grano, bumpScale: .35, envMapIntensity: .9 }) };
  }
  const bocaY = (x) => H / 2 - BOCA * Math.sqrt(Math.max(0, 1 - (2 * x / W) ** 2));
  const mediaSolapa = (s) => (s <= HOMBRO ? W / 2 : (W / 2) * Math.sqrt(Math.max(0, 1 - ((s - HOMBRO) / (F - HOMBRO)) ** 2)));

  // bolsillo: un solo filete, a la misma distancia del borde que en la pieza, y el nombre del invitado si se conoce
  let invitado = "";
  const M = .05;
  const caraFrente = papel(H, (g, w, h, esColor) => {
    const X = (x) => (x + W / 2) * PX, Y = (y) => (H / 2 - y) * PX;
    if (esColor) {                                            // los pliegues de las solapas de dentro, apenas marcados
      const som = g.createLinearGradient(0, h, 0, h * .62);
      som.addColorStop(0, "rgba(70,50,30,.10)"); som.addColorStop(1, "rgba(70,50,30,0)");
      g.save(); g.fillStyle = som; g.fillRect(0, 0, w, h); g.restore();
    }
    g.lineWidth = .8 * MM * PX;
    g.beginPath();
    for (let i = 0; i <= 60; i++) {
      const x = (i / 60 - .5) * (W - 2 * M), y = bocaY(x * W / (W - 2 * M)) - M * 1.15;
      i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y));
    }
    g.lineTo(X(W / 2 - M), Y(-H / 2 + M)); g.lineTo(X(-W / 2 + M), Y(-H / 2 + M)); g.closePath(); g.stroke();
    if (invitado) {
      textoCanvas(g, "Para", X(0), Y(-.33), .062 * PX, w);
      textoCanvas(g, invitado, X(0), Y(-.45), .115 * PX, (W - .22) * PX);
    }
  });
  const caraSolapa = papel(F, (g) => {
    g.lineWidth = .8 * MM * PX;
    g.beginPath();
    const k = (W - 2 * M) / W;
    g.moveTo(M * PX, 0);
    for (let i = 0; i <= 80; i++) {
      const a = Math.PI * i / 80, x = -Math.cos(a) * W / 2 * k, y = HOMBRO + Math.sin(a) * (F - HOMBRO - M);
      g.lineTo((x + W / 2) * PX, y * PX);
    }
    g.lineTo((W - M) * PX, 0); g.stroke();
  });
  // forro: ramas de olivo como las del calado, en oro viejo
  const texForro = lienzo2d(256, 512, (g, w, h) => {
    g.fillStyle = C.forro; g.fillRect(0, 0, w, h);
    g.strokeStyle = g.fillStyle = C.oro; g.lineWidth = 2.4; g.globalAlpha = .62;
    const rama = (cx, dy, lado) => {
      const X = (y) => cx + Math.sin(y / h * Math.PI * 2) * 10 * lado;
      g.beginPath(); for (let y = -10; y <= h + 10; y += 6) g.lineTo(X(y), y); g.stroke();
      for (let k = -1; k < 9; k++) for (const s of [-1, 1]) {
        const y = k * 64 + dy + (s > 0 ? 32 : 0);
        g.save(); g.translate(X(y), y); g.rotate(s * .72); g.beginPath(); g.moveTo(0, 0);
        g.bezierCurveTo(12, -14, 11, -38, 0, -54); g.bezierCurveTo(-11, -38, -12, -14, 0, 0); g.fill(); g.restore();
      }
    };
    rama(64, 0, 1); rama(192, 16, -1);
  });
  texForro.wrapS = texForro.wrapT = THREE.RepeatWrapping;
  texForro.repeat.set(4, 2);

  /* El papel se deforma en el sombreador: el bolsillo se abomba un poco (respira) y la solapa es una tira que se
     desenrolla por el pliegue (uBeta), se comba (uKappa) y despega la punta (uTip). Las mismas cuentas sirven para
     dibujarla y para su sombra. */
  const U = { uInflar: { value: 0 }, uBeta: { value: Math.PI }, uKappa: { value: 0 }, uTip: { value: 0 } };
  const f = (n) => n.toFixed(5);
  const CURVA = `
    uniform float uInflar, uBeta, uKappa, uTip; uniform float uLado;
    float aire(vec2 p) { vec2 q = p / vec2(${f(W / 2)}, ${f(H / 2)}); return uInflar * max(0., 1. - q.x * q.x) * max(0., 1. - q.y * q.y); }
    void arco(inout vec2 P, inout float a, float k, float L) {
      if (L <= 0.) return;
      if (abs(k) < 1e-4) { P += vec2(cos(a), sin(a)) * L; return; }
      float b = a + k * L; P += vec2(sin(b) - sin(a), cos(a) - cos(b)) / k; a = b;
    }`;
  const CUERPO = `
    vec3 sitio(vec3 p, out vec3 n) {
      float e = .01, d = aire(p.xy);
      n = normalize(vec3(-(aire(p.xy + vec2(e, 0.)) - d) / e, -(aire(p.xy + vec2(0., e)) - d) / e, 1.)) * uLado;
      return vec3(p.xy, p.z + d);
    }`;
  const SOLAPA = `
    vec3 sitio(vec3 p, out vec3 n) {
      vec2 P = vec2(${f(H / 2)}, ${f(Z.atras)}); float a = 0., s = max(0., -p.y);
      arco(P, a, uBeta / ${f(LB)} + uKappa, min(s, ${f(LB)}));
      arco(P, a, uKappa, min(s, ${f(F - LT)}) - ${f(LB)});
      arco(P, a, uKappa + uTip / ${f(LT)}, s - ${f(F - LT)});
      vec2 q = vec2(-sin(a), cos(a));                        // normal hacia el forro
      n = vec3(0., -q * uLado);
      P -= q * uLado * .0009;                                // grosor del papel: una cara a cada lado
      #ifdef DEPTH_PACKING
        P -= q * cos(a) * .016;                              // para la sombra, por detrás de la cara iluminada: no se mancha a sí misma
      #endif
      return vec3(p.x, P.x, P.y + aire(vec2(p.x, P.x)) * step(1.6, uBeta));
    }`;
  function vivo(mat, codigo, lado, clave) {
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U, { uLado: { value: lado } });
      sh.vertexShader = CURVA + codigo + "\n" + sh.vertexShader
        .replace("#include <beginnormal_vertex>", "vec3 objectNormal; sitio(position, objectNormal);")
        .replace("#include <begin_vertex>", "vec3 nada; vec3 transformed = sitio(position, nada);");
    };
    mat.customProgramCacheKey = () => clave + lado + mat.type;
    return mat;
  }
  function curvaJS(s, beta, kappa, tip) {                     // lo mismo en JS, para el lacre
    let u = H / 2, v = Z.atras, a = 0;
    const arco = (k, L) => {
      if (L <= 0) return;
      if (Math.abs(k) < 1e-4) { u += Math.cos(a) * L; v += Math.sin(a) * L; return; }
      const b = a + k * L; u += (Math.sin(b) - Math.sin(a)) / k; v += (Math.cos(a) - Math.cos(b)) / k; a = b;
    };
    arco(beta / LB + kappa, Math.min(s, LB)); arco(kappa, Math.min(s, F - LT) - LB); arco(kappa + tip / LT, s - (F - LT));
    return { u, v, a };
  }
  // rejilla de papel: columnas de lado a lado y filas entre dos bordes
  function rejilla(cols, filas, punto) {
    const pos = [], uv = [], ind = [];
    for (let j = 0; j <= filas; j++) for (let i = 0; i <= cols; i++) { const [x, y, z, u, v] = punto(i / cols, j / filas); pos.push(x, y, z); uv.push(u, v); }
    for (let j = 0; j < filas; j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i, b = a + cols + 1; ind.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(new Array(pos.length).fill(0), 3));
    g.setIndex(ind);
    return g;
  }
  const sobre = new THREE.Group();
  function hoja(geo, mat, codigo, lado, clave, sombra) {
    mat.side = lado > 0 ? THREE.FrontSide : THREE.BackSide;
    // con las normales ya puestas por cada cara, BackSide no debe volver a girarlas
    const m = new THREE.Mesh(geo, vivo(mat, codigo, lado > 0 ? 1 : 1, clave + (lado > 0 ? "F" : "D")));
    m.receiveShadow = true; m.frustumCulled = false;
    if (sombra) {
      m.castShadow = true; mat.shadowSide = THREE.DoubleSide;
      m.customDepthMaterial = vivo(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), codigo, 1, clave + "S");
    }
    sobre.add(m);
    return m;
  }
  const matForro = () => new THREE.MeshStandardMaterial({ map: texForro, roughness: .62, metalness: .15, envMapIntensity: .7 });
  const matLiso = () => new THREE.MeshStandardMaterial({ color: C.sobre, roughness: .9, bumpMap: grano, bumpScale: .35, envMapIntensity: .8 });
  const geoAtras = rejilla(2, 2, (u, v) => [(u - .5) * W, (.5 - v) * H, Z.atras, u, 1 - v]);
  hoja(geoAtras, matForro(), CUERPO.replace("+ d)", "- .001)"), 1, "atras");
  hoja(geoAtras, matLiso(), CUERPO.replace("+ d)", "- .002)"), -1, "atras", true);
  const geoFrente = rejilla(40, 30, (u, v) => {
    const x = (u - .5) * W, y = bocaY(x) + (-H / 2 - bocaY(x)) * v;
    return [x, y, Z.frente, u, (y + H / 2) / H];
  });
  hoja(geoFrente, caraFrente.material(), CUERPO, 1, "frente", true);
  hoja(geoFrente, matForro(), CUERPO, -1, "frente");
  const geoSolapa = rejilla(36, 56, (u, v) => {
    const s = v < .3 ? HOMBRO * v / .3 : HOMBRO + (F - HOMBRO) * Math.sin((v - .3) / .7 * Math.PI / 2);
    return [(u - .5) * 2 * mediaSolapa(s), -s, 0, .5 + (u - .5) * 2 * mediaSolapa(s) / W, 1 - s / F];
  });
  hoja(geoSolapa, caraSolapa.material(), SOLAPA, 1, "solapa", true);
  hoja(geoSolapa, matForro(), SOLAPA, -1, "solapa");
  // cantos: el papel que une la parte de atrás con el bolsillo
  {
    const m = new THREE.MeshStandardMaterial({ color: C.sobre, roughness: .9, side: THREE.DoubleSide });
    const ancho = Z.frente - Z.atras, z = (Z.frente + Z.atras) / 2;
    for (const [l, x, y, giro] of [[H, -W / 2, 0, 1], [H, W / 2, 0, 1], [W, 0, -H / 2, 0]]) {
      const c = new THREE.Mesh(new THREE.PlaneGeometry(giro ? ancho : l, giro ? l : ancho), m);
      c.position.set(x, y, z); if (giro) c.rotation.y = Math.PI / 2; else c.rotation.x = Math.PI / 2;
      sobre.add(c);
    }
  }

  // los dos extremos del pliegue, mientras está cerrado
  const tapas = [-1, 1].map((l) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(R0, 16), new THREE.MeshStandardMaterial({ color: C.sobre, roughness: .9, side: THREE.DoubleSide }));
    m.position.set(l * (W / 2 - .001), H / 2, (Z.atras + Z.solapa) / 2); m.rotation.y = Math.PI / 2;
    sobre.add(m);
    return m;
  });

  // el lacre del sobre es el mismo sello que lleva la pieza, partido por su grieta
  const SL = F - .1;                                          // a qué distancia del pliegue va pegado
  const matSello = MAT.lacre.clone(), lacre = new THREE.Group();
  matSello.emissive = new THREE.Color(0xff9a50); matSello.emissiveIntensity = 0;
  const mitades = ["lacre_a", "lacre_b"].map((n) => { const g = new THREE.Group(); g.add(deParte(n, matSello)); lacre.add(g); return g; });
  lacre.scale.setScalar(MM);

  /* ------------------------------------------------ luz visible y polvo dorado */
  // luz que se suma a lo que haya detrás, también al paisaje de la página: no toca la transparencia del lienzo
  const SUMA = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
  const texHalo = lienzo2d(256, 256, (g) => {
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, "rgba(255,226,170,.85)"); gr.addColorStop(.35, "rgba(255,205,130,.32)"); gr.addColorStop(1, "rgba(255,190,110,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  });
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), new THREE.MeshBasicMaterial({ map: texHalo, opacity: 0, ...SUMA }));
  halo.position.z = -1.5; halo.scale.setScalar(1.15);
  /* El fuego artificial, muy al fondo: sube por un lado y estalla justo cuando cae el sello.
     Medidas en alturas de pantalla, con el origen en el centro. Cada chispa deja una estela de puntos que la siguen. */
  const uFuego = { uSube: { value: 0 }, uFlor: { value: 0 }, uLado: { value: .2 }, uPx: { value: 1 } };
  const fuego = (() => {
    const CH = gamaBaja ? 70 : 120, EST = gamaBaja ? 6 : 9, COH = 46, n = CH * EST + COH, dir = new Float32Array(n * 3), dato = new Float32Array(n * 3);
    let i = 0;
    for (let c = 0; c < CH; c++) {
      const u = 1 - 2 * (c + .5) / CH, a = c * 2.39996, r = Math.sqrt(1 - u * u), fuerza = c % 4 === 0 ? .55 : .9 + Math.random() * .16, az = Math.random();
      for (let k = 0; k < EST; k++, i++) { dir.set([Math.cos(a) * r * fuerza, Math.sin(a) * r * fuerza, c % 4 === 0 ? 1 : 0], i * 3); dato.set([1, k / EST, az], i * 3); }
    }
    for (let k = 0; k < COH; k++, i++) { dir.set([Math.random() - .5, Math.random() - .5, 0], i * 3); dato.set([0, k / COH, Math.random()], i * 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(dir, 3)); g.setAttribute("dato", new THREE.BufferAttribute(dato, 3));
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: uFuego, ...SUMA,
      vertexShader: `attribute vec3 dato; uniform float uSube, uFlor, uLado, uPx; varying vec3 c; varying float a;
        vec2 camino(float t) { return vec2(uLado * (1. - .55 * t * t), mix(-.34, .385, 1. - pow(1. - t, 1.7))); }
        void main() {
          vec2 q; float tam;
          if (dato.x < .5) {                                   // el cohete y su cola
            float t = uSube - dato.y * .2;
            q = camino(max(0., t)) + position.xy * .008 * (dato.y * 2.5);
            a = step(.001, t) * (1. - dato.y) * (1. - smoothstep(.0, .06, uFlor)) * .9;
            tam = mix(.0085, .003, dato.y); c = mix(vec3(1., .95, .82), vec3(1., .72, .36), dato.y);
          } else {                                             // la flor: se abre de golpe, se frena y cae
            float t = max(0., uFlor - dato.y * .085), s = 1. - exp(-5.2 * t);
            q = camino(1.) + position.xy * .22 * s + vec2(0., -.1 * t * t);
            a = step(.0001, uFlor) * mix(.12, .75, s) * (1. - dato.y) * (1. - dato.y * .4) * pow(1. - uFlor, 1.15) * (uFlor > .45 ? .65 + .35 * sin(uFlor * 90. + dato.z * 60.) : 1.);
            tam = mix(.0075, .003, dato.y) * (1. + .8 * exp(-9. * uFlor));
            c = mix(mix(vec3(1., .7, .3), vec3(1., .9, .68), exp(-8. * uFlor)), vec3(1., .36, .34), position.z * .75);
          }
          gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 0., 1.); gl_PointSize = max(1.5, tam * uPx);
        }`,
      fragmentShader: "varying vec3 c; varying float a; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(c, a * pow(max(0., 1. - r), 1.6)); }" }));
    m.frustumCulled = false; m.position.z = -3; m.renderOrder = -2; m.visible = false;
    escena.add(m);
    return m;
  })();

  /* Rayos a través del calado: se guarda la silueta de la pieza en una textura y se difumina hacia fuera desde la luz.
     Solo pasa luz donde hay hueco de verdad, sea olivo, celosía o rayos. */
  const mascara = new THREE.WebGLRenderTarget(512, 768);
  {
    const e = new THREE.Scene(), c = new THREE.OrthographicCamera(-40, 40, 120, 0, -10, 10), m = deParte("fondo", new THREE.MeshBasicMaterial({ color: 0xffffff }));
    e.add(m); renderer.setClearColor(0, 0); renderer.setRenderTarget(mascara); renderer.render(e, c); renderer.setRenderTarget(null);
  }
  const uRayos = { mapa: { value: mascara.texture }, uFuerza: { value: 0 }, uLuz: { value: new THREE.Vector2(0, 80) } };
  const rayos = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.ShaderMaterial({
    uniforms: uRayos, ...SUMA,
    vertexShader: "varying vec2 p; void main(){ p = position.xy + vec2(0., 80.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: `varying vec2 p; uniform sampler2D mapa; uniform float uFuerza; uniform vec2 uLuz;
      float hueco(vec2 q) {
        float dentro = step(abs(q.x), 34.) * step(55., q.y) * (1. - step(35., length(vec2(q.x, max(0., q.y - 80.)))));
        return dentro * (1. - texture2D(mapa, vec2(q.x / 80. + .5, q.y / 120.)).r);
      }
      void main() {
        float paso = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), s = 0., peso = 1.;
        const int N = ${gamaBaja ? 18 : 30};
        for (int i = 0; i < N; i++) { s += hueco(mix(p, uLuz, (float(i) + paso) / float(N) * .8)) * peso; peso *= .97; }
        float lejos = length(p - uLuz);
        s = s / float(N) * 2.6 * smoothstep(150., 20., lejos);
        vec2 a = vec2(p.x, max(0., p.y - 80.));               // sobre la propia pieza apenas se nota: los nombres se leen siempre
        float encima = step(length(a), 40.) * step(0., p.y) * (1. - hueco(p));
        gl_FragColor = vec4(vec3(1., .8, .46) * s * uFuerza * mix(1., .1, encima), 1.);
      }` }));
  rayos.position.set(0, 80, 4.2); rayos.renderOrder = 5; rayos.visible = false;
  pieza.add(rayos);
  // la onda de luz del sello
  const onda = new THREE.Mesh(new THREE.RingGeometry(.975, 1, 128, 1), new THREE.MeshBasicMaterial({ color: 0xffe2a8, opacity: 0, ...SUMA }));
  onda.position.set(0, 80, 2.5); pieza.add(onda);

  const N = gamaBaja ? 60 : 110, motas = Array.from({ length: N }, () => ({ v: 0 }));
  const geoM = new THREE.BufferGeometry(), posM = new Float32Array(N * 3), alfaM = new Float32Array(N), tamM = new Float32Array(N);
  geoM.setAttribute("position", new THREE.BufferAttribute(posM, 3));
  geoM.setAttribute("alfa", new THREE.BufferAttribute(alfaM, 1));
  geoM.setAttribute("tam", new THREE.BufferAttribute(tamM, 1));
  const matM = new THREE.ShaderMaterial({
    uniforms: { px: { value: 1 } }, ...SUMA,
    vertexShader: "attribute float alfa, tam; varying float a; uniform float px; void main(){ a = alfa; vec4 p = modelViewMatrix * vec4(position, 1.); gl_PointSize = tam * px / -p.z; gl_Position = projectionMatrix * p; }",
    fragmentShader: "varying float a; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(1., .84, .56, a * pow(max(0., 1. - r), 2.)); }",
  });
  const polvo = new THREE.Points(geoM, matM);
  polvo.frustumCulled = false;
  let ritmo = 0, debe = 0;
  function moverPolvo(dt, t, y0) {
    debe += ritmo * dt;
    motas.forEach((m, i) => {
      if (m.v <= 0) {
        if (debe < 1) { alfaM[i] = 0; return; }
        debe--;
        Object.assign(m, { v: 1, d: 3 + Math.random() * 3, x: (Math.random() - .5) * W * 1.1, y: y0 + Math.random() * .3, z: Math.random() * .5 - .05, s: .1 + Math.random() * .16, f: Math.random() * 6.3 });
        tamM[i] = .012 + Math.random() * .02;
      }
      m.v -= dt / m.d;
      m.y += m.s * dt * (.4 + m.v);
      posM.set([m.x + Math.sin(t * .7 + m.f) * .07, m.y, m.z], i * 3);
      alfaM[i] = Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, m.v)))) * (.6 + .4 * Math.sin(t * 2.3 + m.f));
    });
    debe = Math.min(debe, 2);
    for (const k of ["position", "alfa", "tam"]) geoM.attributes[k].needsUpdate = true;
  }

  /* ------------------------------------------------ montaje y estado */
  const grupo = new THREE.Group();
  grupo.add(sobre, lacre, carta);
  escena.add(grupo, halo, polvo);
  const CARTA_DENTRO = { cartaY: -.02, cartaZ: .004 };
  const est = {
    rx: -.1, ry: .12, rz: 0, sube: 0, escala: 1, flota: 1, vida: 1,
    sobreY: 0, sobreVisto: 1, solapa: 0, punta: 0, comba: 0,
    lacreAbre: 0, lacreSube: 0, lacreUne: 0, selloVisto: 0, cohete: 0, flor: 0, pulso: 0, onda: 0, rayos: 0, vuelo: 0, hilo: 0, libre: 0, adios: 0, lacreLuz: 0, lacreVisto: 1,
    ...CARTA_DENTRO, cartaVista: 0, encuadre: 0, marcha: 0,
    luz: 0, halo: 0, haloY: .7, pasa: -1, dia: 0,
  };
  const FINAL = { rx: 0, ry: 0, rz: 0, vida: 0, sobreVisto: 0, lacreVisto: 0, cartaVista: 1, cartaY: 0, cartaZ: .62, encuadre: 1, solapa: 1, selloVisto: 1, vuelo: 1, hilo: 1 };
  if (quieto) Object.assign(est, { rx: 0, ry: 0, rz: 0 });

  let dSobre = 8, dCarta = 7, tan = 1;
  function encuadrar() {
    const w = escenario.clientWidth, h = escenario.clientHeight;
    renderer.setSize(w, h, false);
    camara.aspect = w / h;
    tan = Math.tan(THREE.MathUtils.degToRad(camara.fov / 2));
    dSobre = Math.max(H / .56, W / (.74 * camara.aspect)) / (2 * tan);
    dCarta = Math.max(ALTO / .64, ANCHO / (.76 * camara.aspect)) / (2 * tan) + FINAL.cartaZ;
    camara.updateProjectionMatrix();
    matM.uniforms.px.value = h * renderer.getPixelRatio() / tan;
  }
  encuadrar();
  new ResizeObserver(() => { encuadrar(); seguir(); }).observe(escenario);

  // el móvil inclinado o el ratón la mueven un poco; una vez fuera, se puede girar con el dedo
  const apunta = { x: 0, y: 0 }, inclina = { x: 0, y: 0 };
  let libre = false, arrastra = false, antesX = 0, vuelta = 0, inercia = 0;
  addEventListener("pointermove", (e) => {
    if (e.pointerType === "mouse") { apunta.x = e.clientX / innerWidth * 2 - 1; apunta.y = e.clientY / innerHeight * 2 - 1; }
    if (arrastra) { inercia = (e.clientX - antesX) * .008; vuelta += inercia; antesX = e.clientX; }
  }, { passive: true });
  addEventListener("deviceorientation", (e) => {
    if (e.gamma == null) return;
    apunta.x = Math.max(-1, Math.min(1, e.gamma / 35)); apunta.y = Math.max(-1, Math.min(1, (e.beta - 50) / 35));
  }, { passive: true });
  lienzo.addEventListener("pointerdown", (e) => { if (libre) { arrastra = true; antesX = e.clientX; inercia = 0; } });
  for (const n of ["pointerup", "pointercancel"]) addEventListener(n, () => (arrastra = false));

  /* ------------------------------------------------ un fotograma */
  const TENSA = .16;                                          // cuánto se despega la punta justo antes de romperse el lacre
  const mez = (a, b, k) => a + (b - a) * k;
  function pintar(t, dt) {
    const flota = quieto ? 0 : est.flota;
    inclina.x += (apunta.x - inclina.x) * .04; inclina.y += (apunta.y - inclina.y) * .04;
    if (!arrastra) { vuelta += inercia; inercia *= .94; vuelta *= .965; }
    const dist = mez(dSobre, dCarta, est.encuadre), alto = 2 * dist * tan;
    camara.position.set(0, -alto * .05, dist);                // el centro queda algo por encima de la mitad: abajo va el texto

    grupo.rotation.set(est.rx + (inclina.y * .08 + Math.sin(t * .62) * .018) * flota, est.ry + (inclina.x * .16 + Math.sin(t * .47) * .045) * flota, est.rz + Math.sin(t * .53 + 1) * .007 * flota);
    grupo.position.set(0, est.sube + Math.sin(t * .8) * .016 * flota + est.marcha * alto * .95, est.marcha * .6);
    grupo.scale.setScalar(est.escala);

    U.uInflar.value = .006 + est.vida * (quieto ? 0 : .01 * (.5 + .5 * Math.sin(t * 1.1)));
    const beta = Math.PI * (1 - est.solapa) - .16 * est.solapa - est.punta * .16, tip = -est.punta, kappa = est.comba;
    U.uBeta.value = beta; U.uTip.value = tip; U.uKappa.value = kappa;
    sobre.visible = est.sobreVisto > 0;
    sobre.position.y = est.sobreY;
    for (const m of tapas) m.visible = est.solapa < .02;
    carta.visible = est.cartaVista > 0;
    carta.position.set(0, est.cartaY, est.cartaZ);
    pivote.rotation.y = libre ? vuelta : 0;
    pivote.scale.setScalar(1 + est.pulso * .045);
    selloPieza.visible = est.selloVisto > 0;
    V.uVuelo.value = est.vuelo; V.uHilo.value = est.hilo * 1.02; V.uLibre.value = est.libre; V.uAdios.value = est.adios;
    V.uBoca.value = Math.max(-150, (est.sobreY + H / 2 - BOCA - est.cartaY) / MM + 60);
    libres.visible = est.libre > 0 && est.libre < 1;
    const deFrente = Math.max(0, Math.cos(pivote.rotation.y + grupo.rotation.y));
    uRayos.uFuerza.value = est.rayos * deFrente * deFrente * (1 - .5 * est.dia); rayos.visible = est.rayos > .004;
    uRayos.uLuz.value.set(Math.sin(t * .5) * 5, 76 + Math.cos(t * .37) * 4);
    fuego.visible = est.cohete > 0 && est.flor < 1;
    if (fuego.visible) {                                      // siempre del mismo tamaño en pantalla, esté donde esté la cámara
      const e = 2 * (dist + 3) * tan;
      fuego.scale.setScalar(e); fuego.position.y = camara.position.y;
      uFuego.uSube.value = est.cohete; uFuego.uFlor.value = est.flor; uFuego.uLado.value = Math.min(.435 * camara.aspect, .34); uFuego.uPx.value = escenario.clientHeight * renderer.getPixelRatio();
    }
    // cada pieza dorada suena al encajar; si varias caen en el mismo fotograma, una detrás de otra
    for (let k = 0; suenan < llegadas.length && llegadas[suenan].v <= est.vuelo; suenan++, k++) {
      const p = llegadas[suenan];
      if (anima && est.vuelo < 1 && k < 4 && window.SONIDO) window.SONIDO.gota(p.tono, p.x * .7, p.letra, k * .028);
    }
    onda.visible = est.onda > 0 && est.onda < 1;
    onda.scale.setScalar(16 + est.onda * 110); onda.material.opacity = (1 - est.onda) * .75;

    // el lacre va en la punta de la solapa; al romperse, las dos mitades flotan junto a la pieza y al final se unen y la sellan
    const roto = est.lacreAbre > 0, k = est.lacreAbre, c = est.lacreSube, j = est.lacreUne;
    const p = roto ? curvaJS(SL, Math.PI, 0, -TENSA) : curvaJS(SL, beta, kappa, tip);
    const alza = .06 * Math.abs(roto ? TENSA : tip);          // el sello es rígido: se separa lo justo del papel curvado
    lacre.visible = est.lacreVisto > 0;
    lacre.position.set(0, est.sobreY * (1 - c) + p.u + Math.sin(p.a) * alza, p.v - Math.cos(p.a) * alza + .002 + U.uInflar.value * Math.max(0, 1 - (2 * p.u / H) ** 2));
    lacre.rotation.x = (p.a - Math.PI) * (1 - c);
    if (c > 0) {                                              // desde donde se rompió hasta su sitio en la pieza
      const meta = [est.cartaY + 20 * MM, est.cartaZ + 1.02 * MM];
      lacre.position.y = mez(lacre.position.y, meta[0], c); lacre.position.z = mez(lacre.position.z, meta[1], c) + (1 - j) * c * .22;
    }
    const abre = k * 2.2 + c * 34, resto = 1 - j;
    mitades.forEach((m, i) => {
      const s = i ? 1 : -1;
      m.position.set(s * abre * resto, s * Math.sin(t * .9) * 2.5 * c * resto + s * 7 * c * resto, (k * 7 + c * 5) * resto);
      m.rotation.set(c * .35 * Math.sin(t * .8 + i) * resto, (s * k * .16 + s * c * .75) * resto, (-s * k * .07 - s * c * .5) * resto);
    });
    matSello.emissiveIntensity = est.lacreLuz;

    dentro.intensity = est.luz;
    // cerrado, la luz se escapa por debajo de la punta; abierto, sale por la boca
    dentro.position.set(0, grupo.position.y + est.sobreY + mez(H / 2 - F * .8, H / 2 + .1, est.solapa), mez(.1, .55, est.solapa));
    halo.material.opacity = est.halo; halo.visible = est.halo > .003;
    halo.position.y = grupo.position.y + est.haloY;
    pasa.intensity = .5 * Math.max(0, 1 - est.pasa * est.pasa);
    pasa.position.set(est.pasa * 1.1, grupo.position.y - est.pasa * .8, .75);

    // de la noche al día
    const d = est.dia;
    renderer.toneMappingExposure = mez(.92, .95, d);
    escena.environmentIntensity = mez(.32, .42, d);
    foco.intensity = mez(2.1, 2.3, d);
    cielo.intensity = mez(.5, .9, d);
    canto.intensity = d * 2.2;
    moverPolvo(dt, t, grupo.position.y + est.sobreY + H / 2 - BOCA);
    renderer.render(escena, camara);
  }

  /* bucle: solo si se ve; en pantallas de 120 Hz, uno de cada dos; si va lento, baja la resolución */
  let corriendo = false, acabado = false, t = 0, previo = 0, suma = 0, cuantos = 0;
  function cuadro(ahora) {
    corriendo = false;
    if (acabado || document.hidden) { previo = 0; return; }
    const ms = previo ? ahora - previo : 16;
    if (previo && ms < 10.5) return seguir();
    previo = ahora;
    suma += ms; cuantos++;
    if (suma > 1500) {
      const media = suma / cuantos; suma = cuantos = 0;
      const nuevo = media > 24 ? Math.max(1, dpr - .25) : media < 17.5 ? Math.min(DPR_MAX, dpr + .25) : dpr;
      if (nuevo !== dpr) { dpr = nuevo; renderer.setPixelRatio(dpr); encuadrar(); }
    }
    const dt = Math.min(.05, ms / 1000);
    t += dt;
    pintar(t, dt);
    seguir();
  }
  function seguir() { if (!corriendo && !acabado && !document.hidden) { corriendo = true; requestAnimationFrame(cuadro); } }
  document.addEventListener("visibilitychange", seguir);

  addEventListener("invitacion:invitado", (ev) => { invitado = ev.detail; caraFrente.pintar(); raiz.classList.add("con-nombre"); });
  const G = window.gsap;
  const vibra = (p) => () => { try { if (navigator.vibrate) navigator.vibrate(p); } catch { /* no todos los móviles */ } };
  const suena = (n, vol) => () => { try { const S = window.SFX; if (S && S.activo && S.activo()) S[n](vol); } catch { /* sin sonido */ } };
  const calido = (n, vol, vel, hz) => () => window.SONIDO && window.SONIDO.tocar(n, vol, 0, vel, 0, hz);
  const avisar = (n) => () => dispatchEvent(new CustomEvent("invitacion:" + n));

  /* ------------------------------------------------ mientras espera: respira, y a veces deja ver que dentro hay luz */
  let gesto = null, turno = null;
  const asoma = (fuerza = 1) => G.timeline()
    .add(suena("papel", .3), .1)
    .to(est, { punta: .5 * fuerza, luz: .1 * fuerza, halo: .1 * fuerza, lacreLuz: .04, duration: 1.3, ease: "sine.inOut" }, 0)
    .to(est, { rx: -.17, duration: 1.3, ease: "sine.inOut" }, 0)
    .to(est, { punta: 0, luz: 0, halo: 0, lacreLuz: 0, rx: -.1, duration: 1.7, ease: "sine.inOut" }, 1.75);
  const mece = () => G.timeline()
    .to(est, { ry: -.1, rz: .01, duration: 2.4, ease: "sine.inOut" }, 0)
    .to(est, { ry: .12, rz: 0, duration: 2.6, ease: "sine.inOut" }, 2.5);
  let par = false;
  function siguiente(espera) {
    turno = G.delayedCall(espera, () => { par = !par; gesto = par ? asoma() : mece(); siguiente(gesto.duration() + 1.6 + Math.random() * 1.6); });
  }
  const parar = () => { if (turno) turno.kill(); if (gesto) gesto.kill(); };
  const anima = G && !quieto;
  if (anima) Object.assign(est, { sube: .5, escala: .5, rx: -.5 });
  const entrada = () => { if (anima && !raiz.classList.contains("abierto")) { G.to(est, { sube: 0, escala: 1, rx: -.1, duration: 2.6, ease: "power3.out" }); siguiente(3.2); } };
  if (raiz.classList.contains("cargado")) entrada(); else addEventListener("invitacion:cargada", entrada, { once: true });
  addEventListener("invitacion:despertar", () => { if (anima) { parar(); G.killTweensOf(est); G.to(est, { sube: 0, escala: 1, ry: .06, rz: 0, duration: 1.2, ease: "sine.inOut" }); gesto = asoma(1.35); siguiente(gesto.duration() + 1.2); } });

  /* ------------------------------------------------ la apertura */
  const T = 9;                                                // cuándo cae el sello
  function apertura() {
    const tl = G.timeline({ defaults: { ease: "sine.inOut" } });
    // el sobre se pone de frente y la luz se junta bajo el lacre
    tl.add(suena("toque"), 0)
      .to(est, { rx: -.04, ry: 0, rz: 0, sube: 0, escala: 1.04, flota: 0, vida: 0, duration: 1.2 }, 0)
      .to(est, { luz: .06, lacreLuz: .16, punta: TENSA, halo: .25, duration: 1.2, ease: "sine.in" }, .1)
      // el lacre se parte y las mitades se quedan flotando
      .add(calido("lacre", 1, .85, 2200), .72).add(vibra(35), 1.25)
      .to(est, { lacreAbre: 1, duration: .6, ease: "power2.out" }, 1.25)
      .to(est, { lacreLuz: 0, escala: 1, duration: .9 }, 1.35)
      .to(est, { lacreSube: 1, duration: 2.6 }, 1.6)
      // el sobre y la pieza no giran en ningún momento: lo único que da vueltas es el remolino de hojas
      .set(est, { cartaVista: 1 }, 1.7)
      .add(calido("solapa", 1, .85, 2000), 1.75)
      .to(est, { punta: .75, duration: .7 }, 1.8)
      .to(est, { solapa: 1, duration: 1.6 }, 2)
      .to(est, { sube: -.24, duration: 1.6 }, 1.9)             // baja un poco: la solapa abierta necesita sitio
      .to(est, { punta: 0, duration: 1.1 }, 2.4)
      .to(est, { comba: .5, duration: .8 }, 2)
      .to(est, { comba: -.1, duration: .8 }, 2.8)
      .to(est, { comba: 0, duration: .8 }, 3.6)
      .add(calido("luz", .9, .75, 1800), 2.5)
      .to(est, { luz: .9, halo: .75, duration: 1.3 }, 2)
      .add(() => { ritmo = gamaBaja ? 14 : 30; }, 2.4)
      // el remolino de hojas sale por la boca y la pieza sube en medio, todavía en blanco
      .to(est, { libre: 1, duration: 6.4, ease: "none" }, 2.7)
      .add(calido("desliza", 1, .8, 1600), 3.3)
      .to(est, { cartaY: .42, duration: 2.2 }, 3.2)
      .to(est, { sobreY: -1.28, duration: 2.2 }, 3.2)
      .to(est, { haloY: .25, duration: 2.2 }, 3.2)
      .to(est, { cartaZ: .62, duration: 1.4 }, 4.7)
      .to(est, { sobreY: -4.4, duration: 1.7, ease: "power1.in" }, 5.3)
      .to(est, { cartaY: 0, sube: 0, duration: 1.8 }, 5.4)
      .to(est, { encuadre: 1, duration: 2.4 }, 4.8)
      .to(est, { rx: 0, duration: 2 }, 5.2)
      .to(est, { luz: 0, duration: 1.2 }, 5.2)
      .set(est, { sobreVisto: 0 }, 7.05)
      // cada hoja y cada letra encuentra su sitio; el filete sube como un hilo
      .to(est, { vuelo: 1, duration: 4.1, ease: "none" }, 4.2)
      .to(est, { hilo: 1, duration: 2.1 }, 6.3)
      .add(() => window.SONIDO && window.SONIDO.viento(5.4), 2.7)
      // muy al fondo sube un fuego artificial, que estalla a la vez que cae el sello
      .to(est, { cohete: 1, duration: 1.75, ease: "none" }, T - 1.75)
      .add(() => window.SONIDO && window.SONIDO.tocar("cohete", .2, 0, .55, .45), T - 1.65)
      .fromTo(est, { flor: 0 }, { flor: 1, duration: 2.6, ease: "none", immediateRender: false }, T)
      .add(() => window.SONIDO && window.SONIDO.tocar("fuego2", .55, 0, .8, .25), T - .1)
      .add(suena("subida"), T - 2.4)
      .to(est, { rayos: .55, duration: 2 }, T - 2.2)
      // el lacre se vuelve a unir y sella la pieza: el único golpe, y la luz sale por el calado
      .to(est, { lacreUne: 1, duration: 1.15, ease: "power3.in" }, T - 1.15)
      .set(est, { lacreVisto: 0, selloVisto: 1 }, T)
      .add(suena("impacto"), T).add(vibra([20, 40, 60]), T)
      .fromTo(est, { pulso: 0 }, { pulso: 1, duration: .1, ease: "power2.out", immediateRender: false }, T)
      .to(est, { pulso: 0, duration: 1.3, ease: "power3.out" }, T + .1)
      .fromTo(est, { onda: 0 }, { onda: 1, duration: 1.5, ease: "power2.out", immediateRender: false }, T)
      .to(est, { rayos: 1.5, duration: .35, ease: "power2.out" }, T)
      .to(est, { rayos: .75, flota: .35, duration: 2.4 }, T + .4)
      .to(est, { halo: .3, haloY: .1, duration: 1.5 }, T - 1.5)
      .fromTo(est, { pasa: -1 }, { pasa: 1, duration: 2.4, immediateRender: false }, T + .1)
      .add(() => { ritmo = 6; }, T)
      .add(() => { vuelta = inercia = 0; libre = true; }, T + .2)
      .add(avisar("revelada"), T + .05);
    return tl;
  }
  function abrir() {
    if (!anima) { Object.assign(est, FINAL); libre = true; avisar("revelada")(); return; }
    parar(); G.killTweensOf(est);
    apertura();
  }
  addEventListener("invitacion:abrir", abrir, { once: true });
  addEventListener("invitacion:amanece", () => { if (anima) G.to(est, { dia: 1, halo: 0, duration: 3.4, ease: "sine.inOut" }); else est.dia = 1; ritmo = 0; });
  addEventListener("invitacion:marcha", () => {               // el dorado vuela, la pieza se despide hacia arriba y se deja de dibujar
    libre = false;
    if (!anima) { acabado = true; return; }
    G.to(est, { rayos: 0, duration: .8 });
    G.to(est, { adios: 1, duration: 1.9, ease: "sine.in" });   // el dorado se va volando hacia el invitado
    G.to(est, { marcha: 1, rx: -.35, duration: 1.7, delay: .35, ease: "power2.in", onComplete: () => { acabado = true; renderer.dispose(); } });
  });

  if (/[?&]depurar/.test(location.search)) window.__sobre = { est, llegadas, apertura, parar, pintar, G, para: () => (acabado = true) };   // solo para pruebas
  await document.fonts.load("500 40px Fraunces").catch(() => {});
  await renderer.compileAsync(escena, camara).catch(() => {});
  pintar(0, 0);
  raiz.classList.add("modelo-listo");
  seguir();
  avisar("lista")();
}
