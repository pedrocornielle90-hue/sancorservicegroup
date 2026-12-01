/* base */
try {
/* Base del sitio: estado común (window.SITIO), el recorrido del conductor (frente de corriente), la barra de
   arriba, el menú del celular y el visor de fotos mínimo. Cada parte del sitio cuelga lo suyo de SITIO;
   SITIO.arrancar() se llama al final de este archivo, cuando ya cargaron todas las partes. */
(function () {
  'use strict';
  var d = document, raiz = d.documentElement;
  var $ = function (s, c) { return (c || d).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); };
  var parametros = location.search;

  var S = window.SITIO = {
    $: $,
    $$: $$,
    // sin animaciones: el sistema pide reducir movimiento o la dirección trae ?quieto
    quieto: matchMedia('(prefers-reduced-motion: reduce)').matches || /[?&]quieto/.test(parametros),
    // ?captura: la página entera de una vez (sin la altura de pantalla del inicio y con todas las fotos cargadas)
    captura: /[?&]captura/.test(parametros),
    arrancado: false, // ya arrancó (si no llega a arrancar, la página se muestra como sin JavaScript)
    listo: false,     // terminó la entrada y el recorrido manda
    frente: 0,        // px desde arriba del documento hasta el frente de corriente
    avance: 0,        // de 0 a 1 a lo largo de la página
    visor: null       // visor de fotos: { abrir: function (boton) {} }; si nadie pone uno, va el mínimo
  };

  if (S.captura) {
    raiz.classList.add('captura');
    $$('img[loading="lazy"]').forEach(function (i) { i.loading = 'eager'; });
  }

  var barra = $('#barra'), pagina = $('.pagina');
  var secciones = $$('.pagina > section');
  var nodos = $$('.pagina > section > .nodo');
  var enlaces = $$('.menu a');
  var luces = [], llegadas = [], oyentes = [], alArrancar = [], conFrente = [];
  var entrada = null, arrancado = false, pendiente = false;

  // Una sección se energiza la primera vez que el frente llega a su símbolo (o a su borde de arriba).
  function puntoDeLlegada(s, y) {
    var n = s.querySelector(':scope > .nodo');
    var r = (n || s).getBoundingClientRect();
    return n ? r.top + r.height / 2 + y : r.top + y;
  }
  function energizar(s) {
    if (s.classList.contains('energizada')) { return; }
    s.classList.add('energizada');
    s.dispatchEvent(new CustomEvent('energizada', { bubbles: true, detail: { id: s.id } }));
  }
  function avisarLlegada(x) {
    try { x.fn(x.el); } catch (error) { console.error(error); }
  }

  function medir() {
    pendiente = false;
    var y = window.scrollY, alto = window.innerHeight;
    if (barra) { barra.classList.toggle('fija', y > 40); }
    // el frente va al 58 % de la pantalla; en la última pantalla de recorrido se adelanta hasta llegar al final
    // del documento justo cuando se toca el fondo (si no, en pantallas altas la puesta a tierra no se alcanzaría)
    var fin = raiz.scrollHeight;
    var frente = Math.min(fin, y + alto * 0.58 + Math.max(0, (y + alto) - (fin - alto * 0.42)));
    var tope = pagina ? pagina.getBoundingClientRect().top + y : 0;
    var avance = pagina ? Math.max(0, Math.min(1, (frente - tope) / pagina.offsetHeight)) : 0;
    S.frente = frente;
    S.avance = avance;
    // solo en los elementos marcados con data-frente (así no se recalcula el estilo de toda la página)
    conFrente.forEach(function (el) {
      el.style.setProperty('--avance', avance.toFixed(4));
      el.style.setProperty('--frente', Math.round(frente - tope) + 'px');
    });
    if (S.listo) {
      nodos.forEach(function (n) {
        var r = n.getBoundingClientRect();
        n.classList.toggle('vivo', r.top + r.height / 2 + y <= frente);
      });
      secciones.forEach(function (s) {
        if (!s.classList.contains('energizada') && puntoDeLlegada(s, y) <= frente) { energizar(s); }
      });
      luces.forEach(function (l) {
        if (!l.classList.contains('prendida') && l.getBoundingClientRect().top < alto * 0.86) { l.classList.add('prendida'); }
      });
      llegadas = llegadas.filter(function (x) {
        if (x.el.getBoundingClientRect().top + y <= frente) { avisarLlegada(x); return false; }
        return true;
      });
      var actual = '';
      secciones.forEach(function (s) { if (s.getBoundingClientRect().top <= alto * 0.4) { actual = s.id; } });
      enlaces.forEach(function (a) { a.classList.toggle('aqui', a.getAttribute('href') === '#' + actual); });
    }
    oyentes.forEach(function (fn) {
      try { fn(S); } catch (error) { console.error(error); }
    });
  }
  function pedir() { if (!pendiente) { pendiente = true; requestAnimationFrame(medir); } }
  function terminar() {
    if (S.listo) { return; }
    S.listo = true;
    medir();
  }

  // Ganchos para las demás partes del sitio
  S.medir = medir;                                       // mide ya (lo usa la entrada)
  S.pedir = pedir;                                       // mide en el próximo cuadro
  S.alMedir = function (fn) { oyentes.push(fn); };       // fn(SITIO) en cada medida (scroll, cambio de tamaño)
  S.alArrancar = function (fn) { if (arrancado) { fn(); } else { alArrancar.push(fn); } };
  S.alLlegar = function (el, fn) {                       // fn(el) una vez, cuando el frente llega al borde de arriba de el
    var x = { el: el, fn: fn };
    if (arrancado && S.quieto) { avisarLlegada(x); } else { llegadas.push(x); }
  };
  S.entrada = function (fn) { entrada = fn; };           // la secuencia de entrada: fn(terminar)
  S.seguirFrente = function (el) {                       // el recibe --avance y --frente como los [data-frente]
    if (conFrente.indexOf(el) < 0) { conFrente.push(el); }
  };

  // Menú en el celular: al abrirlo, el foco entra al primer enlace y lo que queda detrás no se puede alcanzar con
  // el teclado; Escape lo cierra y el foco vuelve al botón.
  var botonMenu = $('.barra__menu'), menu = $('#menu');
  var detras = $$('body > *').filter(function (el) { return el !== barra && el.tagName !== 'SCRIPT'; })
    .concat([$('.marca', barra), $('.barra__cta', barra)].filter(Boolean));
  function menuAbierto() { return !!menu && menu.classList.contains('abierto'); }
  function abrirMenu() {
    menu.classList.add('abierto');
    botonMenu.setAttribute('aria-expanded', 'true');
    botonMenu.lastElementChild.textContent = 'Cerrar';
    detras.forEach(function (el) { el.inert = true; });
    var primero = $('a', menu);
    if (primero) { primero.focus(); }
  }
  function cerrarMenu(devolverFoco) {
    if (!menuAbierto()) { return; }
    menu.classList.remove('abierto');
    botonMenu.setAttribute('aria-expanded', 'false');
    botonMenu.lastElementChild.textContent = 'Menú';
    detras.forEach(function (el) { el.inert = false; });
    if (devolverFoco) { botonMenu.focus(); }
  }
  if (botonMenu && menu) {
    botonMenu.addEventListener('click', function () {
      if (menuAbierto()) { cerrarMenu(true); } else { abrirMenu(); }
    });
    enlaces.forEach(function (a) { a.addEventListener('click', function () { cerrarMenu(false); }); });
    d.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && menuAbierto()) { ev.preventDefault(); cerrarMenu(true); }
    });
    // si la pantalla pasa a ser de computadora con el menú abierto, se cierra
    var celular = matchMedia('(max-width: 899px)');
    var alCambiar = function () { if (!celular.matches) { cerrarMenu(false); } };
    if (celular.addEventListener) { celular.addEventListener('change', alCambiar); } else if (celular.addListener) { celular.addListener(alCambiar); }
  }

  // Visor de fotos mínimo: lo abre cualquier botón .ver; recorre las fotos con su mismo data-grupo.
  function visorMinimo() {
    var visor = $('#visor');
    if (!visor || !visor.showModal) { return null; }
    var imagen = $('img', visor), pie = $('.visor__pie', visor), antes = $('[data-visor="antes"]', visor), despues = $('[data-visor="despues"]', visor);
    if (!imagen || !pie || !antes || !despues) { return null; }
    var grupo = [], pos = 0;
    var mostrar = function (i) {
      pos = (i + grupo.length) % grupo.length;
      var b = grupo[pos], mini = $('img', b);
      imagen.src = b.getAttribute('data-grande');
      imagen.alt = mini ? mini.alt : '';
      var texto = (b.getAttribute('aria-label') || '').replace(/^Ampliar foto: |^Otra foto de /, '');
      pie.textContent = texto + (grupo.length > 1 ? '  (' + (pos + 1) + ' de ' + grupo.length + ')' : '');
      antes.hidden = despues.hidden = grupo.length < 2;
    };
    visor.addEventListener('click', function (ev) {
      var t = ev.target, que = t.getAttribute && t.getAttribute('data-visor');
      if (que === 'antes') { mostrar(pos - 1); } else if (que === 'despues') { mostrar(pos + 1); } else if (que === 'cerrar' || t === visor) { visor.close(); }
    });
    visor.addEventListener('keydown', function (ev) {
      if (ev.key === 'ArrowLeft') { mostrar(pos - 1); } else if (ev.key === 'ArrowRight') { mostrar(pos + 1); }
    });
    return {
      abrir: function (b) {
        grupo = $$('.ver[data-grupo="' + b.getAttribute('data-grupo') + '"]');
        mostrar(grupo.indexOf(b));
        visor.showModal();
      }
    };
  }
  d.addEventListener('click', function (ev) {
    var b = ev.target.closest ? ev.target.closest('.ver') : null;
    if (b && S.visor) { S.visor.abrir(b); }
  });

  // Arranque: al final de este archivo, cuando ya cargaron todas las partes.
  S.arrancar = function () {
    if (arrancado) { return; }
    arrancado = true;
    S.arrancado = true;
    alArrancar.forEach(function (fn) { try { fn(); } catch (error) { console.error(error); } });
    $$('[data-frente]').forEach(S.seguirFrente);
    if (!S.visor) { S.visor = visorMinimo(); }
    window.addEventListener('scroll', pedir, { passive: true });
    window.addEventListener('resize', pedir);
    if (S.quieto) {
      // todo en su estado final de una vez
      luces = $$('.luz');
      S.listo = true;
      medir();
      luces.forEach(function (l) { l.classList.add('prendida'); });
      secciones.forEach(energizar);
      llegadas.splice(0).forEach(avisarLlegada);
      return;
    }
    if (entrada) {
      // las fotos marcadas data-luz="entrada" las prende la propia entrada
      luces = $$('.luz').filter(function (l) { return l.getAttribute('data-luz') !== 'entrada'; });
      var seguro = setTimeout(terminar, 4000);
      var fin = function () { clearTimeout(seguro); terminar(); };
      try { entrada(fin); } catch (error) { console.error(error); fin(); }
    } else {
      luces = $$('.luz');
      terminar();
    }
  };
})();
} catch (error) { console.error('Falló la parte «base» del sitio:', error); }

