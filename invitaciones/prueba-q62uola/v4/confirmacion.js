/* Confirmación de asistencia: la misma lógica y el mismo servidor que la v3 (plantilla/invitacion.js).
   Se guarda en el móvil y, con base de datos ("api" en evento.json), en Supabase: enlace personal (?i=CLAVE) o
   registro con teléfono y PIN. Sin base de datos se envía a Netlify Forms. Se puede cambiar hasta la fecha límite. */
(() => {
  const $ = (s, c = document) => c.querySelector(s);
  const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const form = $(".rsvp");
  if (form) {
    const estado = $(".rsvp-estado", form);
    const gracias = $(".rsvp-gracias");
    const resumen = $(".rsvp-resumen");
    const cerrado = $(".rsvp-cerrado");
    const API = form.dataset.apiUrl, API_CLAVE = form.dataset.apiClave || "", SLUG = form.dataset.slug;
    const SESION = "rsvp:" + form.getAttribute("name") + ":clave";   // la clave interna del registro, en este móvil
    const sesion = { leer: () => { try { return localStorage.getItem(SESION) || ""; } catch { return ""; } },
      poner: (c) => { try { c ? localStorage.setItem(SESION, c) : localStorage.removeItem(SESION); } catch { /* */ } } };
    let claveInv = (new URLSearchParams(location.search).get("i") || "").toUpperCase().replace(/[^A-Z0-9]/g, "") || (API ? sesion.leer() : "");
    let servidor = !!(API && claveInv), abiertoServidor = null;
    const registro = !!API;   // con base de datos y sin clave: el invitado se registra al confirmar
    let CLAVE = "rsvp:" + form.getAttribute("name") + (claveInv ? ":" + claveInv : "");
    const limite = form.dataset.limite ? new Date(form.dataset.limite + "T23:59:59") : null;
    const plazoAbierto = () => (abiertoServidor !== null ? abiertoServidor : !limite || Date.now() <= limite.getTime());
    const ETIQUETAS = { nombre: "Nombre", asistencia: "¿Vendrás?", personas: "Personas", acompanantes: "Acompañantes", alergias: "Alergias o menú especial",
      autobus: "Autobús", cancion: "Canción", mensaje: "Mensaje para los novios" };
    // las mismas tres funciones que basedatos/esquema.sql (Supabase) o basedatos/servidor_local.py
    async function rpc(fn, args) {
      const r = await fetch(`${API}/rest/v1/rpc/${fn}`, {
        method: "POST",
        // clave publicable nueva de Supabase (sb_publishable_…): solo «apikey»; la antigua «anon» (un JWT) también en Authorization
        headers: { "Content-Type": "application/json", apikey: API_CLAVE, ...(API_CLAVE.startsWith("eyJ") ? { Authorization: "Bearer " + API_CLAVE } : {}) },
        body: JSON.stringify(args),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw Object.assign(new Error(j.message || r.status), { codigo: j.message });
      return j;
    }
    const deServidor = (r) => ({
      nombre: r.nombre || "", asistencia: r.asistencia || "", personas: r.personas == null ? "" : String(r.personas),
      acompanantes: r.acompanantes || "", alergias: r.alergias || "", autobus: r.autobus || "", cancion: r.cancion || "", mensaje: r.mensaje || "",
    });
    const MENSAJES = { plazo_cerrado: "El plazo para confirmar ya terminó.", demasiadas_personas: "Sois más personas de las que tiene esta invitación.",
      falta_consentimiento: "Marca la casilla de los datos para poder enviarlo.",
      telefono_invalido: "Revisa el teléfono: tiene que tener al menos 9 cifras.", pin_invalido: "El PIN tiene que ser de 4 cifras.",
      ya_registrado: "Este teléfono ya respondió. Entra con tu teléfono y tu PIN para ver o cambiar la respuesta.",
      datos_incorrectos: "El teléfono o el PIN no coinciden.", bloqueado: "Demasiados intentos. Espera 15 minutos y vuelve a probar.", demasiados_envios: "Has enviado muchas veces seguidas. Espera un minuto y vuelve a intentarlo.",
      datos_invalidos: "Revisa los datos: falta el nombre o hay algo que no es válido.", invitacion_desconocida: "No encontramos esta invitación. Revisa el enlace." };
    let memoria = null;   // por si el navegador no deja guardar (modo privado)
    const leer = () => { try { return JSON.parse(localStorage.getItem(CLAVE)) || memoria; } catch { return memoria; } };
    const guardar = (r) => { memoria = r; try { localStorage.setItem(CLAVE, JSON.stringify(r)); } catch { /* modo privado: no se recuerda */ } };
    const nuevoId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

    const sincronizar = () => {
      const no = form.querySelector('input[name="asistencia"]:checked')?.value === "No";
      form.classList.toggle("no-asiste", no);
      form.classList.toggle("elegido", !!form.querySelector('input[name="asistencia"]:checked'));
    };
    form.addEventListener("change", sincronizar);

    function rellenar(campos) {   // vuelve a poner en el formulario lo que ya contestó
      for (const [k, v] of Object.entries(campos)) {
        const el = form.elements[k];
        if (!el) continue;
        if (el instanceof RadioNodeList || (el.length && el[0] && el[0].type === "radio")) {
          [...el].forEach((r) => (r.checked = r.value === v));
        } else el.value = v;
      }
      sincronizar();
    }

    function verResumen(r, recien) {
      const c = r.campos, va = c.asistencia === "Sí", nombre = (c.nombre || "").trim().split(" ")[0];
      $(".resumen-tit", resumen).textContent = recien
        ? (va ? `¡Qué ilusión, ${nombre}!` : `Te echaremos de menos, ${nombre}`)
        : `Hola de nuevo, ${nombre}`;
      $(".resumen-sub", resumen).textContent = va ? "Esta es tu confirmación:" : "Nos dijiste que no podrás venir.";
      const dl = $(".resumen-datos", resumen);
      dl.textContent = "";
      for (const [k, etiqueta] of Object.entries(ETIQUETAS)) {
        const v = (c[k] || "").trim();
        if (!v || (!va && ["personas", "acompanantes", "alergias", "autobus", "cancion"].includes(k))) continue;
        const fila = document.createElement("div");
        const dt = document.createElement("dt"), dd = document.createElement("dd");
        dt.textContent = etiqueta; dd.textContent = v;
        fila.append(dt, dd); dl.append(fila);
      }
      const abierto = plazoAbierto();
      $(".resumen-salir", resumen).hidden = !(registro && sesion.leer());
      $(".resumen-acciones", resumen).hidden = !abierto;
      const cancelar = $('[data-accion="cancelar"]', resumen);
      cancelar.hidden = !va;   // si ya dijo que no, solo «Cambiar mi respuesta»
      $(".resumen-plazo", resumen).textContent = abierto
        ? (limite ? `Puedes cambiar tu respuesta hasta el ${form.dataset.limiteTexto}.` : "")
        : `El plazo para hacer cambios terminó el ${form.dataset.limiteTexto}. Si necesitas algo, escríbenos.`;
      resumen.classList.toggle("no-viene", !va);
      form.hidden = true; gracias.hidden = true; cerrado.hidden = true;
      resumen.hidden = false;
      dispatchEvent(new CustomEvent("invitacion:respondida"));
      if (recien) {
        resumen.focus({ preventScroll: true });
        document.getElementById("confirmar").scrollIntoView();
        if (!quieto) resumen.animate([{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "none" }], { duration: 800, easing: "ease-out" });
      }
    }

    function usarClave(c) {   // a partir de aquí, este móvil es de este invitado
      claveInv = c; servidor = true;
      CLAVE = "rsvp:" + form.getAttribute("name") + ":" + c;
      sesion.poner(c);
      $(".rsvp-ya", form).hidden = true;
      $(".campos-registro", form).hidden = true;
      form.querySelectorAll(".campos-registro input").forEach((i) => { i.disabled = true; i.required = false; });
    }
    function personasHasta(max) {
      const sel = form.elements.personas;
      sel.textContent = "";
      for (let n = 1; n <= max; n++) sel.add(new Option(n === 1 ? "1 persona" : `${n} personas`, String(n)));
      $(".campo-personas", form).hidden = false;
    }

    async function enviar(campos, tipo) {
      if (!servidor && registro) {   // primera vez desde el enlace general: se registra y responde a la vez
        const res = await rpc("registrar", { p_slug: SLUG, p_datos: { ...campos, telefono: form.elements.telefono.value, pin: form.elements.pin.value, consentimiento: true } });
        abiertoServidor = res.abierto;
        usarClave(res.clave);
        const g = { id: res.clave, campos: deServidor(res.respuesta), tipo: res.respuesta.tipo, fecha: res.respuesta.fecha };
        guardar(g);
        return g;
      }
      if (servidor) {
        const res = await rpc("responder", { p_clave: claveInv, p_datos: { ...campos, consentimiento: true, tipo } });
        abiertoServidor = res.abierto;
        const g = { id: claveInv, campos: deServidor(res.respuesta), tipo: res.respuesta.tipo, fecha: res.respuesta.fecha };
        guardar(g);   // copia en el móvil por si luego no hay conexión
        return g;
      }
      const previa = leer();
      const id = (previa && previa.id) || nuevoId();
      const datos = new FormData(form);
      for (const k of Object.keys(ETIQUETAS)) datos.set(k, campos[k] || "");
      datos.set("respuesta_id", id);
      datos.set("tipo", tipo);
      const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.protocol === "file:" || form.dataset.demo || /\.test$/.test(location.hostname);
      if (!local) {
        const r = await fetch("/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(datos).toString() });
        if (!r.ok) throw new Error(r.status);
      }
      const guardada = { id, campos, tipo, fecha: new Date().toISOString() };
      guardar(guardada);
      return guardada;
    }

    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (!plazoAbierto()) return;
      const boton = form.querySelector('button[type="submit"]');
      boton.disabled = true;
      estado.textContent = "Enviando…";
      const campos = {};
      for (const k of Object.keys(ETIQUETAS)) campos[k] = (form.elements[k] && form.elements[k].value) || "";
      if (!servidor && !registro) campos.personas = "";
      try {
        const r = await enviar(campos, leer() ? "cambio" : "nueva");
        estado.textContent = "";
        boton.disabled = false;
        verResumen(r, true);
        if (campos.asistencia === "Sí") window.dispatchEvent(new CustomEvent("invitacion:confirmada"));
      } catch (err) {
        estado.textContent = MENSAJES[err.codigo] || "No se ha podido enviar. Revisa tu conexión y vuelve a intentarlo.";
        boton.disabled = false;
      }
    });

    resumen.addEventListener("click", async (ev) => {
      const b = ev.target.closest("[data-accion]");
      if (b && b.dataset.accion === "salir") {   // móvil compartido: olvidar este registro
        sesion.poner(""); try { localStorage.removeItem(CLAVE); } catch { /* */ }
        location.reload();
        return;
      }
      if (!b || !plazoAbierto()) return;
      const r = leer();
      if (b.dataset.accion === "editar") {
        rellenar(r ? r.campos : {});
        resumen.hidden = true; form.hidden = false;
        form.querySelector('button[type="submit"]').textContent = "Guardar los cambios";
        form.elements.nombre.focus();
      } else if (b.dataset.accion === "cancelar") {
        if (!b.dataset.seguro) {   // se confirma con un segundo toque en el mismo botón
          b.dataset.seguro = "1"; b.textContent = "Sí, avisar de que no voy";
          setTimeout(() => { delete b.dataset.seguro; b.textContent = "Ya no podré ir"; }, 6000);
          return;
        }
        b.disabled = true;
        try {
          const nueva = await enviar({ ...r.campos, asistencia: "No" }, "cancelación");
          verResumen(nueva, true);
        } catch {
          $(".resumen-plazo", resumen).textContent = "No se ha podido enviar. Revisa tu conexión y vuelve a intentarlo.";
        }
        b.disabled = false;
      }
    });

    // al entrar: ¿ya contestó?, ¿se acabó el plazo?
    function iniciar() {
      const previa = leer();
      if (previa) verResumen(previa, false);
      else if (!plazoAbierto()) {
        form.hidden = true;
        cerrado.hidden = false;
        cerrado.textContent = `El plazo para confirmar terminó el ${form.dataset.limiteTexto}. Si aún quieres venir, escríbenos.`;
      }
      sincronizar();
    }
    // «¿Ya respondiste?»: entrar con teléfono y PIN desde cualquier móvil
    const entrar = $(".rsvp-entrar");
    $(".rsvp-ya", form).addEventListener("click", () => { form.hidden = true; entrar.hidden = false; entrar.elements.telefono.focus(); });
    entrar.querySelector("[data-volver]").addEventListener("click", () => { entrar.hidden = true; form.hidden = false; });
    entrar.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const est = $(".entrar-estado", entrar), boton = entrar.querySelector('button[type="submit"]');
      boton.disabled = true; est.textContent = "Comprobando…";
      try {
        const res = await rpc("entrar", { p_slug: SLUG, p_telefono: entrar.elements.telefono.value, p_pin: entrar.elements.pin.value });
        if (res.error) throw Object.assign(new Error(res.error), { codigo: res.error });
        abiertoServidor = res.abierto;
        usarClave(res.clave);
        personasHasta(res.plazas);
        entrar.hidden = true;
        if (res.respuesta) {
          const g = { id: res.clave, campos: deServidor(res.respuesta), tipo: res.respuesta.tipo, fecha: res.respuesta.fecha };
          guardar(g); verResumen(g, false);
        } else form.hidden = false;
      } catch (err) {
        est.textContent = MENSAJES[err.codigo] || "No se ha podido comprobar. Revisa tu conexión y vuelve a intentarlo.";
      }
      boton.disabled = false;
    });
    function iniciarRegistro() {   // enlace general: formulario con teléfono y PIN
      rpc("datos_boda", { p_slug: SLUG }).then((res) => {
        abiertoServidor = res.abierto;
        personasHasta(res.max_personas);
        $(".campos-registro", form).hidden = false;
        form.querySelectorAll(".campos-registro input").forEach((i) => { i.disabled = false; i.required = true; });
        $(".rsvp-ya", form).hidden = false;
        if (!plazoAbierto()) iniciar();
        sincronizar();
      }).catch(() => { iniciar(); });   // sin conexión: como sin base de datos
    }

    if (servidor) {
      // con el enlace personal: para quién es, cuántas plazas tiene y qué contestó (desde cualquier móvil)
      rpc("obtener_invitacion", { p_clave: claveInv }).then((res) => {
        abiertoServidor = res.abierto;
        const para = $(".rsvp-para", form);
        para.textContent = `Invitación para ${res.invitacion} · ${res.plazas} ${res.plazas === 1 ? "plaza" : "plazas"}`;
        para.hidden = false;
        dispatchEvent(new CustomEvent("invitacion:invitado", { detail: res.invitacion }));
        const sel = form.elements.personas;
        sel.textContent = "";
        for (let n = 1; n <= res.plazas; n++) sel.add(new Option(n === 1 ? "1 persona" : `${n} personas`, String(n)));
        sel.value = String(res.plazas);
        $(".campo-personas", form).hidden = false;
        if (res.respuesta) guardar({ id: claveInv, campos: deServidor(res.respuesta), tipo: res.respuesta.tipo, fecha: res.respuesta.fecha });
        else try { localStorage.removeItem(CLAVE); } catch { /* */ }
        iniciar();
      }).catch((err) => {
        if (err.codigo === "invitacion_desconocida" && sesion.leer() === claveInv) {   // registro borrado: empezar de cero
          sesion.poner(""); claveInv = ""; servidor = false; CLAVE = "rsvp:" + form.getAttribute("name");
          return iniciarRegistro();
        }
        if (err.codigo === "invitacion_desconocida") { estado.textContent = MENSAJES.invitacion_desconocida; }
        servidor = false;   // sin conexión con la base de datos: como siempre
        iniciar();
      });
    } else if (registro) iniciarRegistro();
    else iniciar();
  }
})();
