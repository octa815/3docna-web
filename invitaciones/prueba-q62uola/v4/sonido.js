/* Sonidos de la apertura (BigSoundBank, CC0: ver sonidos/_LICENCIAS.md) y música de fondo, con Web Audio.
   Los navegadores no dejan sonar nada hasta que el invitado toca: SONIDO.despertar() va dentro de ese toque. */
(() => {
  const AC = window.AudioContext || window.webkitAudioContext;
  const base = new URL("sonidos/", document.currentScript.src);
  const nombres = ["toque", "lacre", "solapa", "luz", "desliza", "brillo", "cohete", "fuego1", "fuego2", "fuego3"];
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
  // calido: por encima de esa frecuencia (Hz) se apaga, para quitarle el siseo agudo a la grabación
  function tocar(n, v = 1, retraso = 0, vel = 1, pan = 0, calido = 0) {
    if (!ctx) return;
    setTimeout(() => {
      if (!buf[n]) return;
      const s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = buf[n]; s.playbackRate.value = vel; g.gain.value = v;
      let nodo = s.connect(g);
      if (calido) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = calido; f.Q.value = .4; nodo = nodo.connect(f); preparar(); f.connect(eco); }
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
    boton.setAttribute("aria-label", si ? "Pausar la música" : "Poner la música");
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
  /* Sonidos hechos al momento, a juego con lo que se mueve. Todas las notas son de re mayor pentatónica, como el canon
     que suena de fondo: caigan cuando caigan, nunca desafinan. */
  const ESCALA = [0, 2, 4, 7, 9];
  let eco = null, ruido = null;
  function preparar() {
    if (eco) return;
    eco = ctx.createGain(); eco.gain.value = .3;             // un eco corto y apagado, como de una sala pequeña
    const d = ctx.createDelay(1), v = ctx.createGain(), f = ctx.createBiquadFilter();
    d.delayTime.value = .19; v.gain.value = .32; f.type = "lowpass"; f.frequency.value = 2400;
    eco.connect(d).connect(f).connect(v).connect(d); f.connect(salida);
    ruido = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const r = ruido.getChannelData(0); for (let i = 0; i < r.length; i++) r[i] = Math.random() * 2 - 1;
  }
  // una pieza dorada que encaja: nota de marimba, grave, cálida y muy baja. altura de 0 a 1; letra: aún más grave
  function gota(altura, pan = 0, letra = false, retraso = 0, fuerza = 1) {
    if (!ctx || ctx.state === "suspended") return;
    preparar();
    const t = ctx.currentTime + .005 + retraso, n = Math.round(Math.max(0, Math.min(1, altura)) * 6);
    const hz = 146.83 * (letra ? 1 : 1.5) * 2 ** ((ESCALA[n % 5] + 12 * Math.floor(n / 5)) / 12);
    const g = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
    if (p.pan) p.pan.value = Math.max(-.8, Math.min(.8, pan));
    g.connect(p); p.connect(salida); p.connect(eco);
    const v = (letra ? .062 : .05) * fuerza * (.8 + Math.random() * .4);
    g.gain.value = 1;
    for (const [k, amp, dura] of [[1, 1, letra ? .55 : .45], [2, .3, .22], [3.9, .05, .05]]) {   // madera: casi todo es la nota; la octava hace que se oiga en el altavoz de un móvil
      const o = ctx.createOscillator(), a = ctx.createGain();
      o.frequency.value = hz * k;
      a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v * amp, t + .007); a.gain.exponentialRampToValueAtTime(.0001, t + dura);
      o.connect(a).connect(g); o.start(t); o.stop(t + dura + .02);
    }
  }
  // el remolino: aire que va y viene de un oído al otro, más deprisa a medida que suben las hojas
  function viento(dura) {
    if (!ctx || ctx.state === "suspended") return;
    preparar();
    const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
    s.buffer = ruido; s.loop = true;
    f.type = "bandpass"; f.Q.value = 1.1;
    f.frequency.setValueAtTime(320, t); f.frequency.exponentialRampToValueAtTime(1150, t + dura * .55); f.frequency.exponentialRampToValueAtTime(420, t + dura);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.11, t + dura * .4); g.gain.linearRampToValueAtTime(0, t + dura);
    if (p.pan) { const o = ctx.createOscillator(), a = ctx.createGain(); o.frequency.setValueAtTime(.35, t); o.frequency.linearRampToValueAtTime(.8, t + dura); a.gain.value = .6; o.connect(a).connect(p.pan); o.start(t); o.stop(t + dura); }
    s.connect(f).connect(g).connect(p).connect(salida);
    s.start(t); s.stop(t + dura);
  }
  window.SONIDO = { gota, viento, despertar, tocar, musica, suena: () => quiere };
})();
