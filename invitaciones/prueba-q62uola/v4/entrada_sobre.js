/* Entrada «sobre»: pantalla de carga, los dos toques, la música y el paso al paisaje.
   Lo que se ve en 3D (el sobre y la pieza) está en sobre3d.js; se hablan con eventos "invitacion:…". */
(() => {
  const raiz = document.documentElement, $ = (s) => document.querySelector(s);
  const puerta = $("#puerta"), escenario = $("#escenario"), pista = $("#abrir"), web = window.INVITACION;
  if (!puerta || !web || !raiz.classList.contains("puerta-cerrada")) return;   // se entró directo a una sección
  const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const S = window.SONIDO, SFX = window.SFX || {};
  web.anochecer();
  let listo = false, revelada = false, pasando = false;

  // pantalla de carga: letra, sobre y sonidos (o 15 s como mucho; después se sigue sin 3D)
  const barra = $(".carga-barra"), llega = (n) => new Promise((ok) => addEventListener(n, ok, { once: true }));
  const sobre3d = escenario.dataset.modelo ? Promise.race([llega("invitacion:lista"), llega("invitacion:sin3d").then(sin3d)]) : Promise.resolve(sin3d());
  const tareas = [document.fonts ? document.fonts.ready : Promise.resolve(), sobre3d, SFX.listos || Promise.resolve()];
  let hechas = 0;
  tareas.forEach((t) => t.then(() => barra.style.setProperty("--p", (.1 + .9 * ++hechas / tareas.length).toFixed(2))));
  function sin3d() { raiz.classList.add("sin-3d"); }
  const demasiado = new Promise((ok) => setTimeout(ok, 15000));
  Promise.race([Promise.all(tareas), demasiado]).then(() => {
    if (!raiz.classList.contains("modelo-listo")) sin3d();
    listo = true;
    setTimeout(() => { raiz.classList.add("cargado"); dispatchEvent(new CustomEvent("invitacion:cargada")); }, 300);
  });

  function tocar() {
    if (!listo) return;
    if (revelada) return pasar();
    if (raiz.classList.contains("abierto")) return;
    S.despertar();
    try { SFX.desbloquear && SFX.desbloquear(); } catch { /* sin sonido */ }
    const plano = raiz.classList.contains("sin-3d");
    if (!plano && !quieto && !raiz.classList.contains("despierto")) {   // primer toque: el sobre despierta
      raiz.classList.add("despierto");
      S.musica(true, 2.5, .16);
      pista.textContent = "Tócalo otra vez para abrirlo";
      dispatchEvent(new CustomEvent("invitacion:despertar"));
      return;
    }
    raiz.classList.add("abierto");                                       // segundo toque: se abre
    S.musica(true, .8, .08);
    if (plano) { S.musica(true, 4); return pasar(); }   // sin 3D: del sobre dibujado al paisaje
    dispatchEvent(new CustomEvent("invitacion:abrir"));
  }
  // la pieza queda de frente, amanece detrás de ella (la luz pasa por el calado) y se despide hacia arriba
  let claro = false;
  function amanece() {
    if (claro) return;
    claro = true;
    web.amanecer(3400);
    dispatchEvent(new CustomEvent("invitacion:amanece"));
    raiz.classList.add("amanece");
    if (!quieto) setTimeout(() => web.petalos(22), 1200);
  }
  addEventListener("invitacion:revelada", () => {
    S.musica(true, 3.5);
    revelada = true;
    raiz.classList.add("revelado");
    setTimeout(amanece, quieto ? 500 : 1100);        // antes, el fuego artificial se abre en la noche
    setTimeout(pasar, quieto ? 3500 : 6500);   // tiempo para verla; un toque lo adelanta
  });
  function pasar() {
    if (pasando) return;
    pasando = true;
    amanece();
    if (quieto || raiz.classList.contains("sin-3d")) {
      web.titulos(0);
      if (quieto) return web.dentro(true);
      escenario.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1600, easing: "ease-in-out", fill: "forwards" });
      setTimeout(() => web.dentro(true), 1700);
      return;
    }
    dispatchEvent(new CustomEvent("invitacion:marcha"));
    web.titulos(1500);
    web.alBoton(1700);                          // el dorado que se va acaba en «Confirmar asistencia»
    setTimeout(() => web.dentro(true), 2300);
  }
  puerta.addEventListener("click", tocar);
})();
