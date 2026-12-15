(function () {
  const NAMESPACE = "urn:x-cast:app.zetashift.loteria.tv";
  const PATRON_LABELS = {
    NORMAL: "Normal",
    LLENA: "Llena",
    LINEA: "Línea",
    CUATRO_ESQUINAS: "4 Esquinas",
    CENTRO: "Centro",
    CRUZADA: "Cruzada (La X)",
    LLUVIA: "Lluvia",
    CINTURON: "Cinturón",
    MARCO: "Marco",
    CUADRITO: "Cuadrito 2×2",
    LETRA_L: "La L",
    LETRA_U: "La U",
    LETRA_Z: "La Z",
    LETRA_N: "La N",
    PERSONALIZADO: "Personalizada",
  };

  const els = {
    titulo: document.getElementById("titulo"),
    recientes: document.getElementById("recientes"),
    cartaBox: document.getElementById("carta-box"),
    cartaNumero: document.getElementById("carta-numero"),
    cartaNombre: document.getElementById("carta-nombre"),
    cartaImg: document.getElementById("carta-img"),
    cartaEmblema: document.getElementById("carta-emblema"),
    badgeSala: document.getElementById("badge-sala"),
    progreso: document.getElementById("progreso"),
    miniGrid: document.getElementById("mini-grid"),
    jugadaNombre: document.getElementById("jugada-nombre"),
    badgePozo: document.getElementById("badge-pozo"),
    bannerEstado: document.getElementById("banner-estado"),
    coplaTexto: document.getElementById("copla-texto"),
    recientesTira: document.getElementById("recientes-tira"),
  };

  const arteCache = new Map();
  const artePendiente = new Map();
  let claveCartaVisible = null;
  let temaCartaVisible = null;

  function claveArte(temaId, cartaId) {
    const idArchivo = String(cartaId).padStart(2, "0");
    return `${temaId}:${idArchivo}`;
  }

  function cambiarImagen(src, temaId) {
    if (els.cartaImg.getAttribute("src") === src) return;
    // Cada petición tiene su propio nodo. Una carga anterior puede terminar
    // después de cambiar de carta, pasar a COPLA o recibir el arte del móvil.
    const imagen = document.createElement("img");
    imagen.id = "carta-img";
    imagen.alt = "";
    imagen.hidden = true;
    els.cartaImg.replaceWith(imagen);
    els.cartaImg = imagen;
    els.cartaEmblema.hidden = false;
    els.cartaBox.classList.remove("carta-arte-completa");
    if (!src) return;

    imagen.onload = () => {
      if (els.cartaImg !== imagen) return;
      imagen.hidden = false;
      els.cartaEmblema.hidden = true;
      els.cartaBox.classList.toggle("carta-arte-completa", temaId === "posada_navidena");
    };
    imagen.onerror = () => {
      if (els.cartaImg === imagen) imagen.removeAttribute("src");
    };
    imagen.src = src;
  }

  function manejarChunkArte(msg) {
    if (!msg || !msg.temaId || !msg.cartaId || typeof msg.datos !== "string") return;
    const total = Number(msg.total) || 0;
    const indice = Number(msg.indice);
    if (total <= 0 || total > 16 || indice < 0 || indice >= total) return;

    const clave = claveArte(msg.temaId, msg.cartaId);
    let buffer = artePendiente.get(clave);
    if (!buffer || buffer.total !== total) {
      buffer = { total, partes: new Array(total), recibidos: 0 };
      artePendiente.set(clave, buffer);
    }
    if (typeof buffer.partes[indice] !== "string") {
      buffer.recibidos += 1;
    }
    buffer.partes[indice] = msg.datos;

    if (buffer.recibidos === total) {
      const dataUrl = `data:image/webp;base64,${buffer.partes.join("")}`;
      artePendiente.delete(clave);
      arteCache.set(clave, dataUrl);
      if (claveCartaVisible === clave) {
        cambiarImagen(dataUrl, temaCartaVisible || msg.temaId);
      }
    }
  }

  function renderMiniGrid(mascara) {
    els.miniGrid.innerHTML = "";
    for (let i = 0; i < 16; i++) {
      const cell = document.createElement("span");
      if (((mascara >>> i) & 1) === 1) {
        cell.classList.add("activa");
      }
      els.miniGrid.appendChild(cell);
    }
  }

  function renderCarta(msg) {
    const esAdivinanzaOculta = msg.modo === "ADIVINANZA" && msg.fase === "COPLA";
    const carta = msg.cartaActual;
    document.body.dataset.estado = esAdivinanzaOculta ? "pista" : carta ? "carta" : "espera";
    if (esAdivinanzaOculta || !carta) {
      claveCartaVisible = null;
      temaCartaVisible = null;
      cambiarImagen(null, null);
      els.cartaNumero.textContent = esAdivinanzaOculta ? "??" : "01";
      els.cartaNombre.textContent = esAdivinanzaOculta ? "¿Qué carta es?" : "Lotera";
      els.cartaEmblema.textContent = esAdivinanzaOculta ? "?" : "★";
      return;
    }

    els.cartaNumero.textContent = carta.numero;
    els.cartaNombre.textContent = carta.nombre;
    els.cartaEmblema.textContent = carta.numero;

    // Opción 1 (sin hosting de arte): prioriza la caché local enviada por el teléfono vía ARTE_CHUNK;
    // si aún no llega, intenta ruta relativa opcional por carta.id (01..54) y cae al emblema tipográfico.
    const idArchivo = String(carta.id ?? carta.numero).padStart(2, "0");
    const clave = claveArte(msg.temaId, idArchivo);
    claveCartaVisible = clave;
    temaCartaVisible = msg.temaId;

    const cachedDataUrl = arteCache.get(clave);
    if (cachedDataUrl) {
      cambiarImagen(cachedDataUrl, msg.temaId);
      return;
    }

    const rutaWebp = `assets/mazos/${encodeURIComponent(msg.temaId)}/${encodeURIComponent(idArchivo)}.webp`;
    cambiarImagen(rutaWebp, msg.temaId);
  }

  function renderRecientes(msg) {
    els.recientesTira.innerHTML = "";
    const lista = (msg.ultimas5 || []).filter(c => c.id !== msg.cartaActual?.id).slice(0, 4);
    els.recientes.hidden = !lista.length;
    lista.forEach((item) => {
      const chip = document.createElement("div");
      chip.className = "chip-reciente";
      const num = document.createElement("span");
      num.className = "num";
      num.textContent = `#${item.numero}`;
      const nom = document.createElement("span");
      nom.className = "nom";
      nom.textContent = item.nombre;
      const src = arteCache.get(claveArte(msg.temaId, item.id));
      if (src) {
        const mini = document.createElement("img");
        mini.src = src;
        mini.alt = item.numero;
        chip.appendChild(mini);
      } else {
        chip.appendChild(num);
      }
      chip.appendChild(nom);
      els.recientesTira.appendChild(chip);
    });
  }

  function renderEstado(msg) {
    if (!msg || typeof msg !== "object") return;
    document.body.dataset.tema = msg.temaId || "tradicional_color";

    if (typeof msg.codigoSalaBle === "number") {
      els.badgeSala.hidden = false;
      els.badgeSala.textContent = `Sala ${String(msg.codigoSalaBle).padStart(4, "0")}`;
    } else {
      els.badgeSala.hidden = true;
    }

    els.progreso.textContent = `${msg.cantadasCount || 0} / 54`;
    els.jugadaNombre.textContent = PATRON_LABELS[msg.patron] || msg.patron || "Normal";
    renderMiniGrid(typeof msg.patronMascara === "number" ? msg.patronMascara : 0xFFFF);

    if (msg.conPozo) {
      els.badgePozo.hidden = false;
      els.badgePozo.textContent = `Pozo · ${msg.rondasPozo || 1}`;
    } else {
      els.badgePozo.hidden = true;
    }

    renderCarta(msg);
    renderRecientes(msg);
    const espera = msg.tipo === "ESPERA";
    const pista = document.body.dataset.estado === "pista";
    const estado = msg.terminada ? "Se acabó la baraja" :
      msg.enVerificacion ? "¡Verificando Lotería!" : msg.pausada ? "Pausado" : "";
    els.bannerEstado.hidden = !estado;
    els.bannerEstado.textContent = estado;
    const titulo = espera ? "¡Corre y se va!" : pista ? "Adivina la carta" : msg.cartaActual?.nombre || "";
    els.titulo.textContent = titulo;
    els.titulo.classList.toggle("largo", titulo.length > 10);
    els.coplaTexto.textContent = espera ? "Inicia la partida desde tu celular." :
      msg.terminada || msg.enVerificacion || !msg.coplaActual ? "" : `“${msg.coplaActual}”`;
  }

  // Solo se conserva el clip en curso. Su identificador es aleatorio, sin nombre de
  // archivo ni número de carta que pueda revelar la respuesta de una adivinanza.
  let voz = null;
  const retirados = new Set();

  function retirarVoz(resultado) {
    const clip = voz;
    if (!clip) return;
    voz = null;
    retirados.add(clip.id);
    if (retirados.size > 32) retirados.delete(retirados.values().next().value);
    if (clip.audio) {
      clip.audio.onended = clip.audio.onerror = clip.audio.onplaying = clip.audio.ontimeupdate = null;
      clip.audio.pause();
      clip.audio.removeAttribute("src");
      clip.audio.load();
    }
    if (resultado) clip.responder({ tipo: resultado, id: clip.id });
  }

  function iniciarVoz(clip) {
    if (!clip.audio || clip.pausa) return;
    const intento = ++clip.intento;
    clip.audio.play().catch(() => {
      if (voz === clip && !clip.pausa && intento === clip.intento) retirarVoz("VOZ_ERROR");
    });
  }

  function manejarVoz(msg, emisor, responder) {
    const { id, tipo, datos, total, mime, indice = 0 } = msg;
    if (!id || typeof id !== "string" || id.length > 64 || retirados.has(id)) return;
    if (tipo !== "VOZ_CHUNK") {
      if (!voz || voz.id !== id || voz.emisor !== emisor) return;
      if (tipo === "VOZ_PARAR") retirarVoz();
      else if (tipo === "VOZ_PAUSA") {
        voz.pausa = true;
        if (voz.audio) voz.audio.pause();
      } else if (tipo === "VOZ_SEGUIR" && voz.pausa) {
        voz.pausa = false;
        iniciarVoz(voz);
      }
      return;
    }
    if (!Number.isInteger(total) || total < 1 || total > 16 ||
        !Number.isInteger(indice) || indice < 0 || indice >= total ||
        typeof datos !== "string" || datos.length > 44000 || !/^[A-Za-z0-9+/]+=*$/.test(datos) ||
        !["audio/ogg", "audio/mp4"].includes(mime)) return;
    if (!voz || voz.id !== id) {
      retirarVoz("VOZ_ERROR");
      voz = { id, emisor, mime, responder, partes: new Array(total), recibidos: 0, pausa: msg.pausada === true, intento: 0 };
    }
    const clip = voz;
    if (clip.emisor !== emisor || clip.mime !== mime || clip.partes.length !== total ||
        clip.audio || clip.partes[indice]) return;
    clip.partes[indice] = datos;
    if (++clip.recibidos !== total) return;
    const sonido = clip.audio = new Audio();
    sonido.onplaying = () => {
      if (voz !== clip || clip.pausa) return;
      const restanteMs = Math.ceil((sonido.duration - sonido.currentTime) * 1000);
      if (Number.isFinite(restanteMs) && restanteMs > 0) {
        clip.responder({ tipo: "VOZ_INICIO", id: clip.id, restanteMs });
      }
    };
    sonido.ontimeupdate = () => {
      if (voz === clip && sonido.ended) retirarVoz("VOZ_FIN");
    };
    sonido.onended = () => { if (voz === clip) retirarVoz("VOZ_FIN"); };
    sonido.onerror = () => { if (voz === clip) retirarVoz("VOZ_ERROR"); };
    sonido.src = `data:${mime};base64,${clip.partes.join("")}`;
    clip.partes = [];
    iniciarVoz(clip);
  }

  function procesarMensaje(msg, emisor = "local", responder = () => {}) {
    if (!msg || typeof msg !== "object") return;
    if (msg.tipo === "ARTE_CHUNK") {
      manejarChunkArte(msg);
      return;
    }
    if (typeof msg.tipo === "string" && msg.tipo.startsWith("VOZ_")) {
      manejarVoz(msg, emisor, responder);
      return;
    }
    if (!["ESTADO", "ESPERA", "FIN"].includes(msg.tipo)) return;
    if (msg.tipo === "ESPERA") retirarVoz("VOZ_FIN");
    renderEstado(msg);
    if (msg.admiteVoz) responder({ tipo: "VOZ_LISTA" });
  }

  renderMiniGrid(0xFFFF);

  if (window.cast && window.cast.framework && window.cast.framework.CastReceiverContext) {
    const ctx = window.cast.framework.CastReceiverContext.getInstance();
    ctx.addCustomMessageListener(NAMESPACE, (event) => {
      try {
        const data = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        const emisor = event.senderId;
        procesarMensaje(data, emisor, respuesta => {
          const enviar = () => {
            try {
              ctx.sendCustomMessage(NAMESPACE, emisor, respuesta);
            } catch (_) {
              // El emisor pudo desconectarse durante el clip.
            }
          };
          enviar();
          // El móvil descarta respuestas con el ID de un clip ya retirado.
          if (respuesta.tipo === "VOZ_FIN") window.setTimeout(enviar, 200);
        });
      } catch (_) {
        // Ignorar mensajes malformados sin tumbar la sesión de TV.
      }
    });
    const eventos = window.cast.framework.system.EventType;
    let cierre = null;
    const cancelarCierre = () => {
      if (cierre !== null) window.clearTimeout(cierre);
      cierre = null;
    };
    ctx.addEventListener(eventos.SENDER_CONNECTED, cancelarCierre);
    ctx.addEventListener(eventos.SENDER_DISCONNECTED, event => {
      if (voz && voz.emisor === event.senderId) retirarVoz();
      // Respaldo por cierre forzado del proceso. Una caída breve de red puede recuperarse.
      cancelarCierre();
      cierre = window.setTimeout(() => {
        cierre = null;
        if (ctx.getSenders().length === 0) ctx.stop();
      }, 12000);
    });
    const opts = new window.cast.framework.CastReceiverOptions();
    opts.disableIdleTimeout = true;
    ctx.start(opts);
  } else {
    // Modo prueba local en navegador de escritorio: window.loteraRender(msg)
    window.loteraRender = procesarMensaje;
  }
})();
