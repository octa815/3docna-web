/* Sonidos de la apertura (BigSoundBank, CC0: ver sonidos/_LICENCIAS.md) y música de fondo, con Web Audio.
   Los navegadores no dejan sonar nada hasta que el invitado toca: SONIDO.despertar() va dentro de ese toque. */
(() => {
  const AC = window.AudioContext || window.webkitAudioContext;
  const base = new URL("sonidos/", document.currentScript.src);
  const nombres = ["toque", "lacre", "luz", "desliza", "brillo", "cohete", "fuego1", "fuego2", "fuego3"];
  const crudo = {}, buf = {};
  let ctx = null, salida = null, vol = null;
  const audio = document.getElementById("musica");
  const boton = document.querySelector(".barra-musica");
  let quiere = false;

  if (AC) for (const n of nombres) fetch(new URL(n + ".mp3", base)).then((r) => (r.ok ? r.arrayBuffer() : null)).then((a) => { crudo[n] = a; if (ctx) decodificar(n); }).catch(() => {});
  function decodificar(n) {
    const a = crudo[n];
    if (!a) return;
    crudo[n] = null;
    ctx.decodeAudioData(a, (b) => (buf[n] = b), () => {});
  }
  function despertar() {
    if (!AC) return;
    if (!ctx) {
      try { ctx = new AC(); } catch { return; }
      salida = ctx.createDynamicsCompressor();
      salida.connect(ctx.destination);
      Object.keys(crudo).forEach(decodificar);
      if (audio) {
        try { vol = ctx.createGain(); vol.gain.value = 0; ctx.createMediaElementSource(audio).connect(vol).connect(ctx.destination); } catch { vol = null; }
      }
    }
    if (ctx.state === "suspended") ctx.resume();
  }
  function tocar(n, v = 1, retraso = 0, vel = 1, pan = 0) {
    if (!ctx) return;
    setTimeout(() => {
      if (!buf[n]) return;
      const s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = buf[n]; s.playbackRate.value = vel; g.gain.value = v;
      let nodo = s.connect(g);
      if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; nodo = nodo.connect(p); }
      nodo.connect(salida);
      s.start();
    }, retraso * 1000);
  }
  function fundir(v, s) {
    if (!vol) { if (audio) audio.volume = v; return; }
    const t = ctx.currentTime;
    vol.gain.cancelScheduledValues(t); vol.gain.setValueAtTime(vol.gain.value, t); vol.gain.linearRampToValueAtTime(v, t + s);
  }
  function marcar(si) {
    if (!boton) return;
    boton.setAttribute("aria-pressed", String(si));
    boton.setAttribute("aria-label", si ? "Pause music" : "Play music");
  }
  function musica(si, segundos = 4, nivel = .7) {
    if (!audio) return;
    quiere = si; marcar(si);
    if (si) { const p = audio.play(); if (p) p.catch(() => { quiere = false; marcar(false); }); fundir(nivel, segundos); }
    else { fundir(0, .5); setTimeout(() => { if (!quiere) audio.pause(); }, 600); }
  }
  if (boton) boton.addEventListener("click", () => { despertar(); musica(!quiere, 1); });
  document.addEventListener("visibilitychange", () => {   // no seguir sonando con el móvil en el bolsillo
    if (!audio) return;
    if (document.hidden) audio.pause(); else if (quiere) audio.play().catch(() => {});
  });
  window.SONIDO = { despertar, tocar, musica, suena: () => quiere };
})();
