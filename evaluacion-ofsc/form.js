/* Módulo 1 — Formulario de evaluación para especialistas */
(function (O) {
  'use strict';

  var params = new URLSearchParams(location.search);
  var CODIGO = (params.get('e') || params.get('codigo') || '').trim();
  var CLAVE = CODIGO || 'general';
  var KEY_BORRADOR = 'ofsc_borrador_' + CLAVE;
  var KEY_ENVIADA = 'ofsc_enviada_' + CLAVE;

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var form = $('#form');
  var enviando = false;
  var evaluacionId = null;

  // Almacenamiento local SOLO como borrador de respaldo (el registro oficial va a la base de datos)
  var store = {
    get: function (k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { /* noop */ } }
  };

  // ---------------------------------------------------------------- Construcción
  function construir() {
    $('#fecha').value = O.fecha(new Date());

    $('#scale-legend').innerHTML = Object.keys(O.ESCALA).map(function (k) {
      return '<span><b>' + k + '</b> = ' + O.ESCALA[k] + '</span>';
    }).join('');

    $('#criterios').innerHTML = O.CRITERIOS.map(function (c, i) {
      var radios = [1, 2, 3, 4, 5].map(function (v) {
        return '<label title="' + v + ' = ' + O.ESCALA[v] + '"><input type="radio" name="' + c.key + '" value="' + v + '">' +
               '<span aria-hidden="true">' + v + '</span><b class="sr-only">' + v + ' – ' + O.ESCALA[v] + '</b></label>';
      }).join('');
      return '<fieldset class="criterio" data-field="' + c.key + '">' +
               '<legend><span class="num">' + String(i + 1).padStart(2, '0') + '</span>' + O.esc(c.texto) + ' <span class="req">*</span></legend>' +
               '<div class="rating">' + radios + '</div>' +
               '<div class="rating-caption" data-caption="' + c.key + '"></div>' +
             '</fieldset>';
    }).join('');

    $('#general').insertAdjacentHTML('beforeend', [1, 2, 3, 4, 5].map(function (v) {
      return '<label class="opcion"><input type="radio" name="calificacion_general" value="' + v + '">' +
             '<span class="box"><span class="dot"></span><span class="val">' + v + '</span>' + O.esc(O.GENERAL[v]) + '</span></label>';
    }).join(''));

    $('#preguntas').innerHTML = O.PREGUNTAS.map(function (p, i) {
      return '<div class="question field" data-field="' + p.key + '">' +
               '<label class="label" for="' + p.key + '"><span class="qn">' + (i + 1) + '.</span>' + O.esc(p.texto) + ' <span class="req">*</span></label>' +
               '<textarea id="' + p.key + '" name="' + p.key + '" maxlength="5000"></textarea>' +
               '<span class="counter" data-counter="' + p.key + '">0 / 5000</span>' +
               '<span class="field-error">Esta respuesta es obligatoria.</span>' +
             '</div>';
    }).join('');

    $('#dictamen').insertAdjacentHTML('beforeend', O.DICTAMENES.map(function (d) {
      return '<label class="opcion"><input type="radio" name="dictamen" value="' + d.key + '">' +
             '<span class="box"><span class="dot"></span>' + O.esc(d.texto) + '</span></label>';
    }).join(''));
  }

  // ---------------------------------------------------------------- Lectura de datos
  function radio(name) { var r = form.querySelector('input[name="' + name + '"]:checked'); return r ? r.value : null; }
  function texto(id) { var el = document.getElementById(id); return el ? el.value : ''; }

  function leer() {
    var d = { nombre: texto('nombre'), cargo: texto('cargo') };
    O.CRITERIOS.forEach(function (c) { var v = radio(c.key); d[c.key] = v ? Number(v) : null; });
    var g = radio('calificacion_general'); d.calificacion_general = g ? Number(g) : null;
    O.PREGUNTAS.forEach(function (p) { d[p.key] = texto(p.key); });
    var ec = radio('error_critico');
    d.error_critico = ec === null ? null : ec === 'si';
    d.error_critico_descripcion = texto('error_critico_descripcion');
    d.dictamen = radio('dictamen');
    d.observaciones_finales = texto('observaciones_finales');
    return d;
  }

  function escribir(d) {
    ['nombre', 'cargo', 'error_critico_descripcion', 'observaciones_finales'].concat(O.PREGUNTAS.map(function (p) { return p.key; }))
      .forEach(function (k) { if (d[k] != null && document.getElementById(k)) document.getElementById(k).value = d[k]; });
    O.CRITERIOS.map(function (c) { return c.key; }).concat(['calificacion_general', 'dictamen']).forEach(function (k) {
      if (d[k] == null) return;
      var r = form.querySelector('input[name="' + k + '"][value="' + d[k] + '"]'); if (r) r.checked = true;
    });
    if (d.error_critico !== null && d.error_critico !== undefined) {
      var r = form.querySelector('input[name="error_critico"][value="' + (d.error_critico ? 'si' : 'no') + '"]'); if (r) r.checked = true;
    }
  }

  // ---------------------------------------------------------------- Validación
  function validar(d) {
    var errores = [];
    function err(campo, msg, seccion) { errores.push({ campo: campo, msg: msg, seccion: seccion }); }
    if (d.nombre.trim().length < 3) err('nombre', 'Nombre del especialista', 'a');
    if (d.cargo.trim().length < 2) err('cargo', 'Cargo o especialidad', 'a');
    O.CRITERIOS.forEach(function (c, i) { if (!d[c.key]) err(c.key, 'Criterio ' + (i + 1) + ': ' + c.corto, 'b'); });
    if (!d.calificacion_general) err('calificacion_general', 'Calificación general', 'c');
    O.PREGUNTAS.forEach(function (p, i) { if (d[p.key].trim().length < 2) err(p.key, 'Pregunta abierta ' + (i + 1), 'd'); });
    if (d.error_critico === null) err('error_critico', 'Indicar si identificó un error crítico', 'e');
    if (d.error_critico === true && d.error_critico_descripcion.trim().length < 5) err('error_critico_descripcion', 'Descripción del error crítico', 'e');
    if (!d.dictamen) err('dictamen', 'Dictamen final', 'e');
    return errores;
  }

  function totalRequeridos(d) { return 2 + O.CRITERIOS.length + 1 + O.PREGUNTAS.length + 1 + 1 + (d.error_critico === true ? 1 : 0); }

  function marcarErrores(errores) {
    $$('.invalid').forEach(function (el) { el.classList.remove('invalid'); });
    errores.forEach(function (e) {
      var el = form.querySelector('[data-field="' + e.campo + '"]');
      if (el) el.classList.add('invalid');
    });
    $('#err-general').style.display = errores.some(function (e) { return e.campo === 'calificacion_general'; }) ? 'block' : 'none';
    $('#err-critico').style.display = errores.some(function (e) { return e.campo === 'error_critico'; }) ? 'block' : 'none';
    $('#err-dictamen').style.display = errores.some(function (e) { return e.campo === 'dictamen'; }) ? 'block' : 'none';
  }

  // ---------------------------------------------------------------- Progreso y estado visual
  var mostrarErrores = false;
  function actualizar() {
    var d = leer();
    var errores = validar(d);
    var total = totalRequeridos(d);
    var pct = Math.round((total - errores.length) / total * 100);
    $('#prog-pct').textContent = pct + '%';
    $('#prog-fill').style.width = pct + '%';
    $('#prog-track').setAttribute('aria-valuenow', pct);

    ['a', 'b', 'c', 'd', 'e'].forEach(function (s) {
      var chip = $('.step-chip[data-step="' + s + '"]');
      var pend = errores.some(function (e) { return e.seccion === s; });
      chip.classList.toggle('done', !pend);
      chip.classList.toggle('error', pend && mostrarErrores);
    });

    O.CRITERIOS.forEach(function (c) {
      var fs = form.querySelector('[data-field="' + c.key + '"]');
      fs.classList.toggle('answered', !!d[c.key]);
      $('[data-caption="' + c.key + '"]').textContent = d[c.key] ? O.ESCALA[d[c.key]] : '';
    });

    var respondidos = O.CRITERIOS.filter(function (c) { return d[c.key]; });
    if (respondidos.length) {
      var p = O.promedioCriterios(d);
      $('#parcial-num').textContent = O.num(p) + (respondidos.length < 10 ? '' : '');
      $('#parcial-txt').textContent = respondidos.length < 10
        ? respondidos.length + ' de 10 criterios calificados'
        : O.interpretar(p).nivel;
    } else {
      $('#parcial-num').textContent = '—';
      $('#parcial-txt').textContent = 'Complete los criterios';
    }

    $('#critico-desc-wrap').classList.toggle('hidden', d.error_critico !== true);

    $$('[data-counter]').forEach(function (c) {
      var k = c.getAttribute('data-counter');
      c.textContent = texto(k).length + ' / 5000';
    });

    if (mostrarErrores) marcarErrores(errores);
    return { datos: d, errores: errores };
  }

  var tGuardar = null;
  function guardarBorrador() {
    clearTimeout(tGuardar);
    tGuardar = setTimeout(function () {
      store.set(KEY_BORRADOR, { id: evaluacionId, datos: leer(), guardado: new Date().toISOString() });
    }, 350);
  }

  // ---------------------------------------------------------------- Banners
  function banner(tipo, titulo, html) {
    $('#banner').innerHTML = '<div class="alert alert-' + tipo + '" role="' + (tipo === 'error' ? 'alert' : 'status') + '"><div><b>' +
      O.esc(titulo) + '</b>' + (html || '') + '</div></div>';
  }

  function pantallaFinal(html) {
    form.classList.add('hidden');
    $('#progress').classList.add('hidden');
    $('#banner').innerHTML = '';
    var ex = $('#exito');
    ex.innerHTML = html;
    ex.classList.remove('hidden');
    window.scrollTo({ top: 0 });
  }

  function mostrarExito(r, nombre) {
    var otro = CODIGO ? '' :
      '<p style="margin-top:26px;font-size:13.5px">¿Otro especialista usará este mismo equipo? <a href="#" id="nueva">Iniciar una nueva evaluación</a></p>';
    pantallaFinal(
      '<div class="success-icon" aria-hidden="true">&#10003;</div>' +
      '<h2>Evaluación enviada correctamente</h2>' +
      '<p>Gracias' + (nombre ? ', ' + O.esc(nombre) : '') + '. Su evaluación quedó registrada de forma segura en la base de datos. Ya puede cerrar esta ventana.</p>' +
      '<dl class="receipt">' +
        '<dt>Folio</dt><dd>' + O.esc(r.folio) + '</dd>' +
        '<dt>Fecha de registro</dt><dd>' + O.esc(O.fecha(r.fecha, true)) + '</dd>' +
        '<dt>Identificador</dt><dd>' + O.esc(r.id) + '</dd>' +
      '</dl>' + otro
    );
    var n = $('#nueva');
    if (n) n.addEventListener('click', function (e) {
      e.preventDefault();
      store.del(KEY_ENVIADA); store.del(KEY_BORRADOR);
      location.reload();
    });
  }

  // ---------------------------------------------------------------- Envío
  function mensajeError(error) {
    var m = (error && (error.message || error.details || '')) + '';
    if (m.indexOf('YA_ENVIADA') !== -1) return { tipo: 'ya', msg: 'Este enlace ya tiene una evaluación registrada. Solo se permite un envío por especialista.' };
    if (m.indexOf('CODIGO_INVALIDO') !== -1) return { tipo: 'codigo', msg: 'El enlace personal no es válido o fue desactivado. Comuníquese con el administrador.' };
    if (/fetch|network|Failed|timeout|NetworkError|Load failed/i.test(m)) return { tipo: 'red', msg: 'No se pudo conectar con el servidor. Verifique su conexión e intente de nuevo: sus respuestas siguen guardadas en este equipo.' };
    if (/check constraint|not-null|violates/i.test(m)) return { tipo: 'datos', msg: 'El servidor rechazó algunos datos. Revise que todos los campos obligatorios estén completos.' };
    return { tipo: 'otro', msg: 'No se pudo registrar la evaluación (' + m.slice(0, 140) + '). Intente nuevamente.' };
  }

  function payload(d) {
    var p = { id: evaluacionId };
    Object.keys(d).forEach(function (k) { p[k] = typeof d[k] === 'string' ? d[k].trim() : d[k]; });
    if (!p.error_critico) p.error_critico_descripcion = '';
    return p;
  }

  async function enviar(d) {
    var cli = O.cliente();
    if (!cli) { O.toast('La plataforma aún no está conectada a la base de datos.', 'error'); return; }
    if (enviando) return;
    enviando = true;
    var btn = $('#btn-enviar');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> ENVIANDO…';
    try {
      var res = await cli.rpc('enviar_evaluacion', { p_datos: payload(d), p_codigo: CODIGO || null });
      if (res.error) throw res.error;
      var r = res.data;
      store.del(KEY_BORRADOR);
      store.set(KEY_ENVIADA, { folio: r.folio, id: r.id, fecha: r.fecha, nombre: d.nombre.trim() });
      mostrarExito(r, d.nombre.trim());
    } catch (error) {
      var e = mensajeError(error);
      if (e.tipo === 'ya') {
        store.del(KEY_BORRADOR);
        pantallaFinal('<div class="success-icon" aria-hidden="true">&#10003;</div><h2>Evaluación ya registrada</h2><p>' + O.esc(e.msg) + '</p>');
      } else {
        $('#submit-errors').innerHTML = '<div class="alert alert-error" role="alert"><div><b>No se pudo enviar</b>' + O.esc(e.msg) + '</div></div>';
        O.toast(e.msg, 'error');
      }
    } finally {
      enviando = false;
      btn.disabled = false;
      btn.textContent = 'ENVIAR EVALUACIÓN';
    }
  }

  form.addEventListener('submit', async function (ev) {
    ev.preventDefault();
    if (enviando) return;
    mostrarErrores = true;
    var st = actualizar();
    var cont = $('#submit-errors');
    if (st.errores.length) {
      marcarErrores(st.errores);
      cont.innerHTML = '<div class="alert alert-error" role="alert" style="text-align:left"><div><b>Faltan ' + st.errores.length +
        ' campo(s) obligatorio(s)</b><ul>' + st.errores.slice(0, 8).map(function (e) { return '<li>' + O.esc(e.msg) + '</li>'; }).join('') +
        (st.errores.length > 8 ? '<li>… y ' + (st.errores.length - 8) + ' más</li>' : '') + '</ul></div></div>';
      var primero = form.querySelector('[data-field="' + st.errores[0].campo + '"]');
      if (primero) {
        primero.scrollIntoView({ behavior: 'smooth', block: 'center' });
        var foco = primero.querySelector('input, textarea'); if (foco) setTimeout(function () { foco.focus({ preventScroll: true }); }, 400);
      }
      return;
    }
    cont.innerHTML = '';
    var d = st.datos;
    var p = O.promedioCriterios(d);
    var dic = O.dictamen(d.dictamen);
    var ok = await O.modal({
      titulo: 'Confirmar envío de la evaluación',
      aceptar: 'Sí, enviar evaluación',
      cancelar: 'Revisar respuestas',
      html:
        '<p style="margin-top:0">Una vez enviada, la evaluación no podrá modificarse. Verifique el resumen:</p>' +
        '<dl class="detail-grid">' +
          '<div><dt>Especialista</dt><dd>' + O.esc(d.nombre) + '</dd></div>' +
          '<div><dt>Cargo</dt><dd>' + O.esc(d.cargo) + '</dd></div>' +
          '<div><dt>Promedio de criterios</dt><dd class="mono">' + O.num(p) + ' — ' + O.esc(O.interpretar(p).nivel) + '</dd></div>' +
          '<div><dt>Calificación general</dt><dd>' + d.calificacion_general + ' — ' + O.esc(O.GENERAL[d.calificacion_general]) + '</dd></div>' +
          '<div><dt>Dictamen</dt><dd>' + O.esc(dic.corto) + '</dd></div>' +
          '<div><dt>Error crítico</dt><dd>' + (d.error_critico ? '<span class="pill pill-critical">Sí — observación prioritaria</span>' : 'No') + '</dd></div>' +
        '</dl>'
    });
    if (ok) enviar(d);
  });

  form.addEventListener('input', function (e) {
    var f = e.target.closest('[data-field]');
    if (f) f.classList.remove('invalid');
    actualizar(); guardarBorrador();
  });
  form.addEventListener('change', function () { actualizar(); guardarBorrador(); });

  // ---------------------------------------------------------------- Inicio
  async function iniciar() {
    construir();

    var enviada = store.get(KEY_ENVIADA);
    // Con enlace personal, el estado lo decide el servidor (permite reenviar si el administrador eliminó la evaluación)
    if (enviada && enviada.folio && !CODIGO) { mostrarExito(enviada, enviada.nombre); return; }

    var b = store.get(KEY_BORRADOR);
    evaluacionId = (b && b.id) || O.uuid();
    var conContenido = b && b.datos && Object.keys(b.datos).some(function (k) {
      var v = b.datos[k]; return k !== 'nombre' && k !== 'cargo' ? (v !== null && v !== '' && v !== undefined) : false;
    }) || (b && b.datos && !CODIGO && (b.datos.nombre || b.datos.cargo));
    if (b && b.datos) escribir(b.datos);
    if (conContenido) {
      O.toast('Se recuperó el borrador guardado en este equipo.', 'info');
    }
    actualizar();
    store.set(KEY_BORRADOR, { id: evaluacionId, datos: leer(), guardado: new Date().toISOString() });

    if (!O.configurado()) {
      banner('warn', 'Plataforma pendiente de configuración',
        'El administrador debe completar la conexión a la base de datos en <code>js/config.js</code>. Puede revisar el formulario, pero aún no es posible enviarlo.');
      return;
    }
    var cli = O.cliente();
    if (CODIGO) {
      try {
        var res = await cli.rpc('obtener_evaluador', { p_codigo: CODIGO });
        if (res.error) throw res.error;
        var info = res.data && res.data[0];
        if (!info) {
          banner('error', 'Enlace no válido', 'Este enlace personal no existe o fue desactivado. Comuníquese con el administrador de la evaluación.');
          form.classList.add('hidden'); $('#progress').classList.add('hidden');
          return;
        }
        if (info.ya_enviada) {
          store.del(KEY_BORRADOR);
          pantallaFinal('<div class="success-icon" aria-hidden="true">&#10003;</div><h2>Evaluación ya registrada</h2><p>' +
            O.esc(info.nombre) + ', su evaluación ya fue recibida. Solo se permite un envío por especialista; si necesita corregir algo, comuníquese con el administrador.</p>');
          return;
        }
        store.del(KEY_ENVIADA);
        if (!texto('nombre')) $('#nombre').value = info.nombre || '';
        if (!texto('cargo') && info.cargo) $('#cargo').value = info.cargo;
        banner('info', 'Bienvenido(a), ' + info.nombre, 'Este es su enlace personal de evaluación. Sus respuestas son confidenciales.');
        actualizar();
      } catch (e) {
        banner('warn', 'No se pudo verificar el enlace', '' + O.esc(mensajeError(e).msg));
      }
    }
  }

  iniciar();
})(window.OFSC);