/* inicio */
try {
/* Inicio: la entrada (la corriente llega por la acometida, se detiene en el interruptor general abierto, el
   interruptor cierra, la corriente baja a la barra y la barra reparte: prende el cuarto y se energizan las
   cifras), el conductor que acompaña el recorrido hasta la puesta a tierra y las luces del tablero de Nosotros.
   El conductor no salta con el scroll: va detrás del frente de corriente con inercia, y el punto del frente
   brilla más cuanto más rápido avanza. */
(function () {
  'use strict';
  var S = window.SITIO, raiz = document.documentElement;
  var riel = S.$('.riel');
  if (!riel) { return; }
  var carga = S.$('.riel__carga', riel), chispa = S.$('.riel__chispa', riel);
  if (!carga || !chispa) { return; }
  var inicio = S.$('#inicio');
  var interruptor = inicio ? S.$('.inicio__interruptor', inicio) : null;
  var foto = S.$('.inicio__foto');
  var barra = S.$('.inicio__barra'), barraCarga = barra ? barra.firstElementChild : null;
  var lecturas = S.$$('.inicio__cifra');
  var nosotros = S.$('#nosotros'), fotoNosotros = nosotros ? S.$('.nosotros__foto', nosotros) : null;
  var tierras = S.$$('.pagina > section > .nodo--tierra'), tierra = tierras[tierras.length - 1] || null;

  // tiempos de la entrada (ms) y de la barra
  var ESPERA = 110, LLEGADA = 300, PAUSA = 170, BAJADA = 430, BARRA = 780, SEGURO = 3300;
  // inercia del conductor (s) y velocidad a la que el frente brilla del todo (px/s)
  var INERCIA = 0.085, VELOCIDAD_PLENA = 1400;

  if (S.quieto) { raiz.classList.add('inicio-quieto'); }

  // Medidas en px desde arriba del conductor; se rehacen al cambiar el tamaño de la pantalla.
  var M = { ancho: 0, alto: 0, arriba: 0, nodo: 0, contacto: 0, barra: null, largo: 0, xFoto: null, xLecturas: [],
            toma: null, yLecturas: [], minimo: 0, fin: null };
  var valor = 0, brillo = 0, ultimo = 0, corriendo = false;
  var entrando = false, t0 = 0, fase = 0, terminarBase = null, seguro = 0;
  var barraT0 = null, barraP = 0, tomaHecha = false, fotoPrendida = false, pilotos = false;

  function yPagina(el) { return el.getBoundingClientRect().top + window.scrollY; }

  function medir() {
    M.ancho = window.innerWidth;
    M.alto = window.innerHeight;
    var arriba = yPagina(riel);
    M.arriba = arriba;
    if (interruptor) {
      var ri = interruptor.getBoundingClientRect();
      M.nodo = Math.max(0, ri.top + window.scrollY - arriba);
      M.contacto = M.nodo + ri.height * 12 / 44;   // el contacto fijo está a 12 de 44 del alto del símbolo
    }
    var rb = barra ? barra.getBoundingClientRect() : null;
    if (rb && rb.width > 0) {
      // computadora: la barra corre bajo la foto y de ella bajan las derivaciones de las cifras
      M.barra = rb.top + rb.height / 2 + window.scrollY - arriba;
      M.largo = rb.width;
      M.xFoto = foto ? foto.getBoundingClientRect().left - rb.left : null;
      M.xLecturas = lecturas.map(function (l) {
        var o = l.querySelector('.inicio__obra'), r = (o || l).getBoundingClientRect();
        return (o ? r.left + r.width / 2 : r.left) - rb.left;
      });
      M.toma = null;
      M.yLecturas = [];
    } else {
      // celular: una derivación del conductor alimenta el cuarto y cada lectura sale del conductor
      M.barra = null;
      M.toma = foto ? yPagina(foto) + (parseFloat(getComputedStyle(foto).getPropertyValue('--toma')) || 0) - arriba : null;
      M.yLecturas = lecturas.map(function (l) {
        var o = l.querySelector('.inicio__obra'), r = (o || l).getBoundingClientRect();
        return (o ? r.top + r.height / 2 : r.top + 44) + window.scrollY - arriba;
      });
    }
    M.minimo = M.barra !== null ? M.barra : (M.toma !== null ? M.toma : 0);
    if (tierra) {
      var rt = tierra.getBoundingClientRect();
      M.fin = Math.max(0, rt.top + rt.height / 2 + window.scrollY - arriba);
    } else {
      M.fin = null;
    }
  }

  // A dónde va la corriente: hasta el frente, pero nunca por encima de la barra del inicio (el inicio queda en
  // servicio desde que cierra el interruptor) ni más allá de la puesta a tierra.
  function metaActual() {
    var m = Math.max(S.frente - M.arriba, M.minimo);
    if (M.fin !== null) { m = Math.min(m, M.fin); }
    return Math.max(0, m);
  }

  // Hasta dónde llegó la corriente que se ve (px desde arriba del documento), para las demás partes del sitio:
  // SITIO.inicio.corriente() lo da y SITIO.inicio.alCorriente(fn) avisa fn(y) cada vez que la punta se mueve.
  var oyentesCorriente = [], avisada = null;
  function corriente() { return M.arriba + valor; }
  function avisarCorriente() {
    var y = Math.round(corriente());
    if (y === avisada) { return; }
    avisada = y;
    oyentesCorriente.forEach(function (fn) {
      try { fn(y); } catch (error) { console.error(error); }
    });
  }
  S.inicio = S.inicio || {};
  S.inicio.corriente = corriente;
  S.inicio.alCorriente = function (fn) { oyentesCorriente.push(fn); };

  function pintar() {
    var v = valor.toFixed(1);
    carga.style.height = v + 'px';
    chispa.style.transform = 'translate3d(0, ' + v + 'px, 0)';
    chispa.style.setProperty('--brillo', brillo.toFixed(3));
    riel.classList.toggle('riel--al-final', M.fin !== null && valor >= M.fin - 2);
    avisarCorriente();
  }
  // con movimiento reducido: el circuito completo, hasta la puesta a tierra
  function completo() {
    valor = M.fin !== null ? M.fin : riel.offsetHeight;
    carga.style.height = M.fin !== null ? M.fin + 'px' : '100%';
    avisarCorriente();
  }

  function prenderFoto() {
    if (fotoPrendida || !foto) { return; }
    fotoPrendida = true;
    foto.classList.add('prendida');
  }
  function cerrarInterruptor() {
    if (!interruptor) { return; }
    interruptor.classList.add('inicio__interruptor--linea', 'inicio__interruptor--cerrado');
  }

  // Lo que se energiza en el inicio según hasta dónde llegó la corriente.
  function repartir(t) {
    if (interruptor && valor >= M.nodo) { interruptor.classList.add('inicio__interruptor--linea'); }
    if (M.barra !== null) {
      if (barraT0 === null && valor >= M.barra - 0.5) {
        barraT0 = t;
        if (inicio) { inicio.classList.add('inicio--barra'); }
      }
      if (barraT0 !== null && barraP < 1) {
        var p = Math.min(1, (t - barraT0) / BARRA);
        barraP = 1 - Math.pow(1 - p, 3);
        if (barraCarga) { barraCarga.style.transform = 'scaleX(' + barraP.toFixed(4) + ')'; }
        var x = barraP * M.largo;
        if (M.xFoto !== null && x >= M.xFoto) { prenderFoto(); }
        lecturas.forEach(function (l, i) {
          if (x >= M.xLecturas[i]) { l.classList.add('inicio__cifra--viva', 'inicio__cifra--prendida'); }
        });
      }
    } else {
      if (M.toma !== null && !tomaHecha && valor >= M.toma) {
        tomaHecha = true;
        foto.classList.add('inicio__foto--toma');
        setTimeout(prenderFoto, 170);
      }
      lecturas.forEach(function (l, i) {
        var viva = valor >= M.yLecturas[i];
        l.classList.toggle('inicio__cifra--viva', viva);
        if (viva) { l.classList.add('inicio__cifra--prendida'); }
      });
    }
  }

  function acelera(p) { return p * p * p; }
  function suave(p) { return p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; }

  // La entrada, por fases: espera, la corriente llega al contacto del interruptor abierto, el interruptor cierra,
  // un instante, y la corriente baja hasta el frente (o hasta la barra).
  function entradaEn(t) {
    var s = t - t0;
    if (fase === 0) {
      if (s < ESPERA) { return 0; }
      fase = 1;
      riel.classList.add('riel--viva');
    }
    s -= ESPERA;
    if (fase === 1) {
      if (s < LLEGADA) { return M.contacto * acelera(s / LLEGADA); }
      fase = 2;
      cerrarInterruptor();
    }
    s -= LLEGADA;
    if (fase === 2) {
      if (s < PAUSA) { return M.contacto; }
      fase = 3;
      if (M.barra === null && M.toma === null) { prenderFoto(); }
    }
    s -= PAUSA;
    var meta = metaActual();
    if (s < BAJADA) { return M.contacto + (meta - M.contacto) * suave(s / BAJADA); }
    terminarEntrada();
    return meta;
  }

  function terminarEntrada() {
    if (!entrando) { return; }
    entrando = false;
    clearTimeout(seguro);
    cerrarInterruptor();
    riel.classList.add('riel--viva');
    if (terminarBase) { var f = terminarBase; terminarBase = null; f(); }
  }

  function cuadro(t) {
    var dt = ultimo ? Math.min(0.05, (t - ultimo) / 1000) : 1 / 60;
    ultimo = t;
    var antes = valor;
    var meta;
    if (entrando) {
      valor = entradaEn(t);
      meta = valor;
    } else {
      meta = metaActual();
      valor += (meta - valor) * (1 - Math.exp(-dt / INERCIA));
      if (Math.abs(meta - valor) < 0.4) { valor = meta; }
    }
    var velocidad = Math.abs(valor - antes) / Math.max(dt, 0.001);
    brillo += (Math.min(1, velocidad / VELOCIDAD_PLENA) - brillo) * (1 - Math.exp(-dt / 0.14));
    if (brillo < 0.004) { brillo = 0; }
    pintar();
    repartir(t);
    if (entrando || valor !== meta || brillo > 0 || (barraT0 !== null && barraP < 1)) {
      requestAnimationFrame(cuadro);
    } else {
      corriendo = false;
      ultimo = 0;
    }
  }
  function despertar() {
    if (corriendo) { return; }
    corriendo = true;
    ultimo = 0;
    requestAnimationFrame(cuadro);
  }

  // Todo en su sitio de una vez (movimiento reducido, página abierta más abajo o pestaña en segundo plano).
  function enSuSitio() {
    valor = metaActual();
    brillo = 0;
    cerrarInterruptor();
    riel.classList.add('riel--viva');
    if (M.barra !== null) {
      barraT0 = -BARRA;
      barraP = 1;
      if (inicio) { inicio.classList.add('inicio--barra'); }
      if (barraCarga) { barraCarga.style.transform = 'none'; }
      lecturas.forEach(function (l) { l.classList.add('inicio__cifra--viva'); });
    } else if (foto && M.toma !== null) {
      tomaHecha = true;
      foto.classList.add('inicio__foto--toma');
    }
    lecturas.forEach(function (l) { l.classList.add('inicio__cifra--prendida'); });
    prenderFoto();
    pintar();
    repartir(0);
  }

  // Las luces piloto del tablero prenden cuando la corriente llegó a Nosotros, la foto ya prendió y las
  // propias lámparas están a la vista (si no, el destello pasaría fuera de la pantalla).
  var lamparas = fotoNosotros ? S.$$('.nosotros__luces ellipse', fotoNosotros) : [];
  function revisarPilotos() {
    if (pilotos || !nosotros || !nosotros.classList.contains('energizada')) { return; }
    if (fotoNosotros && fotoNosotros.classList.contains('luz') && !fotoNosotros.classList.contains('prendida')) { return; }
    if (lamparas.length) {
      var abajo = 0, arriba = Infinity;
      lamparas.forEach(function (l) {
        var r = l.getBoundingClientRect();
        abajo = Math.max(abajo, r.bottom);
        arriba = Math.min(arriba, r.top);
      });
      if (abajo > window.innerHeight * 0.94 || arriba < 0) { return; }
    }
    pilotos = true;
    nosotros.classList.add('nosotros--viva');
  }

  S.alArrancar(function () {
    medir();
    chispa.style.top = '0px';
    if (S.quieto) {
      completo();
      return;
    }
    valor = 0;
    pintar();
  });

  S.alMedir(function () {
    if (window.innerWidth !== M.ancho) {
      // cambió el ancho: todo se reacomoda y la corriente queda en su sitio sin recorrer la página
      medir();
      if (S.quieto) {
        completo();
      } else if (!entrando) {
        valor = metaActual();
        pintar();
      }
    } else if (window.innerHeight !== M.alto) {
      // solo cambió el alto (la barra del navegador del celular): el frente se mueve y la corriente lo sigue
      M.alto = window.innerHeight;
    }
    revisarPilotos();
    if (S.quieto) { return; }
    if (!entrando && S.listo) { despertar(); }
  });

  // Si la página cambia de alto (terminó de cargar, se abre un servicio, cambia la letra), la puesta a tierra
  // y la barra se mueven: se vuelve a medir y la corriente va a su nuevo sitio.
  var remedirPedido = false;
  function remedir() {
    remedirPedido = false;
    medir();
    if (S.quieto) {
      completo();
    } else if (!entrando && S.listo) {
      despertar();
    }
  }
  function pedirRemedir() {
    if (!remedirPedido) { remedirPedido = true; requestAnimationFrame(remedir); }
  }
  window.addEventListener('load', pedirRemedir);
  var pagina = S.$('.pagina');
  if (pagina && window.ResizeObserver) { new ResizeObserver(pedirRemedir).observe(pagina); }

  S.entrada(function (terminar) {
    terminarBase = terminar;
    entrando = true;
    S.medir();
    medir();
    // si la página abrió más abajo (recarga o enlace a una sección), no hay entrada: todo en su sitio
    if (window.scrollY > 120 || document.hidden) {
      entrando = false;
      enSuSitio();
      var f = terminarBase; terminarBase = null; f();
      return;
    }
    fase = 0;
    t0 = performance.now();
    ultimo = 0;
    corriendo = true;
    requestAnimationFrame(function (t) { t0 = t; cuadro(t); });
    // si algo se detiene (pestaña en segundo plano), la entrada termina igual
    seguro = setTimeout(function () {
      if (!entrando) { return; }
      entrando = false;
      enSuSitio();
      if (terminarBase) { var g = terminarBase; terminarBase = null; g(); }
    }, SEGURO);
  });
})();
} catch (error) { console.error('Falló la parte «inicio» del sitio:', error); }

