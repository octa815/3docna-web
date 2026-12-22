/* Invitación de boda v4, «El arco»: la puerta, el viaje por el día, pétalos y fuegos. Sin librerías.
   La confirmación está en confirmacion.js y el sonido en sonido.js. */
(() => {
  const raiz = document.documentElement;
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const S = () => window.SONIDO || { despertar() {}, tocar() {}, musica() {}, suena: () => false };
  const limita = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const suave = (x) => { x = limita(x); return x * x * (3 - 2 * x); };

  /* ------------------------------------------------ LETRAS QUE ENTRAN UNA A UNA */
  function partir(el) {   // cada letra en su <span>; el lector de pantalla lee la frase entera
    if (quieto || el._letras) return;
    const texto = el.textContent.trim();
    el._letras = [];
    const lee = document.createElement("span"), ve = document.createElement("span");
    lee.className = "oculto"; lee.textContent = texto; ve.setAttribute("aria-hidden", "true"); ve.style.display = "inline";
    texto.split(/\s+/).forEach((palabra, i) => {
      if (i) ve.append(" ");
      const w = document.createElement("span"); w.className = "palabra";
      for (const l of palabra) { const s = document.createElement("span"); s.className = "letra"; s.textContent = l; w.append(s); el._letras.push(s); }
      ve.append(w);
    });
    el.replaceChildren(lee, ve);
  }
  function escribir(el, espera = 0, salto = 42) {
    (el._letras || []).forEach((s, i) => s.animate([{ opacity: 0, transform: "translateY(.55em) rotate(7deg)" }, { opacity: 1, transform: "none" }],
      { duration: 850, delay: espera + i * salto, easing: "cubic-bezier(.2,.75,.25,1)", fill: "backwards" }));
  }
  function asomar(els, espera = 0) {
    if (!quieto) els.forEach((el, i) => el.animate([{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "none" }], { duration: 900, delay: espera + i * 130, easing: "cubic-bezier(.2,.75,.25,1)", fill: "backwards" }));
  }

  /* ------------------------------------------------ EL VIAJE */
  const viaje = $(".viaje"), escena = $(".escena"), camara = $(".camara"), dia = $(".tierra-dia");
  const textos = $(".textos"), portada = $(".portada"), pasos = $$(".paso"), reloj = $(".reloj"), seguir = $(".seguir");
  const horas = viaje.dataset.horas.split(",").map(Number);
  const n = pasos.length;
  const nombres = $$("h1 > span", portada), resto = [...portada.children].filter((x) => x.tagName !== "H1");
  [...nombres, ...pasos.map((p) => $("h3", p))].forEach(partir);
  function presentar(espera) {   // la portada: los nombres letra a letra y luego la fecha
    nombres.forEach((s, i) => escribir(s, espera + i * 330, 60));
    asomar(resto, espera + 950);
  }
  // los montes se repiten para que no se acaben en pantallas anchas, y todo el suelo tiene una copia de noche encima
  const sierra = $(".sierra", dia);
  sierra.append(sierra.firstElementChild.cloneNode(true), sierra.firstElementChild.cloneNode(true));
  // en pantallas anchas se ve más allá de la primera y la última estación: se prolonga el campo
  const mundo = $(".mundo", dia);
  for (const i of [-2, -1, n, n + 1]) {
    const c = document.createElement("div");
    c.className = "sitio";
    c.append($("#campo").content.cloneNode(true));
    c.style.setProperty("--i", i);
    mundo.append(c);
  }
  const noche = dia.cloneNode(true);
  noche.className = "tierra tierra-noche";
  camara.append(noche);
  const mundos = $$(".mundo"), sierras = $$(".sierra"), trozos = $$(".sitio").map((el) => ({ el, i: Number(el.style.getPropertyValue("--i")) }));
  const capa = Object.fromEntries(["cielo-tarde", "cielo-ocaso", "cielo-noche", "estrellas", "sol", "luna", "nubes"].map((k) => [k, $("." + k)]));

  // altura del sol (grados) a esa hora local, en el sitio y el día de la boda
  const [fecha, zona] = [viaje.dataset.inicio.slice(0, 10), viaje.dataset.inicio.slice(19)];
  const huso = zona && zona !== "Z" ? (zona[0] === "-" ? -1 : 1) * (Number(zona.slice(1, 3)) * 60 + Number(zona.slice(4, 6))) : 0;
  const lat = viaje.dataset.lat * Math.PI / 180, lon = Number(viaje.dataset.lon);
  const [an, me, di] = fecha.split("-").map(Number);
  const orden = Math.round((Date.UTC(an, me - 1, di) - Date.UTC(an, 0, 1)) / 864e5) + 1;
  function alturaSol(min) {
    const b = 2 * Math.PI * (orden + min / 1440 - 81) / 365;
    const eot = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
    const decl = 23.45 * Math.sin(b) * Math.PI / 180;
    const h = ((min - huso + 4 * lon + eot) / 4 - 180) * Math.PI / 180;
    return Math.asin(Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(h)) * 180 / Math.PI;
  }

  let alba = 1, modo = "", alto = 0, ancho = 0, actual = 0, ultimo = -1, pedido = 0, cerca = -1;
  const pon = (el, v) => { v = v.toFixed(3); if (el._o !== v) { el._o = v; el.style.opacity = v; } };

  function pintar(t) {
    const i = Math.min(Math.floor(t), n), f = t - i;
    const k = suave((f - .22) / .56);                    // se para en cada hora y luego viaja a la siguiente
    const lugar = i + k;                                  // 0 = portada, 1..n = pasos
    const camX = Math.max(0, lugar - 1) - .16 * Math.min(1, ancho / alto * 2) * (1 - Math.min(1, lugar));   // en la portada la ermita queda a la derecha
    const u = alto / 1000, x = (camX * 900 + 450) * u - ancho / 2;
    for (const m of mundos) m.style.transform = `translate3d(${(-x).toFixed(1)}px,0,0)`;
    for (const m of sierras) m.style.transform = `translate3d(${(-x * .16).toFixed(1)}px,0,0)`;
    const margen = raiz.classList.contains("puerta-cerrada") ? ancho * 1.2 : 40;
    for (const s of trozos) {
      const a = s.i * 900 * u - x;
      s.el.classList.toggle("lejos", a > ancho + margen || a + 902 * u < -margen);
    }
    const aqui = Math.max(0, Math.round(lugar) - 1);
    if (!raiz.classList.contains("puerta-cerrada")) for (const s of trozos) s.el.classList.toggle("cerca", s.i === aqui);
    // la hora corre entre un paso y el siguiente
    const h0 = i === 0 ? horas[0] - 60 : horas[i - 1], h1 = i >= n ? horas[n - 1] : horas[i];
    let min = h0 + (h1 - h0) * k;
    if (alba < 1) min = 290 + (min - 290) * alba;         // entrada «sobre»: se llega de noche y amanece
    const hora = Math.round(min / 5) * 5;
    const txt = (Math.floor(hora / 60) % 12 || 12) + ":" + String(hora % 60).padStart(2, "0"); reloj.dataset.m = Math.floor(hora / 60) % 24 < 12 ? "am" : "pm";
    if (reloj.textContent !== txt) reloj.textContent = txt;
    const sol = alturaSol(min);
    pon(capa["cielo-tarde"], 1 - suave((sol - 12) / 34));
    pon(capa["cielo-ocaso"], 1 - suave((sol + 1) / 11));
    const osc = 1 - suave((sol + 11) / 12);
    pon(capa["cielo-noche"], osc);
    pon(capa.nubes, .85 * suave((sol - 2) / 22));
    capa.nubes.style.visibility = sol < 2 ? "hidden" : "";
    pon(capa.estrellas, suave((osc - .5) * 2));
    pon(noche, 1 - suave((sol + 7) / 14));
    noche.style.visibility = noche._o === "0.000" ? "hidden" : "";
    dia.style.visibility = noche._o === "1.000" ? "hidden" : "";
    const sx = ancho * (.9 - .16 * suave((45 - sol) / 45)), sy = alto * (.66 - .57 * limita(sol / 72, -.4, 1));
    capa.sol.style.transform = `translate3d(${sx.toFixed(1)}px,${sy.toFixed(1)}px,0)`;
    pon(capa.sol, suave((sol + 9) / 6));
    capa.luna.style.transform = `translate3d(${(ancho * .82).toFixed(1)}px,${(alto * (.46 - .1 * osc)).toFixed(1)}px,0)`;
    pon(capa.luna, suave((osc - .6) / .4));
    viaje.classList.toggle("es-noche", sol < 6);
    if (modo === "viajando") {
      const o = (j) => 1 - suave((Math.abs(lugar - j) - .12) / .26);
      pon(portada, o(0)); portada.classList.toggle("activo", o(0) > .5);
      pon(seguir, limita(1 - t * 4));
      pon(reloj, suave((lugar - .45) / .4));
      pasos.forEach((p, j) => {
        const v = o(j + 1);
        pon(p, v); p.classList.toggle("activo", v > .5);
        p.style.transform = `translate3d(0,${((j + 1 - lugar) * 34).toFixed(1)}px,0)`;
      });
      const c = Math.round(lugar);
      if (c !== cerca) { if (c > 0) { const p = pasos[c - 1]; escribir($("h3", p), 120); asomar([...p.children].filter((x) => x.tagName !== "H3"), 380); }
        if (c === n && cerca >= 0 && osc > .8 && viaje.getBoundingClientRect().bottom > alto * .6) fuegos(4); cerca = c; }
    }
  }
  const paso = () => alto * .95;                          // cuánto scroll hay entre hora y hora
  const meta = () => (modo === "viajando" ? limita(-viaje.getBoundingClientRect().top / paso(), 0, n) : 0);
  function cuadro() {
    pedido = 0;
    const m = meta();
    actual += (m - actual) * .14;                         // la cámara llega siempre con suavidad
    if (Math.abs(m - actual) < .0008) actual = m;
    if (actual !== ultimo) { ultimo = actual; pintar(actual); }
    if (actual !== m) pedir();
  }
  const pedir = () => { if (!pedido) pedido = requestAnimationFrame(cuadro); };
  function medir() {
    const nuevo = quieto || innerHeight < 520 ? "lista" : "viajando";
    if (nuevo !== modo) { viaje.classList.remove("lista", "viajando"); viaje.classList.add(modo = nuevo); }
    if (modo === "lista") for (const el of [portada, reloj, seguir, ...pasos]) { el.style.opacity = el.style.transform = ""; el._o = null; }
    alto = escena.offsetHeight; ancho = escena.offsetWidth;
    // los dibujos miden en svh; en píxeles exactos, para que coincidan con la escena
    viaje.style.height = modo === "viajando" ? `${Math.round(paso() * n + alto * 1.12)}px` : "";
    const u = alto / 1000;
    for (const s of trozos) { s.el.style.width = `${902 * u}px`; s.el.style.left = `${s.i * 900 * u}px`; }
    sierras.forEach((s) => [...s.children].forEach((v, j) => { v.style.width = `${2002 * u}px`; v.style.left = `${(j * 2000 - 700) * u}px`; }));
    ultimo = -1;
    encuadrar(); pedir();
  }
  let anchoPrevio = 0;
  addEventListener("resize", () => { if (innerWidth !== anchoPrevio || Math.abs(escena.offsetHeight - alto) > 2 || innerHeight < 520) { anchoPrevio = innerWidth; medir(); } });
  addEventListener("scroll", pedir, { passive: true });
  const irAPaso = (i) => scrollTo({ top: viaje.offsetTop + i * paso(), behavior: "auto" });
  pasos.forEach((p, j) => p.addEventListener("focusin", () => { if (modo === "viajando" && Math.round(actual) !== j + 1) irAPaso(j + 1); }));   // con teclado
  portada.addEventListener("focusin", () => { if (modo === "viajando" && actual > .5) irAPaso(0); });

  /* ------------------------------------------------ LA PUERTA */
  const puerta = $("#puerta"), conSobre = puerta.dataset.entrada === "sobre", abrir = $("#abrir"), pieza = $(".pieza"), barra = $(".barra");
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  // con la puerta cerrada, el paisaje se ve pequeño y centrado en la ventana del arco
  function encuadrar() {
    if (conSobre || !raiz.classList.contains("puerta-cerrada")) { camara.style.transform = ""; return; }
    const r = pieza.getBoundingClientRect();
    if (!r.width) return;
    const e = r.width * .62 / (alto * .36);
    camara.style.transform = `translate(${(r.left + r.width / 2 - ancho / 2).toFixed(1)}px,${(r.top + r.height * .345 - alto * .66).toFixed(1)}px) scale(${e.toFixed(3)})`;
  }
  const fuera = [...document.querySelectorAll("main, .barra")];
  function cerrarPuerta() {
    scrollTo(0, 0);
    actual = 0; ultimo = -1;
    puerta.hidden = false; puerta.classList.remove("abriendo", "puerta-lista");
    raiz.classList.remove("barra-fuera");
    raiz.classList.add("puerta-cerrada");
    fuera.forEach((m) => (m.inert = true));
    camara.getAnimations().forEach((a) => a.cancel());
    portada.getAnimations().forEach((a) => a.cancel());
    encuadrar(); pedir();
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => puerta.classList.add("puerta-lista"));
  }
  function dentro(foco) {
    puerta.hidden = true; textos.style.visibility = "";
    raiz.classList.remove("puerta-cerrada");
    raiz.classList.add("barra-fuera");
    fuera.forEach((m) => (m.inert = false));
    camara.style.transform = "";
    ultimo = -1; pedir();
    if (foco) { const h = $("h1"); h.tabIndex = -1; h.style.outline = "none"; h.focus({ preventScroll: true }); }
  }
  function abrirPuerta() {
    if (puerta.classList.contains("abriendo")) return;
    const s = S();
    s.despertar();
    puerta.classList.remove("puerta-lista");
    puerta.classList.add("abriendo");
    s.tocar("toque", .6); s.tocar("lacre", 1.2, .22);
    s.musica(true, 6);
    if (quieto) return dentro(true);
    s.tocar("desliza", .7, 1); s.tocar("luz", .6, 1.9);
    const desde = camara.style.transform || "none";
    camara.animate([{ transform: desde }, { transform: "translate(0px,0px) scale(1)" }], { duration: 3000, delay: 1750, easing: "cubic-bezier(.6,0,.35,1)", fill: "both" });
    presentar(4000);
    seguir.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1200, delay: 5600, fill: "backwards" });
    setTimeout(() => petalos(34), 3300);
    setTimeout(() => (textos.style.visibility = "visible"), 3900);
    setTimeout(() => { camara.getAnimations().forEach((a) => a.cancel()); dentro(true); }, 4800);
  }
  function amanecer(ms) {
    const t0 = performance.now();
    const cuadro = (t) => { alba = suave((t - t0) / ms); ultimo = -1; pintar(actual); if (alba < 1) requestAnimationFrame(cuadro); };
    alba = 0; pintar(actual); requestAnimationFrame(cuadro);
  }
  function anochecer() { alba = 0; ultimo = -1; pintar(actual); }     // la entrada «sobre» empieza de noche
  function titulos(retraso) {
    textos.style.visibility = "visible";
    presentar(retraso);
    seguir.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1200, delay: retraso + 1700, fill: "backwards" });
  }
  window.INVITACION = { dentro, amanecer, anochecer, titulos, petalos: (n) => petalos(n), alBoton: (ms) => alBoton(ms) };
  if (!conSobre) puerta.addEventListener("click", abrirPuerta);
  $("#reabrir").addEventListener("click", () => {
    if (conSobre) { history.replaceState(null, "", location.pathname + location.search); location.reload(); return; }   // el sobre 3D se monta una vez por carga
    cerrarPuerta(); abrir.focus({ preventScroll: true }); });

  // accesos rápidos: se apartan mientras se rellena el formulario
  const confirmar = $("#confirmar");
  if ("IntersectionObserver" in window) new IntersectionObserver(([x]) => {
    if (!raiz.classList.contains("puerta-cerrada")) raiz.classList.toggle("barra-fuera", !x.isIntersecting);
  }, { rootMargin: "-35% 0px -20% 0px" }).observe(confirmar);
  document.addEventListener("click", (ev) => {
    const a = ev.target.closest('a[href^="#"]');
    const d = a && document.getElementById(a.hash.slice(1));
    if (!d) return;
    ev.preventDefault();
    const ir = () => {
      d.scrollIntoView();   // sin recorrer la página: atravesar todo el día a la carrera marearía
      const h = $("h2", d); if (h) { h.tabIndex = -1; h.style.outline = "none"; h.focus({ preventScroll: true }); }
    };
    if (d === confirmar && !quieto) pasoArco(ir); else ir();
  });
  /* Paso a la confirmación: sube un arco como el de la pieza, rodeado de hojas doradas, y al pasar deja el formulario. */
  let pasando = false;
  function pasoArco(ir) {
    if (pasando) return;
    pasando = true;
    const arco = document.createElement("div");
    arco.className = "arco-paso"; arco.setAttribute("aria-hidden", "true");
    arco.append($("#corona").content.cloneNode(true));
    document.body.append(arco);
    const alto = arco.offsetHeight, ms = 1700;
    arco.animate([{ transform: `translateY(${innerHeight}px)` }, { transform: `translateY(${-alto}px)` }], { duration: ms, easing: "cubic-bezier(.45,.05,.4,1)", fill: "both" }).onfinish = () => { arco.remove(); pasando = false; };
    hojasConArco(arco, 46);
    if (S().suena()) S().tocar("desliza", .5);
    // el cambio se hace cuando el arco tapa toda la pantalla
    const mira = () => { const r = arco.getBoundingClientRect(); if (r.top + innerWidth * .75 <= 0) ir(); else requestAnimationFrame(mira); };
    requestAnimationFrame(mira);
  }

  /* ------------------------------------------------ PÉTALOS Y FUEGOS */
  const lienzo = $(".aire"), cx = lienzo.getContext("2d");
  const estilo = getComputedStyle(raiz), color = (k) => estilo.getPropertyValue(k).trim();
  let volando = [], chispas = [], hojas = [], corriendo = false, previo = 0;
  function arrancar() {
    if (corriendo || quieto) return;
    const e = Math.min(2, devicePixelRatio || 1);
    lienzo.width = innerWidth * e; lienzo.height = innerHeight * e;
    cx.setTransform(e, 0, 0, e, 0, 0);
    lienzo.style.display = "block";
    corriendo = true; previo = performance.now();
    requestAnimationFrame(volar);
  }
  function petalos(cuantos) {
    const tonos = ["#FFFFFF", "#FBE3E0", "#F6CFCB", color("--lacre-cla")];
    for (let i = 0; i < cuantos; i++) volando.push({ x: Math.random() * innerWidth * 1.2 - innerWidth * .1, y: -30 - Math.random() * innerHeight * .9, v: 55 + Math.random() * 50, a: Math.random() * 6, g: .6 + Math.random(), r: 6 + Math.random() * 6, c: tonos[i % 4] });
    arrancar();
  }
  // hojas doradas: van de un sitio a otro dando vueltas (t de 0 a 1); "sitio" dice dónde están en cada momento
  function hoja(retraso, dura, sitio, alLlegar) { hojas.push({ t: -retraso / dura, dura, sitio, alLlegar, r: 9 + Math.random() * 7, a: Math.random() * 6, g: 2 + Math.random() * 3 }); arrancar(); }
  function alBoton(espera) {
    const boton = $(".barra-si"), barra = $(".barra");
    if (quieto || !boton) return;
    setTimeout(() => {
      const b = boton.getBoundingClientRect(), x1 = b.left + b.width / 2, y1 = innerHeight - 12 - barra.offsetHeight / 2;
      let primera = true;
      for (let i = 0; i < 40; i++) {
        const f = i / 40 * 6.283, x0 = innerWidth / 2 + Math.cos(f) * innerWidth * (.3 + Math.random() * .35), y0 = innerHeight * (.05 + Math.random() * .4), fin = x1 + (Math.random() - .5) * b.width * .8;
        hoja(i * 26, 1500 + Math.random() * 500, (t) => {
          const k = suave(t), giro = f + t * 5, r = (1 - k) * Math.min(150, innerWidth * .28) * Math.sin(Math.PI * Math.min(1, t * 1.4 + .1));
          return [x0 + (fin - x0) * k + Math.cos(giro) * r, y0 + (y1 - y0) * k * k + Math.sin(giro) * r * .5];
        }, () => {
          if (S().suena()) S().gota(i / 40, (fin / innerWidth - .5) * 1.2, false, 0, .8);
          if (!primera) return;
          primera = false;
          boton.animate([{ transform: "none", boxShadow: "0 0 0 0 " + color("--detalle") }, { transform: "scale(1.045)", offset: .3 }, { transform: "none", boxShadow: "0 0 0 18px transparent" }], { duration: 1500, easing: "ease-out" });
          if (S().suena()) S().tocar("brillo", .35);
        });
      }
    }, espera);
  }
  function hojasConArco(arco, cuantas) {                      // acompañan el borde del arco mientras sube
    for (let i = 0; i < cuantas; i++) {
      const f = Math.random(), sep = 6 + Math.random() * 70, fase = Math.random() * 6.3;
      let ultimo = null;
      hoja(0, 1700, (t) => {
        if (arco.isConnected) { const r = arco.getBoundingClientRect(); ultimo = [r.left + r.width / 2, r.top + r.width / 2, r.width / 2]; }
        const [cx0, cy0, R] = ultimo, a = Math.PI * (1.02 + .96 * f) + Math.sin(t * 5 + fase) * .22, d = R + sep * (.5 + t);
        return [cx0 + Math.cos(a) * d, cy0 + Math.sin(a) * d];
      });
    }
  }
  function fuegos(cuantos) {
    if (quieto) return;
    const tonos = ["#FFE39A", "#FFFFFF", "#FFB3A0", "#BFD4FF"];
    for (let k = 0; k < cuantos; k++) setTimeout(() => {
      const x = innerWidth * (.35 + Math.random() * .55), y = innerHeight * (.1 + Math.random() * .3), c = tonos[k % 4];
      for (let i = 0; i < 46; i++) { const a = i / 46 * Math.PI * 2, v = (i % 2 ? 95 : 62) + Math.random() * 14; chispas.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, c }); }
      if (S().suena()) S().tocar("fuego" + (1 + k % 3), .3, .1, 1, (x / innerWidth - .5));
      arrancar();
    }, 300 + k * 1100);
  }
  function volar(t) {
    const dt = Math.min(.05, (t - previo) / 1000); previo = t;
    cx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of volando) {
      p.y += p.v * dt; p.a += p.g * dt; p.x += Math.sin(p.a * 1.3) * 26 * dt;
      cx.save(); cx.translate(p.x, p.y); cx.rotate(p.a); cx.scale(1, .45 + .5 * Math.abs(Math.sin(p.a * 1.7)));
      cx.fillStyle = p.c; cx.beginPath(); cx.moveTo(0, -p.r); cx.bezierCurveTo(p.r, -p.r * .6, p.r * .8, p.r, 0, p.r); cx.bezierCurveTo(-p.r * .8, p.r, -p.r, -p.r * .6, 0, -p.r); cx.fill(); cx.restore();
    }
    for (const h of hojas) {
      h.t += dt * 1000 / h.dura; h.a += h.g * dt;
      if (h.t < 0) continue;
      if (h.t >= 1) { if (h.alLlegar) h.alLlegar(); continue; }
      const [x, y] = h.sitio(h.t), luz = Math.sin(h.a * 1.9);
      cx.save(); cx.globalAlpha = Math.min(1, h.t * 8, (1 - h.t) * 8); cx.translate(x, y); cx.rotate(h.a); cx.scale(.35 + .65 * Math.abs(luz), 1);
      cx.fillStyle = luz > 0 ? color("--detalle") : color("--detalle-osc"); cx.beginPath(); cx.moveTo(0, -h.r); cx.quadraticCurveTo(h.r * .62, -h.r * .1, 0, h.r); cx.quadraticCurveTo(-h.r * .62, -h.r * .1, 0, -h.r); cx.fill(); cx.restore();
    }
    for (const c of chispas) {
      c.t += dt; const f = Math.exp(-1.6 * dt); c.vx *= f; c.vy = c.vy * f + 16 * dt; c.x += c.vx * dt; c.y += c.vy * dt;
      cx.globalAlpha = limita(1.9 - c.t, 0, 1); cx.fillStyle = c.c; cx.beginPath(); cx.arc(c.x, c.y, 2, 0, 7); cx.fill();
    }
    cx.globalAlpha = 1;
    volando = volando.filter((p) => p.y < innerHeight + 20); chispas = chispas.filter((c) => c.t < 1.9); hojas = hojas.filter((h) => h.t < 1);
    if (volando.length || chispas.length || hojas.length) requestAnimationFrame(volar);
    else { corriendo = false; lienzo.style.display = "none"; }
  }
  addEventListener("invitacion:confirmada", () => { petalos(60); if (S().suena()) S().tocar("brillo", .6); });
  addEventListener("invitacion:respondida", () => $$("[data-confirmar]").forEach((a) => (a.textContent = "See my reply")));
  addEventListener("invitacion:invitado", (ev) => { const p = $("#puerta-para"); p.textContent = "For " + ev.detail; p.hidden = false; });

  /* ------------------------------------------------ AL LLEGAR A CADA SECCIÓN
     El contenido está siempre ahí; al asomar en pantalla, entra con un movimiento corto y una sola vez. */
  if (!quieto && "IntersectionObserver" in window) {
    const titulos = [$(".historia-frase"), ...$$(".banda h2")].filter(Boolean);
    const arcos = $$(".paleta span");
    const ver = new IntersectionObserver((es) => es.forEach(({ isIntersecting, target: t }) => {
      if (!isIntersecting) return;
      ver.unobserve(t);
      if (t.classList.contains("paleta")) arcos.forEach((a, i) => a.animate([{ transform: "scaleY(.05)" }, { transform: "scaleY(1)" }], { duration: 1300, delay: i * 140, easing: "cubic-bezier(.2,.75,.25,1)", fill: "backwards" }));
      else if (t.classList.contains("vienes")) $$("label", t).forEach((a, i) => a.animate([{ opacity: 0, transform: "translateY(60px)" }, { opacity: 1, transform: "none" }], { duration: 1100, delay: i * 160, easing: "cubic-bezier(.2,.75,.25,1)", fill: "backwards" }));
      else escribir(t, 0, t.classList.contains("historia-frase") ? 16 : 34);
    }), { rootMargin: "0px 0px -8% 0px" });
    titulos.forEach((t) => { partir(t); ver.observe(t); });
    [$(".paleta"), $(".vienes")].forEach((x) => x && ver.observe(x));
    arcos.forEach((a) => (a.style.transformOrigin = "50% 100%"));
  }
  addEventListener("invitacion:confirmada", () => {   // los anillos se dibujan
    if (!quieto) $$(".anillos circle").forEach((x, i) => { const l = x.getTotalLength(); x.style.strokeDasharray = l; x.animate([{ strokeDashoffset: l }, { strokeDashoffset: 0 }], { duration: 1500, delay: 300 + i * 500, easing: "ease-in-out", fill: "backwards" }); });
  });

  /* ------------------------------------------------ DETALLES */
  const cuenta = $(".cuenta");
  const dias = Math.round((Date.UTC(an, me - 1, di) - (() => { const h = new Date(); return Date.UTC(h.getFullYear(), h.getMonth(), h.getDate()); })()) / 864e5);
  cuenta.textContent = dias > 1 ? `${dias} days to go` : dias === 1 ? "It’s tomorrow" : dias === 0 ? "It’s today!" : "Thank you for coming!";
  $$("[data-copiar]").forEach((b) => b.addEventListener("click", async () => {
    const antes = b.textContent;
    try { await navigator.clipboard.writeText(b.dataset.copiar); b.textContent = "Copied"; } catch { b.textContent = "Press and hold the number to copy it"; }
    setTimeout(() => (b.textContent = antes), 2400);
  }));
  // nombres muy largos: que quepan siempre en la pieza
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => {
    const t = $$(".a-nombre"), w = Math.max(...t.map((x) => x.getComputedTextLength()));
    if (w > 66) t.forEach((x) => (x.style.fontSize = parseFloat(x.style.fontSize) * 66 / w + "px"));
  });

  anchoPrevio = innerWidth;
  const directo = location.hash && document.getElementById(location.hash.slice(1));
  if (!directo) cerrarPuerta();
  medir();
  if (directo) { dentro(false); directo.scrollIntoView(); }
})();
