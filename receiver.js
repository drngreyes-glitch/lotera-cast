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

  function renderRecientes(lista) {
    els.recientesTira.innerHTML = "";
    (lista || []).slice(0, 5).forEach((item) => {
      const chip = document.createElement("div");
      chip.className = "chip-reciente";
      const num = document.createElement("span");
      num.className = "num";
      num.textContent = `#${item.numero}`;
      const nom = document.createElement("span");
      nom.className = "nom";
      nom.textContent = item.nombre;
      chip.appendChild(num);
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
    renderRecientes(msg.ultimas5);

    if (msg.tipo === "ESPERA") {
      els.bannerEstado.hidden = true;
      els.coplaTexto.textContent = "Lista para empezar · Inicia una partida desde tu teléfono";
    } else if (msg.terminada) {
      els.bannerEstado.hidden = false;
      els.bannerEstado.textContent = "Se acabó la baraja";
      els.coplaTexto.textContent = "";
    } else if (msg.enVerificacion) {
      els.bannerEstado.hidden = false;
      els.bannerEstado.textContent = "¡Verificando Lotería!";
      els.coplaTexto.textContent = "";
    } else if (msg.pausada) {
      els.bannerEstado.hidden = false;
      els.bannerEstado.textContent = "Pausado";
      els.coplaTexto.textContent = msg.coplaActual ? `“${msg.coplaActual}”` : "";
    } else {
      els.bannerEstado.hidden = true;
      els.coplaTexto.textContent = msg.coplaActual
        ? `“${msg.coplaActual}”`
        : (msg.cartaActual ? msg.cartaActual.nombre : "");
    }
  }

  function procesarMensaje(msg) {
    if (!msg || typeof msg !== "object") return;
    if (msg.tipo === "ARTE_CHUNK") {
      manejarChunkArte(msg);
      return;
    }
    renderEstado(msg);
  }

  renderMiniGrid(0xFFFF);

  if (window.cast && window.cast.framework && window.cast.framework.CastReceiverContext) {
    const ctx = window.cast.framework.CastReceiverContext.getInstance();
    ctx.addCustomMessageListener(NAMESPACE, (event) => {
      try {
        const data = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        procesarMensaje(data);
      } catch (_) {
        // Ignorar mensajes malformados sin tumbar la sesión de TV.
      }
    });
    const opts = new window.cast.framework.CastReceiverOptions();
    opts.disableIdleTimeout = true;
    ctx.start(opts);
  } else {
    // Modo prueba local en navegador de escritorio: window.loteraRender(msg)
    window.loteraRender = procesarMensaje;
  }
})();