/* servicios */
try {
/* Servicios: el tablero de distribución y el último tramo del conductor.
   La barra del tablero recibe tensión cuando la corriente del conductor llega a su símbolo (y la pierde si se
   sube por encima): como toda barra, se energiza entera de una vez. Cada interruptor lo cierra o lo abre la
   persona: al cerrarlo, la corriente pasa a la carga del circuito y se ve el servicio completo; sus fotos prenden
   cuando el circuito tiene tensión y ya están a la vista. En el contacto, cuando la corriente llega a la esquina,
   corre el último tramo hasta la puesta a tierra. */
(function () {
  'use strict';
  var S = window.SITIO;
  var seccion = S.$('#servicios');
  var tablero = seccion ? S.$('.alimentadores', seccion) : null;
  var simbolo = seccion ? S.$(':scope > .nodo', seccion) : null;
  var contacto = S.$('#contacto');
  var acometida = contacto ? S.$('.contacto__acometida', contacto) : null;
  var alis = tablero ? S.$$('.ali', tablero) : [];
  var riel = S.$('.riel'), carga = riel ? S.$('.riel__carga', riel) : null;
  var conductor = S.inicio && S.inicio.corriente && S.inicio.alCorriente ? S.inicio : null;
  var tension = null, viva = null, esperas = [];

  // Sin JavaScript los ocho circuitos se ven abiertos (con su botón diciendo que lo están); con él, cada botón dice
  // si su circuito está cerrado o no.
  alis.forEach(function (ali) {
    var boton = S.$('.ali__boton', ali);
    if (boton) { boton.setAttribute('aria-expanded', ali.classList.contains('ali--conectado') ? 'true' : 'false'); }
  });

  // Hasta dónde llegó la corriente (px desde arriba del documento): la punta de la parte energizada del
  // conductor tal como se ve (llega con un poco de inercia); si no se puede saber, el frente de corriente.
  function corriente() {
    if (conductor) { return conductor.corriente(); }
    if (carga) {
      var r = carga.getBoundingClientRect();
      if (r.width > 0) { return r.bottom + window.scrollY; }
    }
    return S.frente;
  }

  // ¿Ya se ve la carga del circuito? (su primera foto entró a la pantalla; sin fotos, da igual). Al recorrer la
  // página, cuando ya entró un buen trecho; al cerrar el interruptor, con que asome
  function aLaVista(ali, parte) {
    var f = ali.querySelector('.ali__foto');
    return !f || f.getBoundingClientRect().top < window.innerHeight * parte;
  }

  // los circuitos cerrados prenden su carga una vez por cierre (si la barra pierde tensión y la recupera, las
  // fotos solo vuelven, sin el arranque)
  function encenderCargas(parte) {
    if (!tension) { return; }
    alis.forEach(function (ali) {
      if (ali.classList.contains('ali--conectado') && !ali.classList.contains('ali--encendida') && (S.quieto || aLaVista(ali, parte))) {
        ali.classList.add('ali--encendida');
      }
    });
  }

  function ponerTension(v) {
    if (v === tension) { return; }
    tension = v;
    seccion.classList.toggle('alimentadores--tension', v);
  }

  // la persona acciona un interruptor: lo cierra (el servicio se abre) o lo abre (se cierra)
  function accionar(ali, boton, i) {
    var cerrar = !ali.classList.contains('ali--conectado');
    ali.classList.toggle('ali--conectado', cerrar);
    boton.setAttribute('aria-expanded', cerrar ? 'true' : 'false');
    if (cerrar) {
      encenderCargas(1);
    } else {
      ali.classList.remove('ali--encendida');
    }
    if (S.quieto) { return; }
    // en el celular, un golpe corto como el del mecanismo al cerrar o abrir
    if (navigator.vibrate) { try { navigator.vibrate(12); } catch (error) { /* sin vibración */ } }
    // la maniobra: el arco en el contacto y la entrada del contenido (se vuelve a correr en cada maniobra)
    clearTimeout(esperas[i]);
    ali.classList.remove('ali--maniobra');
    void ali.offsetWidth;
    ali.classList.add('ali--maniobra');
    esperas[i] = setTimeout(function () { ali.classList.remove('ali--maniobra'); }, 1800);
  }

  alis.forEach(function (ali, i) {
    var boton = S.$('.ali__boton', ali);
    if (!boton) { return; }
    boton.addEventListener('click', function () { accionar(ali, boton, i); });
  });

  // ¿llegó la corriente a la barra del tablero? ¿y a la esquina donde empieza el último tramo?
  function revisar() {
    if (!S.listo) { return; }
    var y = window.scrollY, hasta = S.quieto ? 0 : corriente(), barra = null, tramo = null;
    if (tablero) {
      var r = (simbolo || tablero).getBoundingClientRect();
      barra = (simbolo ? r.top + r.height / 2 : r.top) + y;
    }
    if (acometida) { tramo = acometida.getBoundingClientRect().top + 1 + y; }
    if (barra !== null) {
      ponerTension(S.quieto || barra <= hasta + 1);
      encenderCargas(0.86);
    }
    if (tramo !== null) {
      var v = S.quieto || tramo <= hasta + 3;
      if (v !== viva) {
        viva = v;
        contacto.classList.toggle('contacto--viva', v);
      }
    }
  }
  S.alMedir(revisar);
  // el conductor sigue avanzando un instante después del último movimiento: cada vez que su punta se mueve, se revisa
  if (!S.quieto) {
    if (conductor) {
      conductor.alCorriente(revisar);
    } else if (carga && window.MutationObserver) {
      new MutationObserver(revisar).observe(carga, { attributes: true, attributeFilter: ['style', 'class'] });
    }
  }

  // la corriente de los circuitos cerrados solo corre mientras el tablero está a la vista
  if (seccion && tablero) {
    if (window.IntersectionObserver && !S.quieto) {
      new IntersectionObserver(function (entradas) {
        entradas.forEach(function (en) { seccion.classList.toggle('alimentadores--vista', en.isIntersecting); });
      }).observe(tablero);
    } else {
      seccion.classList.add('alimentadores--vista');
    }
  }
})();
} catch (error) { console.error('Falló la parte «servicios» del sitio:', error); }

