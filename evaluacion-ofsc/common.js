/* Constantes y utilidades compartidas — Evaluación del simulador OFSC */
window.OFSC = window.OFSC || {};
(function (O) {
  'use strict';

  O.TITULO = 'EVALUACIÓN TÉCNICA Y PEDAGÓGICA DEL SIMULADOR OFSC';
  O.SUBTITULO = 'Validación por especialistas técnicos para determinar su calidad, funcionalidad y utilidad como herramienta de aprendizaje.';
  O.UMBRAL_FAVORABLE = 4.0;

  O.CRITERIOS = [
    { key: 'c1',  codigo: 'C1',  corto: 'Facilidad de uso',            texto: 'El simulador es fácil de utilizar y navegar.' },
    { key: 'c2',  codigo: 'C2',  corto: 'Claridad de instrucciones',   texto: 'Las instrucciones son claras y comprensibles.' },
    { key: 'c3',  codigo: 'C3',  corto: 'Escenarios reales',           texto: 'Los escenarios representan situaciones reales del trabajo técnico.' },
    { key: 'c4',  codigo: 'C4',  corto: 'Práctica de procedimientos',  texto: 'Las actividades permiten practicar procedimientos técnicos.' },
    { key: 'c5',  codigo: 'C5',  corto: 'Información correcta',        texto: 'La información y los resultados proporcionados son correctos.' },
    { key: 'c6',  codigo: 'C6',  corto: 'Aprendizaje de errores',      texto: 'El simulador permite identificar errores y aprender de ellos.' },
    { key: 'c7',  codigo: 'C7',  corto: 'Nivel de dificultad',         texto: 'El nivel de dificultad es adecuado para el aprendizaje.' },
    { key: 'c8',  codigo: 'C8',  corto: 'Desarrollo de habilidades',   texto: 'El simulador contribuye a desarrollar habilidades técnicas.' },
    { key: 'c9',  codigo: 'C9',  corto: 'Utilidad para capacitar',     texto: 'El simulador es una herramienta útil para capacitar al personal.' },
    { key: 'c10', codigo: 'C10', corto: 'Listo para formación',        texto: 'El simulador está listo para utilizarse como herramienta de formación.' }
  ];

  O.ESCALA = { 1: 'Muy malo', 2: 'Malo', 3: 'Regular', 4: 'Bueno', 5: 'Excelente' };

  O.GENERAL = {
    1: 'No cumple las expectativas',
    2: 'Requiere muchas mejoras',
    3: 'Cumple parcialmente',
    4: 'Cumple satisfactoriamente',
    5: 'Excelente herramienta de aprendizaje'
  };

  O.PREGUNTAS = [
    { key: 'aspectos_logrados',            texto: '¿Qué aspectos considera que están bien logrados en el simulador?' },
    { key: 'errores_corregir',             texto: '¿Qué errores, fallas o aspectos considera que deben corregirse?' },
    { key: 'funcionalidades_recomendadas', texto: '¿Qué funcionalidades, escenarios o actividades adicionales recomendaría incorporar?' },
    { key: 'prepara_situaciones_reales',   texto: '¿Considera que el simulador prepara adecuadamente al personal para situaciones reales de trabajo? ¿Por qué?' },
    { key: 'recomendaciones_experiencia',  texto: '¿Qué recomendaciones daría para mejorar la experiencia de aprendizaje?' }
  ];

  // status: color de estado reservado (siempre acompañado de etiqueta)
  O.DICTAMENES = [
    { key: 'aprobado',            texto: 'Aprobado para utilizarse como herramienta de aprendizaje.', corto: 'Aprobado',                  status: 'good',     aprueba: true,  mejoras: false },
    { key: 'aprobado_ajustes',    texto: 'Aprobado, pero requiere algunos ajustes.',                  corto: 'Aprobado con ajustes',      status: 'warning',  aprueba: true,  mejoras: true },
    { key: 'mejoras_importantes', texto: 'Requiere mejoras importantes antes de su implementación.',  corto: 'Requiere mejoras importantes', status: 'serious', aprueba: false, mejoras: true },
    { key: 'no_recomendado',      texto: 'No recomendado en su estado actual.',                       corto: 'No recomendado',            status: 'critical', aprueba: false, mejoras: true }
  ];
  O.dictamen = function (key) { return O.DICTAMENES.find(function (d) { return d.key === key; }) || { corto: key, texto: key, status: 'neutral' }; };

  // Paleta de gráficos (validada para daltonismo; ver README)
  O.SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
  O.STATUS = { good: '#0aac23', warning: '#fbb315', serious: '#f18a59', critical: '#dc3c3d', neutral: '#8a94a6' };

  // ---- Sistema de calificación ------------------------------------------------
  O.redondear = function (n) { return Math.round((n + Number.EPSILON) * 100) / 100; };

  O.interpretar = function (p) {
    if (p === null || p === undefined || isNaN(p)) return { nivel: '—', clase: 'neutral' };
    p = O.redondear(Number(p));
    if (p >= 4.5) return { nivel: 'Excelente', clase: 'good' };
    if (p >= 4.0) return { nivel: 'Bueno', clase: 'good' };
    if (p >= 3.0) return { nivel: 'Aceptable, requiere mejoras', clase: 'warning' };
    if (p >= 2.0) return { nivel: 'Deficiente', clase: 'serious' };
    return { nivel: 'No cumple', clase: 'critical' };
  };

  O.promedioCriterios = function (ev) {
    var vals = O.CRITERIOS.map(function (c) { return Number(ev[c.key]); }).filter(function (v) { return v >= 1 && v <= 5; });
    if (!vals.length) return null;
    return O.redondear(vals.reduce(function (a, b) { return a + b; }, 0) / vals.length);
  };

  /** Estadísticas consolidadas — basadas exclusivamente en las evaluaciones almacenadas. */
  O.calcularEstadisticas = function (evals, esperados) {
    var n = evals.length;
    var porCriterio = O.CRITERIOS.map(function (c) {
      var vals = evals.map(function (e) { return Number(e[c.key]); });
      var prom = n ? O.redondear(vals.reduce(function (a, b) { return a + b; }, 0) / n) : null;
      return {
        key: c.key, codigo: c.codigo, corto: c.corto, texto: c.texto, valores: vals,
        promedio: prom,
        min: n ? Math.min.apply(null, vals) : null,
        max: n ? Math.max.apply(null, vals) : null,
        cumple: prom !== null && prom >= O.UMBRAL_FAVORABLE
      };
    });
    var promedios = evals.map(function (e) { return Number(e.promedio != null ? e.promedio : O.promedioCriterios(e)); });
    var promedioGeneral = n ? O.redondear(promedios.reduce(function (a, b) { return a + b; }, 0) / n) : null;
    var criteriosCumplen = porCriterio.filter(function (c) { return c.cumple; }).length;
    var dictamenes = O.DICTAMENES.map(function (d) {
      return { key: d.key, corto: d.corto, texto: d.texto, status: d.status, cantidad: evals.filter(function (e) { return e.dictamen === d.key; }).length };
    });
    var generalProm = n ? O.redondear(evals.reduce(function (a, e) { return a + Number(e.calificacion_general); }, 0) / n) : null;
    var esp = Math.max(Number(esperados) || 0, n);
    return {
      total: n,
      esperados: esp,
      pendientes: Math.max(esp - n, 0),
      promedioGeneral: promedioGeneral,
      interpretacion: O.interpretar(promedioGeneral),
      favorable: promedioGeneral !== null && promedioGeneral >= O.UMBRAL_FAVORABLE,
      porCriterio: porCriterio,
      criteriosCumplen: criteriosCumplen,
      cumplimientoPct: n ? Math.round(criteriosCumplen / O.CRITERIOS.length * 100) : null,
      aprobaron: evals.filter(function (e) { return O.dictamen(e.dictamen).aprueba; }).length,
      recomendaronMejoras: evals.filter(function (e) { return O.dictamen(e.dictamen).mejoras; }).length,
      dictamenes: dictamenes,
      calificacionGeneralPromedio: generalProm,
      criticos: evals.filter(function (e) { return e.error_critico; })
    };
  };

  // ---- Supabase ---------------------------------------------------------------
  O.configurado = function () {
    var c = window.OFSC_CONFIG || {};
    return !!(c.SUPABASE_URL && c.SUPABASE_ANON_KEY &&
      c.SUPABASE_URL.indexOf('TU-PROYECTO') === -1 && c.SUPABASE_ANON_KEY.indexOf('TU-CLAVE') === -1);
  };
  var _client = null;
  O.cliente = function () {
    if (_client) return _client;
    if (!O.configurado() || !window.supabase) return null;
    var c = window.OFSC_CONFIG;
    _client = window.supabase.createClient(c.SUPABASE_URL, c.SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true }
    });
    return _client;
  };

  O.uuid = function () {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = new Uint8Array(16); crypto.getRandomValues(b);
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    var h = Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  };

  // ---- Formato ----------------------------------------------------------------
  O.fecha = function (d, conHora) {
    if (!d) return '—';
    var f = new Date(d);
    var opts = { day: '2-digit', month: 'long', year: 'numeric' };
    if (conHora) { opts.hour = '2-digit'; opts.minute = '2-digit'; }
    return f.toLocaleString('es-PE', opts);
  };
  O.fechaCorta = function (d) {
    if (!d) return '—';
    return new Date(d).toLocaleString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  };
  O.num = function (n, dec) {
    if (n === null || n === undefined || isNaN(n)) return '—';
    return Number(n).toFixed(dec === undefined ? 2 : dec);
  };
  O.esc = function (s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };

  // ---- UI: avisos y diálogos ---------------------------------------------------
  O.toast = function (msg, tipo) {
    var cont = document.getElementById('toasts');
    if (!cont) { cont = document.createElement('div'); cont.id = 'toasts'; cont.setAttribute('aria-live', 'polite'); document.body.appendChild(cont); }
    var t = document.createElement('div');
    t.className = 'toast toast-' + (tipo || 'info');
    t.setAttribute('role', tipo === 'error' ? 'alert' : 'status');
    t.textContent = msg;
    cont.appendChild(t);
    setTimeout(function () { t.classList.add('out'); setTimeout(function () { t.remove(); }, 300); }, tipo === 'error' ? 6500 : 3800);
  };

  /** Diálogo modal. opts: {titulo, html, aceptar, cancelar, peligro, ancho} → Promise<boolean> */
  O.modal = function (opts) {
    return new Promise(function (resolve) {
      var prevFocus = document.activeElement;
      var back = document.createElement('div');
      back.className = 'modal-back';
      back.innerHTML =
        '<div class="modal' + (opts.ancho ? ' modal-ancho' : '') + '" role="dialog" aria-modal="true" aria-labelledby="modal-t">' +
          '<div class="modal-head"><h3 id="modal-t">' + O.esc(opts.titulo || '') + '</h3>' +
          '<button type="button" class="icon-btn" data-r="0" aria-label="Cerrar">&times;</button></div>' +
          '<div class="modal-body">' + (opts.html || '') + '</div>' +
          '<div class="modal-foot">' +
            (opts.cancelar === false ? '' : '<button type="button" class="btn btn-ghost" data-r="0">' + O.esc(opts.cancelar || 'Cancelar') + '</button>') +
            (opts.aceptar === false ? '' : '<button type="button" class="btn ' + (opts.peligro ? 'btn-danger' : 'btn-primary') + '" data-r="1">' + O.esc(opts.aceptar || 'Aceptar') + '</button>') +
          '</div></div>';
      function cerrar(v) {
        document.removeEventListener('keydown', onKey);
        back.remove(); document.body.classList.remove('no-scroll');
        if (prevFocus && prevFocus.focus) prevFocus.focus();
        resolve(v);
      }
      function onKey(e) { if (e.key === 'Escape') cerrar(false); }
      back.addEventListener('click', function (e) {
        if (e.target === back) return cerrar(false);
        var b = e.target.closest('[data-r]');
        if (b) cerrar(b.getAttribute('data-r') === '1');
      });
      document.addEventListener('keydown', onKey);
      document.body.appendChild(back); document.body.classList.add('no-scroll');
      var f = back.querySelector('.modal-foot [data-r="1"]') || back.querySelector('[data-r]');
      if (f) f.focus();
      if (opts.onOpen) opts.onOpen(back);
    });
  };

  O.descargarBlob = function (blob, nombre) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = nombre;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  };

  O.slug = function (s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'especialista';
  };
})(window.OFSC);
