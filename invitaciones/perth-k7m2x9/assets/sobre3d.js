/* La entrada «sobre» en 3D (Three.js y GSAP): un sobre de pie, con la solapa en arco y sellado con lacre, del que sale
   la pieza «Arco» tal como se imprime (eventos/<slug>/arco.glb, generado con arco_glb.py).
   El lienzo es transparente: detrás está el paisaje de la web, de noche, y amanece con la pieza delante.
   Escucha:  invitacion:cargada, invitacion:despertar (primer toque), invitacion:abrir (segundo), invitacion:amanece, invitacion:marcha
   Lanza:    invitacion:lista, invitacion:revelada (la pieza ya está de frente), invitacion:sin3d
   Todo el movimiento va con curvas suaves y encadenadas: sin golpes, sacudidas ni destellos. */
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
  pieza.add(deParte("fondo", MAT.fondo), deParte("detalle", MAT.detalle));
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
      textoCanvas(g, "For", X(0), Y(-.33), .062 * PX, w);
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
  const texHalo = lienzo2d(256, 256, (g) => {
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, "rgba(255,226,170,.85)"); gr.addColorStop(.35, "rgba(255,205,130,.32)"); gr.addColorStop(1, "rgba(255,190,110,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  });
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), new THREE.MeshBasicMaterial({ map: texHalo, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.position.z = -1.5; halo.scale.setScalar(1.15);
  const N = gamaBaja ? 60 : 110, motas = Array.from({ length: N }, () => ({ v: 0 }));
  const geoM = new THREE.BufferGeometry(), posM = new Float32Array(N * 3), alfaM = new Float32Array(N), tamM = new Float32Array(N);
  geoM.setAttribute("position", new THREE.BufferAttribute(posM, 3));
  geoM.setAttribute("alfa", new THREE.BufferAttribute(alfaM, 1));
  geoM.setAttribute("tam", new THREE.BufferAttribute(tamM, 1));
  const matM = new THREE.ShaderMaterial({
    uniforms: { px: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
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
    rx: -.1, ry: .3, rz: -.02, sube: 0, escala: 1, flota: 1, vida: 1,
    sobreY: 0, sobreVisto: 1, solapa: 0, punta: 0, comba: 0,
    lacreAbre: 0, lacreCae: 0, lacreLuz: 0, lacreVisto: 1,
    ...CARTA_DENTRO, cartaVista: 0, giro: 0, encuadre: 0, marcha: 0,
    luz: 0, halo: 0, haloY: .7, pasa: -1, dia: 0,
  };
  const FINAL = { rx: 0, ry: 0, rz: 0, vida: 0, sobreVisto: 0, lacreVisto: 0, cartaVista: 1, cartaY: 0, cartaZ: .62, encuadre: 1, solapa: 1 };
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
    pivote.rotation.y = est.giro + (libre ? vuelta : 0);

    // el lacre va en la punta de la solapa hasta que se parte; luego cada mitad cae por su lado
    const roto = est.lacreAbre > 0, k = est.lacreAbre, c = est.lacreCae;
    const p = roto ? curvaJS(SL, Math.PI, 0, -TENSA) : curvaJS(SL, beta, kappa, tip);
    const alza = .06 * Math.abs(roto ? TENSA : tip);          // el sello es rígido: se separa lo justo del papel curvado
    lacre.visible = est.lacreVisto > 0;
    lacre.position.set(0, est.sobreY + p.u + Math.sin(p.a) * alza, p.v - Math.cos(p.a) * alza + .002 + U.uInflar.value * Math.max(0, 1 - (2 * p.u / H) ** 2));
    lacre.rotation.x = p.a - Math.PI;
    mitades.forEach((m, i) => {
      const s = i ? 1 : -1;
      m.position.set(s * (k * 2.2 + c * 14), -c * c * 190, k * 2 + Math.sin(c * Math.PI / 2) * 60);
      m.rotation.set(c * 1.1, s * (k * .16 + c * .9), -s * (k * .07 + c * .75));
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
  const suena = (n, vol) => () => { try { const S = window.SFX; if (S && S.activo && S.activo()) S[n](vol); } catch { /* sin sonido */ } };
  const avisar = (n) => () => dispatchEvent(new CustomEvent("invitacion:" + n));

  /* ------------------------------------------------ mientras espera: respira, y a veces deja ver que dentro hay luz */
  let gesto = null, turno = null;
  const asoma = (fuerza = 1) => G.timeline()
    .add(suena("papel", .3), .1)
    .to(est, { punta: .5 * fuerza, luz: .1 * fuerza, halo: .1 * fuerza, lacreLuz: .04, duration: 1.3, ease: "sine.inOut" }, 0)
    .to(est, { rx: -.17, duration: 1.3, ease: "sine.inOut" }, 0)
    .to(est, { punta: 0, luz: 0, halo: 0, lacreLuz: 0, rx: -.1, duration: 1.7, ease: "sine.inOut" }, 1.75);
  const mece = () => G.timeline()
    .to(est, { ry: -.24, rz: .02, duration: 2.2, ease: "sine.inOut" }, 0)
    .to(est, { ry: .3, rz: -.02, duration: 2.6, ease: "sine.inOut" }, 2.5);
  let par = false;
  function siguiente(espera) {
    turno = G.delayedCall(espera, () => { par = !par; gesto = par ? asoma() : mece(); siguiente(gesto.duration() + 1.6 + Math.random() * 1.6); });
  }
  const parar = () => { if (turno) turno.kill(); if (gesto) gesto.kill(); };
  const anima = G && !quieto;
  if (anima) Object.assign(est, { sube: -.5, escala: .86, rx: -.5 });
  const entrada = () => { if (anima && !raiz.classList.contains("abierto")) { G.to(est, { sube: 0, escala: 1, rx: -.1, duration: 2.4, ease: "power2.out" }); siguiente(2.8); } };
  if (raiz.classList.contains("cargado")) entrada(); else addEventListener("invitacion:cargada", entrada, { once: true });
  addEventListener("invitacion:despertar", () => { if (anima) { parar(); G.killTweensOf(est); G.to(est, { sube: 0, escala: 1, ry: .1, rz: 0, duration: 1.2, ease: "sine.inOut" }); gesto = asoma(1.35); siguiente(gesto.duration() + 1.2); } });

  /* ------------------------------------------------ la apertura */
  const T = 9.4;                                              // cuándo queda la pieza de frente
  function apertura() {
    const tl = G.timeline({ defaults: { ease: "sine.inOut" } });
    // el sobre se pone de frente y la luz se junta bajo el lacre
    tl.add(suena("toque"), 0)
      .to(est, { rx: -.04, ry: 0, rz: 0, sube: 0, escala: 1, flota: .35, vida: 0, duration: 1.4 }, 0)
      .to(est, { luz: .05, lacreLuz: .06, punta: TENSA, duration: 1.5, ease: "sine.in" }, .1)
      // el lacre se abre por la grieta y sus dos mitades se sueltan sin prisa
      .add(suena("lacre"), 1.45)
      .to(est, { lacreAbre: 1, duration: .7, ease: "power2.out" }, 1.5)
      .to(est, { lacreLuz: 0, duration: .9 }, 1.6)
      .to(est, { lacreCae: 1, duration: 1.7, ease: "power1.in" }, 1.95)
      .set(est, { lacreVisto: 0 }, 3.7)
      // de lado, para ver cómo se desenrolla la solapa y aparece el forro de olivo
      .to(est, { ry: .42, rx: -.13, duration: 1.7 }, 1.7)
      .set(est, { cartaVista: 1 }, 2)
      .add(suena("solapa"), 2.2)
      .to(est, { punta: .75, duration: .9 }, 2.35)
      .to(est, { solapa: 1, duration: 2 }, 2.6)
      .to(est, { sube: -.24, duration: 1.8 }, 2.5)             // baja un poco: la solapa abierta necesita sitio
      .to(est, { punta: 0, duration: 1.3 }, 3)
      .to(est, { comba: .5, duration: 1 }, 2.5)
      .to(est, { comba: -.1, duration: .9 }, 3.5)
      .to(est, { comba: 0, duration: .9 }, 4.4)
      .add(suena("luz"), 3)
      .to(est, { luz: .7, halo: .5, duration: 1.8 }, 2.6)
      .add(() => { ritmo = gamaBaja ? 10 : 18; }, 3)
      // la pieza sube de pie mientras el sobre baja: un solo gesto
      .add(suena("desliza"), 4.2)
      .to(est, { cartaY: .42, duration: 2.7 }, 4.1)
      .to(est, { sobreY: -1.28, duration: 2.7 }, 4.1)
      .to(est, { haloY: .25, duration: 2.7 }, 4.1)
      .to(est, { ry: -.22, rx: -.04, duration: 2 }, 4.3)
      // ya fuera, viene hacia delante; el sobre se va y el brillo recorre el dorado
      .to(est, { cartaZ: .62, duration: 1.7 }, 5.9)
      .to(est, { sobreY: -4.4, duration: 1.9, ease: "power1.in" }, 6.6)
      .to(est, { cartaY: 0, sube: 0, duration: 2 }, 6.7)
      .to(est, { encuadre: 1, duration: 2.6 }, 6)
      .to(est, { ry: 0, rx: 0, duration: 2.2 }, 6.4)
      .to(est, { luz: 0, duration: 1.4 }, 6.3)
      .to(est, { halo: .3, haloY: .1, flota: 1, duration: 1.8 }, 6.8)
      .set(est, { sobreVisto: 0 }, 8.55)
      .fromTo(est, { pasa: -1 }, { pasa: 1, duration: 2.4, immediateRender: false }, T - 1.1)
      .add(() => { ritmo = 5; }, T - 1)
      .add(() => { vuelta = inercia = 0; libre = true; }, T)
      .add(avisar("revelada"), T);
    // Premium: da una vuelta completa, despacio, para ver la luz pasar por el calado
    if (raiz.classList.contains("con-apertura")) tl.to(est, { giro: Math.PI * 2, duration: T - 6.4, ease: "sine.inOut" }, 6.4);
    return tl;
  }
  function abrir() {
    if (!anima) { Object.assign(est, FINAL); libre = true; avisar("revelada")(); return; }
    parar(); G.killTweensOf(est);
    apertura();
  }
  addEventListener("invitacion:abrir", abrir, { once: true });
  addEventListener("invitacion:amanece", () => { if (anima) G.to(est, { dia: 1, halo: 0, duration: 4, ease: "sine.inOut" }); else est.dia = 1; ritmo = 0; });
  addEventListener("invitacion:marcha", () => {               // se despide hacia arriba y se deja de dibujar
    libre = false;
    if (anima) G.to(est, { marcha: 1, rx: -.35, duration: 2, ease: "power2.in", onComplete: () => { acabado = true; renderer.dispose(); } });
    else acabado = true;
  });

  if (/[?&]depurar/.test(location.search)) window.__sobre = { est, apertura, parar, pintar, G, para: () => (acabado = true) };   // solo para pruebas
  await document.fonts.load("500 40px Fraunces").catch(() => {});
  await renderer.compileAsync(escena, camara).catch(() => {});
  pintar(0, 0);
  raiz.classList.add("modelo-listo");
  seguir();
  avisar("lista")();
}