/* proyectos */
try {
/* Proyectos: los capítulos se encienden cuando les llega la corriente, los generadores de los esquemas se
   sincronizan, los filtros del índice reparten la corriente al tipo escogido y el visor de fotos (teclado, gestos,
   contador, precarga de la siguiente y la foto que crece desde su lugar en la página). */
(function () {
  'use strict';
  var S = window.SITIO, d = document, raiz = d.documentElement;
  var seccion = S.$('#proyectos');
  var P = S.proyectos = {};

  function curva(p) { return 1 - Math.pow(1 - p, 3); }

  // ---------------------------------------------------------------- capítulos: llega la corriente
  if (seccion) {
    S.$$('.obra', seccion).forEach(function (obra) {
      S.alLlegar(obra, function () { obra.classList.add('obra--viva'); });
      S.$$('.obra__datos, .obra__par', obra).forEach(function (el) {
        S.alLlegar(el, function () { el.classList.add('obra__vivo'); });
      });
      var galeria = S.$('.obra__galeria', obra);
      if (galeria) { S.alLlegar(galeria, function () { galeria.classList.add('obra__galeria--viva'); }); }
    });
  }

  // La foto grande de cada capítulo se mueve un poco más lento que la página (solo con movimiento).
  var lienzos = seccion ? S.$$('.obra__lienzo', seccion) : [];
  if (!S.quieto && lienzos.length) {
    S.alMedir(function () {
      var alto = window.innerHeight, cambios = [];
      lienzos.forEach(function (l) {
        var r = l.parentNode.getBoundingClientRect();
        if (r.bottom > -80 && r.top < alto + 80) {
          var p = Math.max(-1, Math.min(1, (r.top + r.height / 2 - alto / 2) / (alto / 2 + r.height / 2)));
          cambios.push([l, (p * -3.6).toFixed(2)]);
        }
      });
      cambios.forEach(function (c) { c[0].style.transform = 'translate3d(0,' + c[1] + '%,0)'; });
    });
  }

  // ---------------------------------------------------------------- esquemas: generadores que se sincronizan
  // Cada generador lleva su onda. Antes de que llegue la corriente, cada onda va a su propio paso (fuera de fase).
  // Al llegar: con red pública, la barra queda con la tensión de la red y cada generador se sincroniza a ella,
  // uno tras otro; sin red, el primero entra a la barra y los demás se sincronizan con él. Ya en línea, todas las
  // ondas siguen juntas.
  var PERIODO = 24, REF = 0.32, ARRANQUE = [0.37, 0.71, 0.18, 0.55, 0.9, 0.26], DESLIZ = [0.55, -0.42, 0.74, -0.6, 0.46, -0.68];
  var esquemas = [];
  if (seccion) {
    S.$$('.obra__esquema', seccion).forEach(function (el) {
      var gens = S.$$('.obra__gen', el).map(function (g, i) {
        return { el: g, onda: S.$('.obra__onda', g), d0: ARRANQUE[i % 6], s: DESLIZ[i % 6], estado: 'libre', t0: 0, desde: 0 };
      });
      var esq = { el: el, gens: gens, red: !!S.$('.obra__carga--red', el), visible: false };
      esquemas.push(esq);
      S.alLlegar(el, function () { encender(esq); });
    });
  }
  function encender(esq) {
    if (esq.el.classList.contains('obra__esquema--vivo')) { return; }
    esq.el.classList.add('obra__esquema--vivo');
    if (!esq.gens.length) { return; }
    if (S.quieto) {
      esq.gens.forEach(function (g) { g.estado = 'en-linea'; g.el.classList.add('obra__gen--en-linea'); if (g.onda) { g.onda.removeAttribute('transform'); } });
      return;
    }
    var espera = esq.red ? 1250 : 0;
    esq.gens.forEach(function (g, i) {
      setTimeout(function () {
        if (!esq.red && i === 0) { enLinea(g); } else { g.estado = 'sincronizando'; g.t0 = 0; }
      }, espera + i * 760);
    });
    animarOndas();
  }
  function enLinea(g) {
    g.estado = 'en-linea';
    g.el.classList.add('obra__gen--en-linea');
  }
  function desfase(g, t) {
    if (g.estado === 'en-linea') { return 0; }
    var libre = g.d0 + g.s * t / 1000;
    if (g.estado === 'libre') { return libre; }
    if (!g.t0) { g.t0 = t; g.desde = ((libre % 1) + 1.5) % 1 - 0.5; }   // lo que falta para alinearse, entre -0.5 y 0.5
    var p = Math.min(1, (t - g.t0) / 900);
    if (p >= 1) { enLinea(g); return 0; }
    return g.desde * (1 - curva(p));
  }
  var girando = false;
  function cuadroOndas(t) {
    var algo = false;
    esquemas.forEach(function (esq) {
      if (!esq.visible) { return; }
      algo = true;
      esq.gens.forEach(function (g) {
        if (!g.onda) { return; }
        var fase = t / 1000 * REF + desfase(g, t);
        g.onda.setAttribute('transform', 'translate(' + (-(((fase % 1) + 1) % 1) * PERIODO).toFixed(2) + ' 0)');
      });
    });
    if (algo) { requestAnimationFrame(cuadroOndas); } else { girando = false; }
  }
  function animarOndas() {
    if (girando || S.quieto) { return; }
    girando = true;
    requestAnimationFrame(cuadroOndas);
  }
  if (esquemas.length && !S.quieto && 'IntersectionObserver' in window) {
    var mirador = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (en) {
        esquemas.forEach(function (esq) { if (esq.el === en.target) { esq.visible = en.isIntersecting; } });
      });
      animarOndas();
    }, { rootMargin: '120px 0px' });
    esquemas.forEach(function (esq) { mirador.observe(esq.el); });
  }

  // ---------------------------------------------------------------- índice: filtros por tipo y búsqueda
  var indice = S.$('#indice');
  if (indice) {
    var lista = S.$('.filtros__lista', indice), aviso = S.$('.indice__aviso', indice), rejilla = S.$('#rejilla');
    var grupos = S.$$('.indice__grupo', indice), filtros = S.$('.filtros', indice), nada = S.$('.indice__nada', indice);
    var arriba = S.$('.indice__arriba', indice), tipo = 'todos', campo = null;
    // cada tipo de proyecto recibe la corriente cuando el frente llega a su título
    grupos.forEach(function (g) {
      var t = S.$('.indice__titulo', g);
      if (t) { S.alLlegar(t, function () { g.classList.add('indice__grupo--vivo'); }); }
    });
    // el texto de cada ficha, sin tildes ni mayúsculas, para buscar
    var llano = function (s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); };
    var fichas = S.$$('.proy', indice).map(function (p) {
      var t = S.$('.proy__texto', p);
      return { el: p, grupo: p.closest('.indice__grupo'), texto: llano(t ? t.textContent : p.textContent) };
    });
    // sin JavaScript son enlaces a cada tipo; aquí se vuelven botones que filtran
    var chips = S.$$('.filtro', indice).map(function (a) {
      var b = d.createElement('button');
      b.type = 'button';
      b.className = a.className;
      b.setAttribute('data-filtro', a.getAttribute('data-filtro'));
      b.setAttribute('aria-pressed', a.getAttribute('data-filtro') === 'todos' ? 'true' : 'false');
      b.setAttribute('aria-controls', 'rejilla');
      b.innerHTML = a.innerHTML;
      a.parentNode.replaceChild(b, a);
      return b;
    });
    // la búsqueda (solo existe con JavaScript): por lugar, obra o trabajo, en el texto de cada proyecto
    if (arriba && fichas.length) {
      var caja = d.createElement('label');
      caja.className = 'indice__buscar';
      caja.innerHTML = '<span class="indice__buscar-rotulo">Buscar</span>' +
        '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg>' +
        '<input type="search" autocomplete="off" spellcheck="false" placeholder="Bávaro, subestación, CCTV…" aria-controls="rejilla">';
      arriba.appendChild(caja);
      campo = S.$('input', caja);
    }
    var carga = function () {
      var activo = chips.filter(function (c) { return c.getAttribute('aria-pressed') === 'true'; })[0];
      // si los filtros pasan a dos filas, la barra queda como una raya arriba, sin la corriente hasta el escogido
      var filas = chips.length > 1 && chips[chips.length - 1].offsetTop > chips[0].offsetTop + 4;
      if (filtros) {
        filtros.classList.toggle('filtros--filas', filas);
        indice.style.setProperty('--filtros-alto', filtros.offsetHeight + 'px');
      }
      if (activo && lista) { lista.style.setProperty('--hasta', filas ? '0px' : Math.round(activo.offsetLeft + activo.offsetWidth / 2) + 'px'); }
    };
    // aplica el tipo escogido y la búsqueda; cada botón y cada tipo muestran cuántos quedan
    var aplicar = function () {
      var palabras = campo ? llano(campo.value).split(/\s+/).filter(Boolean) : [];
      var porTipo = {}, total = 0, visibles = 0;
      fichas.forEach(function (f) {
        var cat = f.grupo ? f.grupo.getAttribute('data-cat') : '';
        var dice = palabras.every(function (w) { return f.texto.indexOf(w) >= 0; });
        if (dice) { porTipo[cat] = (porTipo[cat] || 0) + 1; total++; }
        var ve = dice && (tipo === 'todos' || cat === tipo);
        f.el.hidden = !ve;
        if (ve) { visibles++; }
      });
      grupos.forEach(function (g) {
        var cat = g.getAttribute('data-cat'), n = porTipo[cat] || 0;
        g.hidden = !(n && (tipo === 'todos' || cat === tipo));
        var cuenta = S.$('.indice__cuenta', g);
        if (cuenta) { cuenta.textContent = n; }
      });
      chips.forEach(function (c) {
        var cat = c.getAttribute('data-filtro'), b = S.$('b', c);
        if (b) { b.textContent = cat === 'todos' ? total : (porTipo[cat] || 0); }
      });
      if (aviso) { aviso.textContent = visibles + (visibles === 1 ? ' proyecto' : ' proyectos'); }
      if (nada) {
        nada.hidden = visibles > 0;
        nada.textContent = visibles ? '' : 'Ningún proyecto coincide con «' + (campo ? campo.value.trim() : '') + '».';
      }
      S.pedir();
      return visibles;
    };
    var filtrar = P.filtrar = function (cual, mover) {
      var hay = false;
      chips.forEach(function (c) { if (c.getAttribute('data-filtro') === cual) { hay = true; } });
      tipo = hay ? cual : 'todos';
      chips.forEach(function (c) { c.setAttribute('aria-pressed', String(c.getAttribute('data-filtro') === tipo)); });
      aplicar();
      carga();
      var activo = chips.filter(function (c) { return c.getAttribute('aria-pressed') === 'true'; })[0];
      if (activo && lista && lista.scrollWidth > lista.clientWidth) {
        var izq = activo.offsetLeft - (lista.clientWidth - activo.offsetWidth) / 2;
        lista.scrollTo({ left: Math.max(0, izq), behavior: S.quieto ? 'auto' : 'smooth' });
      }
      if (mover && rejilla) {
        // el principio de lo filtrado queda a la vista, justo debajo de la barra de filtros (que va pegada arriba)
        var tope = rejilla.getBoundingClientRect().top;
        var pegada = filtros ? (parseFloat(getComputedStyle(filtros).top) || 0) + filtros.offsetHeight : 0;
        if (tope < pegada || tope > window.innerHeight * 0.7) {
          window.scrollTo({ top: Math.max(0, window.scrollY + tope - pegada - 20), behavior: S.quieto ? 'instant' : 'smooth' });
        }
      }
      if (mover && !S.quieto && rejilla && rejilla.animate) {
        S.$$('.indice__grupo:not([hidden])', rejilla).slice(0, 2).forEach(function (g, i) {
          g.animate([{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }],
                    { duration: 520, delay: i * 90, easing: 'cubic-bezier(.2,.75,.2,1)', fill: 'backwards' });
        });
      }
    };
    chips.forEach(function (c) {
      c.addEventListener('click', function () { filtrar(c.getAttribute('data-filtro'), true); });
    });
    if (campo) {
      campo.addEventListener('input', aplicar);
      campo.addEventListener('keydown', function (ev) {
        if (ev.key === 'Escape' && campo.value) { ev.preventDefault(); campo.value = ''; aplicar(); }
        else if (ev.key === 'Enter') { ev.preventDefault(); filtrar(tipo, true); }
      });
    }
    S.alArrancar(function () {
      var pedido = /^#indice-([\w-]+)$/.exec(location.hash);
      filtrar(pedido ? pedido[1] : 'todos', false);
      if (pedido) { setTimeout(function () { var g = S.$('#rejilla'); if (g) { g.scrollIntoView(); } }, 0); }
    });
    window.addEventListener('resize', carga);
  }

  // ---------------------------------------------------------------- el visor de fotos
  var visor = S.$('#visor');
  if (!visor || !visor.showModal) { return; }
  var marco = S.$('.visor__marco', visor), escena = S.$('.visor__escena', visor), pista = S.$('.visor__pista', visor);
  var capas = S.$$('.visor__capa', visor), titulo = S.$('.visor__titulo', visor), actual = S.$('.visor__actual', visor);
  var total = S.$('.visor__total', visor), tira = S.$('.visor__tira', visor), estado = S.$('.visor__estado', visor);
  var antes = S.$('[data-visor="antes"]', visor), despues = S.$('[data-visor="despues"]', visor);
  if (!capas.length || !pista) { return; }
  var botones = [], fotos = [], pos = 0, frente = 0, origen = null, cache = {}, toque = null;
  marco.setAttribute('tabindex', '-1');

  function noche() {
    return (getComputedStyle(raiz).getPropertyValue('--noche-rgb') || '0, 0, 0').trim();
  }
  function dos(n) { return (n < 10 ? '0' : '') + n; }
  function datos(b) {
    var mini = b.querySelector('img');
    var nombre = (b.getAttribute('aria-label') || '').replace(/^Ampliar foto: |^Otra foto de /, '');
    return {
      grande: b.getAttribute('data-grande'),
      mini: b.getAttribute('data-mini') || (mini ? (mini.currentSrc || mini.src) : b.getAttribute('data-grande')),
      alt: mini ? mini.alt : nombre,
      nombre: nombre,
      ancho: mini ? +mini.getAttribute('width') : 0,
      alto: mini ? +mini.getAttribute('height') : 0
    };
  }
  function precargar(f, fn) {
    if (!f) { return; }
    var im = cache[f.grande];
    if (!im) { im = cache[f.grande] = new Image(); im.decoding = 'async'; im.src = f.grande; }
    if (fn) {
      if (im.complete && im.naturalWidth) { fn(); } else { im.addEventListener('load', fn, { once: true }); }
    }
  }
  function poner(capa, f) {
    capa.alt = f.alt;
    var im = cache[f.grande];
    if (im && im.complete && im.naturalWidth) { capa.src = f.grande; return; }
    // primero la foto que ya está cargada en la página, y la grande en cuanto llegue
    capa.src = f.mini;
    precargar(f, function () { if (fotos[pos] === f && capa.classList.contains('visor__capa--vista')) { capa.src = f.grande; } });
  }
  function armarTira() {
    tira.textContent = '';
    tira.hidden = fotos.length < 2;
    if (fotos.length < 2) { return; }
    fotos.forEach(function (f, i) {
      var b = d.createElement('button'), im = d.createElement('img');
      b.type = 'button';
      b.className = 'visor__mini';
      b.setAttribute('data-ir', String(i));
      b.setAttribute('aria-label', 'Foto ' + (i + 1) + ' de ' + fotos.length);
      im.src = f.mini;
      im.alt = '';
      im.decoding = 'async';
      b.appendChild(im);
      tira.appendChild(b);
    });
  }
  function marcar() {
    var n = fotos.length;
    actual.textContent = dos(pos + 1);
    total.textContent = n > 1 ? ' / ' + dos(n) : '';
    antes.hidden = despues.hidden = n < 2;
    estado.textContent = n > 1 ? 'Foto ' + (pos + 1) + ' de ' + n : '';
    S.$$('.visor__mini', tira).forEach(function (b, i) {
      if (i === pos) {
        b.setAttribute('aria-current', 'true');
        var izq = b.offsetLeft - (tira.clientWidth - b.offsetWidth) / 2;
        if (tira.scrollWidth > tira.clientWidth) { tira.scrollTo({ left: Math.max(0, izq), behavior: S.quieto ? 'auto' : 'smooth' }); }
      } else {
        b.removeAttribute('aria-current');
      }
    });
  }
  function mostrar(i, dir, desde) {
    var n = fotos.length;
    if (!n) { return; }
    pos = ((i % n) + n) % n;
    var f = fotos[pos], vieja = capas[frente], nueva = capas[1 - frente];
    frente = 1 - frente;
    vieja.getAnimations().forEach(function (a) { a.cancel(); });
    nueva.getAnimations().forEach(function (a) { a.cancel(); });
    vieja.style.transform = nueva.style.transform = '';
    poner(nueva, f);
    nueva.classList.add('visor__capa--vista');
    vieja.classList.remove('visor__capa--vista');
    if (dir && !S.quieto && nueva.animate) {
      var w = escena.clientWidth, d0 = desde || 0;
      vieja.animate([{ transform: 'translate3d(' + d0 + 'px,0,0)', opacity: 1 },
                     { transform: 'translate3d(' + (-dir * Math.max(w * .22, Math.abs(d0) + 80)) + 'px,0,0)', opacity: 0 }],
                    { duration: 380, easing: 'cubic-bezier(.3,.7,.2,1)' });
      nueva.animate([{ transform: 'translate3d(' + (dir * Math.min(w * .16, 160)) + 'px,0,0)', opacity: 0 },
                     { transform: 'none', opacity: 1 }], { duration: 480, easing: 'cubic-bezier(.2,.75,.2,1)' });
    }
    marcar();
    precargar(fotos[(pos + 1) % n]);
    precargar(fotos[(pos - 1 + n) % n]);
  }
  function pasar(dir) { if (fotos.length > 1) { mostrar(pos + dir, dir); } }

  // la caja que ocupa la foto dentro del visor (la foto entera, sin recortar)
  function cajaFoto(f) {
    var rp = pista.getBoundingClientRect();
    var iw = f.ancho || 4, ih = f.alto || 3, s = Math.min(rp.width / iw, rp.height / ih);
    var w = iw * s, h = ih * s;
    return { rp: rp, x: rp.left + (rp.width - w) / 2, y: rp.top + (rp.height - h) / 2, w: w, h: h };
  }
  // la foto crece desde su lugar en la página (o vuelve a él)
  function viaje(b, f, vuelta) {
    var mini = b && b.querySelector('img');
    if (!mini || !mini.getBoundingClientRect) { return null; }
    var r0 = mini.getBoundingClientRect();
    if (r0.bottom < 0 || r0.top > window.innerHeight || !r0.width) { return null; }
    var c = cajaFoto(f), k = Math.max(r0.width / c.w, r0.height / c.h);
    var dx = r0.left + r0.width / 2 - (c.rp.left + c.rp.width / 2), dy = r0.top + r0.height / 2 - (c.rp.top + c.rp.height / 2);
    var t = Math.max(0, c.rp.height / 2 - r0.height / (2 * k)), l = Math.max(0, c.rp.width / 2 - r0.width / (2 * k));
    var lejos = { transform: 'translate3d(' + dx + 'px,' + dy + 'px,0) scale(' + k + ')', clipPath: 'inset(' + t + 'px ' + l + 'px)' };
    var cerca = { transform: 'none', clipPath: 'inset(0px 0px)' };
    return capas[frente].animate(vuelta ? [cerca, lejos] : [lejos, cerca],
                                 { duration: vuelta ? 380 : 540, easing: vuelta ? 'cubic-bezier(.4,0,.6,1)' : 'cubic-bezier(.2,.8,.2,1)', fill: vuelta ? 'forwards' : 'none' });
  }
  function fondo(de, a, ms) {
    var rgb = noche();
    return visor.animate([{ backgroundColor: 'rgba(' + rgb + ',' + de + ')' }, { backgroundColor: 'rgba(' + rgb + ',' + a + ')' }],
                         { duration: ms, easing: 'ease-out' });
  }
  function piezas(de, a, ms, retraso) {
    S.$$('.visor__cabeza, .visor__tira, .visor__paso', visor).forEach(function (el) {
      el.animate([{ opacity: de }, { opacity: a }], { duration: ms, delay: retraso || 0, easing: 'ease-out', fill: 'both' });
    });
  }

  function abrir(b) {
    var g = b.getAttribute('data-grupo');
    botones = S.$$('.ver[data-grupo="' + g + '"]');
    if (!botones.length) { botones = [b]; }
    fotos = botones.map(datos);
    origen = b;
    titulo.textContent = fotos[0].nombre;
    armarTira();
    raiz.classList.add('visor-abierto');
    visor.style.removeProperty('background-color');
    if (!visor.open) { visor.showModal(); }
    marco.focus({ preventScroll: true });
    var i = botones.indexOf(b);
    mostrar(i < 0 ? 0 : i, 0);
    if (!S.quieto && visor.animate) {
      fondo(0, .975, 320);
      piezas(0, 1, 320, 140);
      if (!viaje(b, fotos[pos], false)) {
        capas[frente].animate([{ opacity: 0, transform: 'scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'ease-out' });
      }
    }
  }
  var cerrando = false;
  function cerrar() {
    if (!visor.open || cerrando) { return; }
    raiz.classList.remove('visor-abierto');
    if (S.quieto || !visor.animate) { visor.close(); return; }
    cerrando = true;
    var b = botones[pos];
    if (!b || b.classList.contains('ver--oculta')) { b = origen; }
    var fin = function () { cerrando = false; visor.close(); };
    var ida = b === origen || !b.classList.contains('ver--oculta') ? viaje(b, fotos[pos], true) : null;
    fondo(.975, 0, ida ? 380 : 240);
    piezas(1, 0, 200, 0);
    if (ida) {
      ida.onfinish = fin;
    } else {
      capas[frente].animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, fill: 'forwards' }).onfinish = fin;
    }
  }
  visor.addEventListener('close', function () {
    raiz.classList.remove('visor-abierto');
    cerrando = false;
    capas.forEach(function (c) { c.getAnimations().forEach(function (a) { a.cancel(); }); c.style.transform = ''; });
    visor.getAnimations().forEach(function (a) { a.cancel(); });
    S.$$('.visor__cabeza, .visor__tira, .visor__paso', visor).forEach(function (el) { el.getAnimations().forEach(function (a) { a.cancel(); }); });
    if (origen && origen.focus) { origen.focus({ preventScroll: true }); }
  });
  visor.addEventListener('cancel', function (ev) { ev.preventDefault(); cerrar(); });
  visor.addEventListener('click', function (ev) {
    var b = ev.target.closest ? ev.target.closest('button') : null;
    if (!b) { return; }
    var que = b.getAttribute('data-visor');
    if (que === 'cerrar') { cerrar(); } else if (que === 'antes') { pasar(-1); } else if (que === 'despues') { pasar(1); }
    else if (b.hasAttribute('data-ir')) {
      var k = +b.getAttribute('data-ir');
      if (k !== pos) { mostrar(k, k > pos ? 1 : -1); }
    }
  });
  visor.addEventListener('keydown', function (ev) {
    if (ev.altKey || ev.ctrlKey || ev.metaKey) { return; }
    var k = ev.key;
    if (k === 'ArrowRight' || k === 'PageDown') { ev.preventDefault(); pasar(1); }
    else if (k === 'ArrowLeft' || k === 'PageUp') { ev.preventDefault(); pasar(-1); }
    else if (k === 'Home' && fotos.length > 1) { ev.preventDefault(); if (pos) { mostrar(0, -1); } }
    else if (k === 'End' && fotos.length > 1) { ev.preventDefault(); if (pos !== fotos.length - 1) { mostrar(fotos.length - 1, 1); } }
  });

  // gestos: deslizar a los lados cambia de foto; hacia abajo, cierra; un toque fuera de la foto, cierra
  function fuera(x, y) {
    var c = cajaFoto(fotos[pos] || {});
    return x < c.x || x > c.x + c.w || y < c.y || y > c.y + c.h;
  }
  escena.addEventListener('pointerdown', function (ev) {
    if (ev.button || (ev.target.closest && ev.target.closest('button')) || !fotos.length) { return; }
    toque = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, t: Date.now(), dx: 0, dy: 0, eje: '' };
    try { escena.setPointerCapture(ev.pointerId); } catch (error) { /* sin captura */ }
  });
  escena.addEventListener('pointermove', function (ev) {
    if (!toque || ev.pointerId !== toque.id) { return; }
    toque.dx = ev.clientX - toque.x;
    toque.dy = ev.clientY - toque.y;
    if (!toque.eje && Math.abs(toque.dx) + Math.abs(toque.dy) > 9) {
      toque.eje = Math.abs(toque.dx) > Math.abs(toque.dy) ? 'x' : 'y';
      visor.classList.add('visor--arrastre');
      capas[frente].getAnimations().forEach(function (a) { a.finish(); });
    }
    var capa = capas[frente];
    if (toque.eje === 'x') {
      var tope = fotos.length > 1 ? toque.dx : toque.dx * .25;
      capa.style.transform = 'translate3d(' + tope + 'px,0,0)';
    } else if (toque.eje === 'y') {
      var dy = Math.max(0, toque.dy), k = 1 - Math.min(dy, 500) / 2400;
      capa.style.transform = 'translate3d(0,' + dy + 'px,0) scale(' + k.toFixed(3) + ')';
      visor.style.backgroundColor = 'rgba(' + noche() + ',' + (0.975 * (1 - Math.min(dy / 520, .7))).toFixed(3) + ')';
    }
  });
  function soltar(ev) {
    if (!toque || ev.pointerId !== toque.id) { return; }
    var t = toque, capa = capas[frente];
    toque = null;
    visor.classList.remove('visor--arrastre');
    var lapso = Math.max(1, Date.now() - t.t), rapido = Math.abs(t.dx) / lapso > .55;
    if (t.eje === 'x' && fotos.length > 1 && (Math.abs(t.dx) > 70 || rapido)) {
      var dir = t.dx < 0 ? 1 : -1;
      mostrar(pos + dir, dir, t.dx);
    } else if (t.eje === 'y' && (t.dy > 110 || (t.dy > 40 && t.dy / lapso > .6))) {
      cerrar();
    } else if (t.eje) {
      var desde = capa.style.transform;
      capa.style.transform = '';
      visor.style.removeProperty('background-color');
      if (!S.quieto && capa.animate) { capa.animate([{ transform: desde }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
    } else if (ev.type === 'pointerup' && fuera(ev.clientX, ev.clientY)) {
      cerrar();
    }
  }
  escena.addEventListener('pointerup', soltar);
  escena.addEventListener('pointercancel', soltar);

  S.visor = { abrir: abrir, cerrar: cerrar };
  P.visor = S.visor;
})();
} catch (error) { console.error('Falló la parte «proyectos» del sitio:', error); }

if (window.SITIO && window.SITIO.arrancar) { window.SITIO.arrancar(); }
