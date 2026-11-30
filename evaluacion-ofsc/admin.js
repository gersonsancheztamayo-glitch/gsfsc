/* Módulo 2 — Panel de administración */
(function (O) {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var cli = null;
  // Enlace secreto: admin.html#k=TOKEN abre el panel sin iniciar sesión
  var TOKEN = (function () { var m = /[#&]k=([A-Za-z0-9]{32,})/.exec(location.hash); return m ? m[1] : null; })();
  function T(accion, datos) { return cli.rpc('panel_admin', { p_token: TOKEN, p_accion: accion, p_datos: datos || {} }); }
  var S = { evals: [], evaluadores: [], config: { evaluadores_esperados: 3 }, stats: null, tab: 'resumen', charts: {}, canal: null };

  // ================================================================ Autenticación
  function mostrarLogin(msg, tipo) {
    entrando = false;
    $('#vista-login').classList.remove('hidden');
    $('#vista-panel').classList.add('hidden');
    $('#top-actions').classList.add('hidden');
    $('#login-msg').innerHTML = msg ? '<div class="alert alert-' + (tipo || 'error') + '"><div>' + msg + '</div></div>' : '';
  }

  async function verificarAdmin() {
    var r = await cli.rpc('es_admin');
    if (r.error) throw r.error;
    return r.data === true;
  }

  var entrando = false;
  async function entrar() {
    if (entrando) return; entrando = true;
    try {
      if (!(await verificarAdmin())) {
        await cli.auth.signOut();
        mostrarLogin('<b>Acceso denegado</b>Este correo no está autorizado como administrador.');
        return;
      }
    } catch (e) {
      mostrarLogin('<b>No se pudo verificar el acceso</b>' + O.esc(e.message || e) + '<br>Revise que el script <code>supabase/schema.sql</code> se haya ejecutado.');
      return;
    }
    $('#vista-login').classList.add('hidden');
    $('#vista-panel').classList.remove('hidden');
    $('#top-actions').classList.remove('hidden');
    await cargar();
    suscribir();
  }

  $('#form-login').addEventListener('submit', async function (e) {
    e.preventDefault();
    if (!cli) return;
    var btn = $('#btn-login');
    var email = $('#email').value.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { mostrarLogin('Ingrese un correo válido.'); return; }
    btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Enviando…';
    var r = await cli.auth.signInWithOtp({ email: email, options: { emailRedirectTo: location.href.split('#')[0].split('?')[0] } });
    btn.disabled = false; btn.textContent = 'Enviarme enlace de acceso';
    if (r.error) {
      var m = /rate limit|seconds/i.test(r.error.message) ? 'Se enviaron demasiados correos seguidos. Espere unos minutos y vuelva a intentarlo.' : O.esc(r.error.message);
      mostrarLogin(m);
      return;
    }
    mostrarLogin('<b>Revise su correo</b>Le enviamos un enlace de acceso a ' + O.esc(email) + '. Ábralo en este mismo navegador. Si no lo ve, revise la carpeta de spam.', 'ok');
  });

  $('#btn-salir').addEventListener('click', async function () {
    if (S.canal) { cli.removeChannel(S.canal); S.canal = null; }
    await cli.auth.signOut();
    S.evals = []; S.stats = null;
    mostrarLogin('Sesión cerrada correctamente.', 'ok');
  });
  $('#btn-refrescar').addEventListener('click', function () { cargar().then(function () { O.toast('Datos actualizados.', 'ok'); }); });

  // ================================================================ Datos
  async function cargar() {
    var res;
    if (TOKEN) {
      var rt = await T('cargar');
      if (rt.error) {
        O.toast(/TOKEN_INVALIDO/.test(rt.error.message) ? 'El enlace de acceso no es válido o fue cambiado.' : 'Error al cargar datos: ' + rt.error.message, 'error');
        return;
      }
      res = [{ data: rt.data.evaluaciones }, { data: rt.data.evaluadores }, { data: rt.data.config }];
    } else res = await Promise.all([
      cli.from('evaluaciones').select('*').order('fecha_evaluacion', { ascending: true }),
      cli.from('evaluadores').select('*').order('created_at', { ascending: true }),
      cli.from('configuracion').select('*').eq('id', 1).maybeSingle()
    ]);
    var err = res.find(function (r) { return r.error; });
    if (err) { O.toast('Error al cargar datos: ' + err.error.message, 'error'); return; }
    S.evals = res[0].data || [];
    S.evaluadores = res[1].data || [];
    if (res[2].data) S.config = res[2].data;
    var activos = S.evaluadores.filter(function (e) { return e.activo; }).length;
    S.stats = O.calcularEstadisticas(S.evals, Math.max(S.config.evaluadores_esperados || 0, activos));
    renderTodo();
  }

  var tRecarga = null;
  function suscribir() {
    if (S.canal) return;
    var live = $('#live');
    if (TOKEN) {
      S.canal = setInterval(cargar, 30000);
      live.classList.add('on'); live.querySelector('span').textContent = 'se actualiza cada 30 s';
      return;
    }
    S.canal = cli.channel('evaluaciones-admin')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'evaluaciones' }, function (p) {
        clearTimeout(tRecarga);
        tRecarga = setTimeout(function () {
          cargar();
          if (p.eventType === 'INSERT') O.toast('Se recibió una nueva evaluación.', 'ok');
        }, 600);
      })
      .subscribe(function (st) {
        var on = st === 'SUBSCRIBED';
        live.classList.toggle('on', on);
        live.querySelector('span').textContent = on ? 'en vivo' : 'sin tiempo real';
      });
  }

  // ================================================================ Pestañas
  $$('.tab').forEach(function (t) {
    t.addEventListener('click', function () { cambiarTab(t.getAttribute('data-tab')); });
  });
  function cambiarTab(tab) {
    S.tab = tab;
    $$('.tab').forEach(function (t) { t.setAttribute('aria-selected', String(t.getAttribute('data-tab') === tab)); });
    $$('[data-panel]').forEach(function (p) { p.classList.toggle('hidden', p.getAttribute('data-panel') !== tab); });
    if (tab === 'graficos') renderGraficos();
  }

  // ================================================================ Render
  function pill(clase, txt) { return '<span class="pill pill-' + clase + '">' + O.esc(txt) + '</span>'; }
  function pillDictamen(key) { var d = O.dictamen(key); return pill(d.status, d.corto); }
  function pillProm(p) { var i = O.interpretar(p); return '<span class="mono" style="font-weight:600">' + O.num(p) + '</span> ' + pill(i.clase, i.nivel); }
  function vacio(msg) { return '<div class="card panel"><div class="empty">' + (msg || 'Aún no se han recibido evaluaciones. Los resultados aparecerán aquí en cuanto los especialistas envíen sus formularios.') + '</div></div>'; }

  function renderTodo() {
    var st = S.stats;
    $('#cnt-evals').textContent = st.total;
    $('#head-sub').textContent = st.total + ' de ' + st.esperados + ' evaluaciones recibidas · actualizado ' + O.fechaCorta(new Date());
    renderResumen(); renderTabla(); renderAnalisis(); renderEspecialistas(); renderExportar();
    if (S.tab === 'graficos') renderGraficos();
  }

  function renderResumen() {
    var st = S.stats, el = $('[data-panel="resumen"]');
    var kpi = function (label, valor, sub) {
      return '<div class="card kpi"><div class="k-label">' + label + '</div><div class="k-value">' + valor + '</div>' + (sub ? '<div class="k-sub">' + sub + '</div>' : '') + '</div>';
    };
    var html = '<div class="kpis">' +
      kpi('Especialistas que han evaluado', st.total + '<small> / ' + st.esperados + '</small>', 'Evaluaciones recibidas') +
      kpi('Evaluaciones pendientes', st.pendientes, st.pendientes ? 'Resultados parciales' : 'Todas recibidas') +
      kpi('Promedio general', st.total ? O.num(st.promedioGeneral) + '<small> / 5</small>' : '—', st.total ? pill(st.interpretacion.clase, st.interpretacion.nivel) : 'Sin datos') +
      kpi('Cumplimiento de criterios', st.total ? st.cumplimientoPct + '<small>%</small>' : '—', st.total ? st.criteriosCumplen + ' de 10 criterios con promedio ≥ 4.00' : 'Sin datos') +
      kpi('Aprobaron el simulador', st.aprobaron, 'Dictamen «Aprobado» o «Aprobado con ajustes»') +
      kpi('Recomendaron mejoras', st.recomendaronMejoras, 'Ajustes, mejoras importantes o no recomendado') +
    '</div>';

    if (!st.total) { el.innerHTML = html + vacio(); return; }

    html += '<div class="card veredicto">' +
      '<div class="v-num">' + O.num(st.promedioGeneral) + '</div>' +
      '<div class="v-txt"><h3>' + (st.favorable ? '&#10003; Evaluación favorable' : '&#9888; Evaluación no favorable') + '</h3>' +
      '<p>' + (st.favorable ? 'El promedio general alcanza el mínimo de 4.00 sobre 5.00.' : 'El promedio general no alcanza el mínimo de 4.00 sobre 5.00.') +
      (st.pendientes ? ' <b>Resultado parcial:</b> faltan ' + st.pendientes + ' evaluación(es).' : '') + '</p></div>' +
      pill(st.interpretacion.clase, st.interpretacion.nivel) + '</div>';

    if (st.criticos.length) {
      html += '<div class="card panel"><div class="panel-head"><div><h2>&#9888; Observaciones prioritarias (' + st.criticos.length + ')</h2>' +
        '<p class="sub">Errores técnicos críticos reportados. El promedio no sustituye su revisión.</p></div></div>' +
        st.criticos.map(function (e) {
          return '<div class="priority"><div class="who">' + O.esc(e.nombre) + ' · ' + O.esc(e.cargo) + ' · ' + O.esc(e.folio) + '</div><p>' + O.esc(e.error_critico_descripcion) + '</p></div>';
        }).join('') + '</div>';
    }

    html += '<div class="card panel"><div class="panel-head"><div><h2>Conclusión general</h2><p class="sub">Generada automáticamente a partir de las respuestas almacenadas; se incluye en el informe PDF.</p></div></div>' +
      O.conclusion(st).map(function (p) { return '<p style="margin:0 0 10px">' + O.esc(p) + '</p>'; }).join('') + '</div>';
    el.innerHTML = html;
  }

  function renderTabla() {
    var el = $('[data-panel="evaluaciones"]');
    if (!S.evals.length) { el.innerHTML = vacio(); return; }
    el.innerHTML = '<div class="card panel"><div class="panel-head"><div><h2>Tabla de evaluaciones</h2><p class="sub">Haga clic en «Ver» para consultar las respuestas completas.</p></div></div>' +
      '<div class="table-wrap"><table class="tbl"><thead><tr>' +
      '<th>Especialista</th><th>Fecha de evaluación</th><th class="num">Promedio</th><th>Calificación general</th><th>Dictamen final</th><th class="c">Error crítico</th><th class="num">Acciones</th>' +
      '</tr></thead><tbody>' +
      S.evals.map(function (e) {
        return '<tr><td><div class="cell-name">' + O.esc(e.nombre) + '</div><div class="cell-sub">' + O.esc(e.cargo) + ' · <span class="mono">' + O.esc(e.folio) + '</span></div></td>' +
          '<td>' + O.fechaCorta(e.fecha_evaluacion) + '</td>' +
          '<td class="num">' + pillProm(e.promedio) + '</td>' +
          '<td><span class="mono" style="font-weight:600">' + e.calificacion_general + '</span> · ' + O.esc(O.GENERAL[e.calificacion_general]) + '</td>' +
          '<td>' + pillDictamen(e.dictamen) + '</td>' +
          '<td class="c">' + (e.error_critico ? pill('critical', 'Sí') : '<span class="cell-sub">No</span>') + '</td>' +
          '<td><div class="actions">' +
            '<button class="btn btn-dark btn-sm" data-ver="' + e.id + '">Ver</button>' +
            '<button class="btn btn-ghost btn-sm" data-pdf="' + e.id + '">PDF</button>' +
            '<button class="btn btn-ghost btn-sm" data-del="' + e.id + '" title="Eliminar evaluación" aria-label="Eliminar evaluación de ' + O.esc(e.nombre) + '">&#128465;</button>' +
          '</div></td></tr>';
      }).join('') + '</tbody></table></div></div>';
  }

  function detalleHtml(e) {
    var crit = O.CRITERIOS.map(function (c) {
      var v = e[c.key];
      return '<tr><td class="mono">' + c.codigo + '</td><td>' + O.esc(c.texto) + '</td><td class="c' + (v < 4 ? ' low' : '') + '">' + v + '</td><td>' + O.ESCALA[v] + '</td></tr>';
    }).join('');
    return '<div class="detail">' +
      '<dl class="detail-grid">' +
        '<div><dt>Especialista</dt><dd>' + O.esc(e.nombre) + '</dd></div>' +
        '<div><dt>Cargo o especialidad</dt><dd>' + O.esc(e.cargo) + '</dd></div>' +
        '<div><dt>Fecha de evaluación</dt><dd>' + O.fecha(e.fecha_evaluacion, true) + '</dd></div>' +
        '<div><dt>Folio · Identificador</dt><dd class="mono" style="font-size:12.5px">' + O.esc(e.folio) + ' · ' + O.esc(e.id) + '</dd></div>' +
        '<div><dt>Promedio</dt><dd>' + pillProm(e.promedio) + '</dd></div>' +
        '<div><dt>Calificación general</dt><dd>' + e.calificacion_general + ' — ' + O.esc(O.GENERAL[e.calificacion_general]) + '</dd></div>' +
        '<div><dt>Dictamen final</dt><dd>' + pillDictamen(e.dictamen) + '</dd></div>' +
        '<div><dt>Error crítico</dt><dd>' + (e.error_critico ? pill('critical', 'Sí — prioritaria') : 'No') + '</dd></div>' +
      '</dl>' +
      (e.error_critico ? '<div class="priority"><div class="who">Observación prioritaria</div><p>' + O.esc(e.error_critico_descripcion) + '</p></div>' : '') +
      '<h4>Evaluación técnica y pedagógica</h4><div class="table-wrap"><table class="tbl"><thead><tr><th>N.°</th><th>Criterio</th><th class="c">Calif.</th><th>Valoración</th></tr></thead><tbody>' + crit + '</tbody></table></div>' +
      '<h4>Preguntas abiertas</h4>' +
      O.PREGUNTAS.map(function (q, i) { return '<div class="q">' + (i + 1) + '. ' + O.esc(q.texto) + '</div><div class="answer">' + O.esc(e[q.key]) + '</div>'; }).join('') +
      '<h4>Dictamen y observaciones finales</h4><div class="answer"><b>' + O.esc(O.dictamen(e.dictamen).texto) + '</b>' +
      (e.observaciones_finales ? '\n\n' + O.esc(e.observaciones_finales) : '\n\nSin observaciones adicionales.') + '</div>' +
    '</div>';
  }

  $('[data-panel="evaluaciones"]').addEventListener('click', async function (ev) {
    var b = ev.target.closest('button'); if (!b) return;
    var id = b.getAttribute('data-ver') || b.getAttribute('data-pdf') || b.getAttribute('data-del');
    var e = S.evals.find(function (x) { return x.id === id; }); if (!e) return;
    if (b.hasAttribute('data-ver')) {
      var pdf = await O.modal({ titulo: 'Evaluación de ' + e.nombre, html: detalleHtml(e), ancho: true, aceptar: 'Descargar PDF', cancelar: 'Cerrar' });
      if (pdf) O.pdfIndividual(e);
    } else if (b.hasAttribute('data-pdf')) {
      O.pdfIndividual(e);
    } else {
      var ok = await O.modal({
        titulo: 'Eliminar evaluación', peligro: true, aceptar: 'Eliminar definitivamente',
        html: '<p style="margin-top:0">Se eliminará de forma <b>permanente</b> la evaluación <b>' + O.esc(e.folio) + '</b> de <b>' + O.esc(e.nombre) +
              '</b>. Esta acción no se puede deshacer.</p><p>Si el especialista tenía enlace personal, podrá volver a enviar su evaluación.</p>'
      });
      if (!ok) return;
      var r = TOKEN ? await T('eliminar_evaluacion', { id: e.id }) : await cli.from('evaluaciones').delete().eq('id', e.id);
      if (r.error) return O.toast('No se pudo eliminar: ' + r.error.message, 'error');
      O.toast('Evaluación eliminada.', 'ok');
      cargar();
    }
  });

  // ---------------------------------------------------------------- Gráficos
  function dibujar(id, cfg) {
    if (S.charts[id]) { S.charts[id].destroy(); delete S.charts[id]; }
    var cv = document.getElementById(id);
    if (!cv || !cfg) return;
    S.charts[id] = new Chart(cv.getContext('2d'), cfg);
  }

  function renderGraficos() {
    var el = $('[data-panel="graficos"]'), st = S.stats;
    Object.keys(S.charts).forEach(function (k) { S.charts[k].destroy(); }); S.charts = {};
    if (!st || !st.total) { el.innerHTML = vacio(); return; }
    var nF = st.criteriosCumplen, nM = 10 - nF;
    var tablaComp = '<div class="table-wrap"><table class="tbl"><thead><tr><th>Criterio</th>' +
      S.evals.map(function (e) { return '<th class="c">' + O.esc(e.nombre) + '</th>'; }).join('') +
      '<th class="c">Promedio</th><th>Estado</th></tr></thead><tbody>' +
      st.porCriterio.map(function (c) {
        return '<tr><td><span class="mono" style="color:var(--blue-600);font-weight:600">' + c.codigo + '</span> ' + O.esc(c.corto) + '</td>' +
          c.valores.map(function (v) { return '<td class="c' + (v < 4 ? ' low' : '') + '">' + v + '</td>'; }).join('') +
          '<td class="c" style="font-weight:600">' + O.num(c.promedio) + '</td><td>' + (c.cumple ? pill('good', 'Cumple') : pill('serious', 'Requiere mejora')) + '</td></tr>';
      }).join('') +
      '<tr><td><b>Promedio del especialista</b></td>' + S.evals.map(function (e) { return '<td class="c" style="font-weight:600">' + O.num(e.promedio) + '</td>'; }).join('') +
      '<td class="c" style="font-weight:700">' + O.num(st.promedioGeneral) + '</td><td>' + pill(st.interpretacion.clase, st.interpretacion.nivel) + '</td></tr>' +
      '</tbody></table></div>';

    el.innerHTML =
      '<div class="card panel"><div class="panel-head"><div><h2>Comparación de las calificaciones de los especialistas</h2><p class="sub">Calificación de cada especialista en los diez criterios (C1–C10). La línea punteada marca el umbral favorable de 4.00.</p></div></div>' +
        '<div class="chart-box tall"><canvas id="g-comp" role="img" aria-label="Gráfico de barras agrupadas: calificación por criterio de cada especialista"></canvas></div></div>' +
      '<div class="card panel"><div class="panel-head"><div><h2>Promedio por cada uno de los diez criterios</h2><p class="sub">Pase el cursor sobre cada barra para ver el enunciado completo, el mínimo y el máximo.</p></div></div>' +
        '<div class="chart-box"><canvas id="g-crit" role="img" aria-label="Gráfico de barras: promedio por criterio"></canvas></div></div>' +
      '<div class="grid-charts">' +
        '<div class="card panel"><div class="panel-head"><div><h2>Fortalezas del simulador</h2><p class="sub">Criterios con promedio ≥ 4.00, de mayor a menor.</p></div></div>' +
          (nF ? '<div class="chart-box" style="height:' + (90 + nF * 34) + 'px"><canvas id="g-fort" role="img" aria-label="Fortalezas"></canvas></div>' : '<div class="empty">Ningún criterio alcanza un promedio de 4.00.</div>') + '</div>' +
        '<div class="card panel"><div class="panel-head"><div><h2>Aspectos que requieren mejoras</h2><p class="sub">Criterios con promedio &lt; 4.00, de menor a mayor.</p></div></div>' +
          (nM ? '<div class="chart-box" style="height:' + (90 + nM * 34) + 'px"><canvas id="g-mej" role="img" aria-label="Aspectos a mejorar"></canvas></div>' : '<div class="empty">Todos los criterios alcanzan un promedio de 4.00 o más.</div>') + '</div>' +
      '</div>' +
      '<div class="card panel"><div class="panel-head"><div><h2>Distribución de los dictámenes finales</h2><p class="sub">Número de especialistas por dictamen.</p></div></div>' +
        '<div class="chart-box" style="height:230px"><canvas id="g-dic" role="img" aria-label="Distribución de dictámenes"></canvas></div></div>' +
      '<div class="card panel"><div class="panel-head"><div><h2>Tabla comparativa</h2><p class="sub">Vista de datos de los gráficos anteriores. En rojo, calificaciones menores a 4.</p></div></div>' + tablaComp + '</div>';

    dibujar('g-comp', O.graficos.comparacion(S.evals));
    dibujar('g-crit', O.graficos.criterios(st));
    dibujar('g-fort', O.graficos.ranking(st, 'fortalezas'));
    dibujar('g-mej', O.graficos.ranking(st, 'mejoras'));
    dibujar('g-dic', O.graficos.dictamenes(st));
  }

  // ---------------------------------------------------------------- Análisis
  function citas(key, critico) {
    return S.evals.filter(function (e) { return (e[key] || '').trim(); }).map(function (e) {
      return '<div class="quote' + (critico ? ' q-crit' : '') + '"><p>' + O.esc(e[key]) + '</p><div class="src">— ' + O.esc(e.nombre) + ', ' + O.esc(e.cargo) + '</div></div>';
    }).join('');
  }
  function renderAnalisis() {
    var el = $('[data-panel="analisis"]');
    if (!S.evals.length) { el.innerHTML = vacio(); return; }
    var st = S.stats;
    var lista = function (arr) { return arr.length ? arr.map(function (c) { return c.codigo + ' ' + c.corto + ' (' + O.num(c.promedio) + ')'; }).join(' · ') : 'Ninguno'; };
    el.innerHTML =
      '<div class="alert alert-info"><div><b>Respuestas textuales de los especialistas</b>Esta sección agrupa las respuestas tal como fueron escritas, sin resúmenes ni conclusiones generadas.</div></div>' +
      '<div class="analisis-grid">' +
        '<div class="card panel analisis-col"><h3>' + pill('good', 'Fortalezas identificadas') + '</h3><p class="sub">Pregunta 1 · Criterios ≥ 4.00: ' + O.esc(lista(st.porCriterio.filter(function (c) { return c.cumple; }))) + '</p>' + citas('aspectos_logrados') + '</div>' +
        '<div class="card panel analisis-col"><h3>' + pill('serious', 'Errores y oportunidades de mejora') + '</h3><p class="sub">Errores críticos y pregunta 2 · Criterios &lt; 4.00: ' + O.esc(lista(st.porCriterio.filter(function (c) { return !c.cumple; }))) + '</p>' +
          (st.criticos.length ? st.criticos.map(function (e) { return '<div class="quote q-crit"><p><span class="tag tag-crit">Prioritaria</span> ' + O.esc(e.error_critico_descripcion) + '</p><div class="src">— ' + O.esc(e.nombre) + ', ' + O.esc(e.cargo) + '</div></div>'; }).join('') : '') +
          citas('errores_corregir') + '</div>' +
        '<div class="card panel analisis-col"><h3>' + pill('neutral', 'Recomendaciones para futuras versiones') + '</h3><p class="sub">Preguntas 3 y 5</p>' +
          '<div class="cell-sub" style="margin:0 0 8px;font-weight:600">Funcionalidades, escenarios o actividades</div>' + citas('funcionalidades_recomendadas') +
          '<div class="cell-sub" style="margin:14px 0 8px;font-weight:600">Experiencia de aprendizaje</div>' + citas('recomendaciones_experiencia') + '</div>' +
      '</div>' +
      '<div class="grid-charts">' +
        '<div class="card panel analisis-col"><h3>¿Prepara al personal para situaciones reales?</h3><p class="sub">Pregunta 4</p>' + citas('prepara_situaciones_reales') + '</div>' +
        '<div class="card panel analisis-col"><h3>Observaciones finales</h3><p class="sub">Sección E</p>' + (citas('observaciones_finales') || '<div class="empty">Sin observaciones finales registradas.</div>') + '</div>' +
      '</div>';
  }

  // ---------------------------------------------------------------- Especialistas
  function enlaceGeneral() { return new URL('index.html', location.href).href.split('?')[0]; }
  function enlacePersonal(codigo) { return enlaceGeneral() + '?e=' + encodeURIComponent(codigo); }

  function renderEspecialistas() {
    var el = $('[data-panel="especialistas"]');
    var enviados = {}; S.evals.forEach(function (e) { if (e.evaluador_id) enviados[e.evaluador_id] = e; });
    el.innerHTML =
      '<div class="card panel"><div class="panel-head"><div><h2>Enlace público del formulario</h2><p class="sub">Cualquier especialista puede evaluar con este enlace sin crear una cuenta.</p></div></div>' +
        '<div class="link-box"><input class="input" readonly value="' + O.esc(enlaceGeneral()) + '"><button class="btn btn-dark btn-sm" data-copiar="' + O.esc(enlaceGeneral()) + '">Copiar</button></div></div>' +

      '<div class="card panel"><div class="panel-head"><div><h2>Enlaces personales (recomendado)</h2>' +
        '<p class="sub">Cada especialista recibe su propio enlace: su nombre aparece precargado, el sistema impide un segundo envío y el panel muestra quién está pendiente. Puede agregar más especialistas en cualquier momento.</p></div></div>' +
        '<form class="inline-form" id="form-evaluador" style="margin-bottom:18px">' +
          '<div class="field"><label for="ev-nombre">Nombre del especialista</label><input class="input" id="ev-nombre" maxlength="120" required></div>' +
          '<div class="field"><label for="ev-cargo">Cargo o especialidad</label><input class="input" id="ev-cargo" maxlength="160"></div>' +
          '<button class="btn btn-primary" type="submit">Agregar especialista</button>' +
        '</form>' +
        (S.evaluadores.length ? '<div class="table-wrap"><table class="tbl"><thead><tr><th>Especialista</th><th>Estado</th><th>Enlace personal</th><th class="num">Acciones</th></tr></thead><tbody>' +
          S.evaluadores.map(function (v) {
            var env = enviados[v.id];
            var estado = !v.activo ? pill('neutral', 'Desactivado') : env ? pill('good', 'Evaluación enviada') : pill('warning', 'Pendiente');
            return '<tr><td><div class="cell-name">' + O.esc(v.nombre) + '</div><div class="cell-sub">' + O.esc(v.cargo || '—') + '</div></td>' +
              '<td>' + estado + (env ? '<div class="cell-sub">' + O.fechaCorta(env.fecha_evaluacion) + '</div>' : '') + '</td>' +
              '<td><div class="link-box"><input class="input" readonly value="' + O.esc(enlacePersonal(v.codigo)) + '" style="min-width:240px"></div></td>' +
              '<td><div class="actions">' +
                '<button class="btn btn-dark btn-sm" data-copiar="' + O.esc(enlacePersonal(v.codigo)) + '">Copiar</button>' +
                '<button class="btn btn-ghost btn-sm" data-toggle="' + v.id + '">' + (v.activo ? 'Desactivar' : 'Activar') + '</button>' +
                '<button class="btn btn-ghost btn-sm" data-borrar="' + v.id + '" aria-label="Eliminar especialista">&#128465;</button>' +
              '</div></td></tr>';
          }).join('') + '</tbody></table></div>' : '<div class="empty">Aún no ha registrado especialistas. Agregue los tres evaluadores para generar sus enlaces personales.</div>') +
      '</div>' +

      '<div class="card panel"><div class="panel-head"><div><h2>Evaluaciones esperadas</h2><p class="sub">Se usa para calcular las evaluaciones pendientes. Si hay más especialistas activos registrados, se toma ese número.</p></div></div>' +
        '<form class="link-box" id="form-config" style="max-width:340px"><input class="input" type="number" min="1" max="100" id="cfg-esperados" value="' + (S.config.evaluadores_esperados || 3) + '">' +
        '<button class="btn btn-dark btn-sm" type="submit">Guardar</button></form></div>';
  }

  $('[data-panel="especialistas"]').addEventListener('click', async function (ev) {
    var b = ev.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-copiar')) {
      var txt = b.getAttribute('data-copiar');
      try { await navigator.clipboard.writeText(txt); O.toast('Enlace copiado al portapapeles.', 'ok'); }
      catch (e) { var inp = b.parentElement.querySelector('input') || b.closest('tr').querySelector('input'); if (inp) { inp.select(); } O.toast('Seleccione el enlace y cópielo con Ctrl+C.', 'warn'); }
    } else if (b.hasAttribute('data-toggle')) {
      var v = S.evaluadores.find(function (x) { return x.id === b.getAttribute('data-toggle'); });
      var r = TOKEN ? await T('activar_evaluador', { id: v.id, activo: !v.activo }) : await cli.from('evaluadores').update({ activo: !v.activo }).eq('id', v.id);
      if (r.error) return O.toast(r.error.message, 'error');
      O.toast(v.activo ? 'Enlace desactivado.' : 'Enlace activado.', 'ok'); cargar();
    } else if (b.hasAttribute('data-borrar')) {
      var w = S.evaluadores.find(function (x) { return x.id === b.getAttribute('data-borrar'); });
      var ok = await O.modal({ titulo: 'Eliminar especialista', peligro: true, aceptar: 'Eliminar',
        html: '<p style="margin-top:0">Se eliminará a <b>' + O.esc(w.nombre) + '</b> y su enlace personal dejará de funcionar.</p><p>Si ya envió su evaluación, esta <b>se conserva</b> (solo se desvincula del enlace).</p>' });
      if (!ok) return;
      var r2 = TOKEN ? await T('eliminar_evaluador', { id: w.id }) : await cli.from('evaluadores').delete().eq('id', w.id);
      if (r2.error) return O.toast(r2.error.message, 'error');
      O.toast('Especialista eliminado.', 'ok'); cargar();
    }
  });
  $('[data-panel="especialistas"]').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    if (ev.target.id === 'form-evaluador') {
      var nombre = $('#ev-nombre').value.trim(), cargo = $('#ev-cargo').value.trim();
      if (nombre.length < 3) return O.toast('Ingrese el nombre del especialista (mínimo 3 caracteres).', 'error');
      var r = TOKEN ? await T('agregar_evaluador', { nombre: nombre, cargo: cargo }) : await cli.from('evaluadores').insert({ nombre: nombre, cargo: cargo || null });
      if (r.error) return O.toast('No se pudo agregar: ' + r.error.message, 'error');
      O.toast('Especialista agregado. Copie su enlace personal y envíeselo.', 'ok'); cargar();
    } else if (ev.target.id === 'form-config') {
      var n = parseInt($('#cfg-esperados').value, 10);
      if (!(n >= 1 && n <= 100)) return O.toast('Ingrese un número entre 1 y 100.', 'error');
      var r3 = TOKEN ? await T('config', { n: n }) : await cli.from('configuracion').update({ evaluadores_esperados: n, updated_at: new Date().toISOString() }).eq('id', 1);
      if (r3.error) return O.toast(r3.error.message, 'error');
      O.toast('Configuración guardada.', 'ok'); cargar();
    }
  });

  // ---------------------------------------------------------------- Exportar
  function renderExportar() {
    var el = $('[data-panel="exportar"]'), hay = S.evals.length > 0;
    var dis = hay ? '' : ' disabled';
    el.innerHTML =
      (hay ? (S.stats.pendientes ? '<div class="alert alert-warn"><div><b>Resultados parciales</b>Faltan ' + S.stats.pendientes + ' evaluación(es). Los archivos reflejarán solo las evaluaciones recibidas hasta ahora.</div></div>' : '')
           : '<div class="alert alert-info"><div><b>Sin datos para exportar</b>Las descargas se habilitarán cuando se reciba la primera evaluación.</div></div>') +
      '<div class="export-grid">' +
        '<div class="card export-card"><div class="ic ic-xls">XLSX</div><h3>Excel con todas las evaluaciones</h3><p>Una fila por especialista con todas sus respuestas, promedios, dictamen y observaciones.</p><button class="btn btn-dark" data-exp="xls-todas"' + dis + '>Descargar Excel</button></div>' +
        '<div class="card export-card"><div class="ic ic-xls">XLSX</div><h3>Excel comparativo</h3><p>Criterios frente a especialistas, con promedio, mínimo, máximo, estado y hoja de resumen.</p><button class="btn btn-dark" data-exp="xls-comp"' + dis + '>Descargar Excel</button></div>' +
        '<div class="card export-card"><div class="ic ic-pdf">PDF</div><h3>Informe consolidado</h3><p>Portada, objetivo, participantes, resultados por criterio, gráficos, fortalezas, mejoras, recomendaciones y conclusión.</p><button class="btn btn-dark" data-exp="pdf-cons"' + dis + '>Descargar PDF</button></div>' +
        '<div class="card export-card"><div class="ic ic-pdf">PDF</div><h3>PDF individual</h3><p>Evaluación completa de un especialista.</p>' +
          '<select id="sel-ind"' + dis + '>' + S.evals.map(function (e) { return '<option value="' + e.id + '">' + O.esc(e.nombre) + ' (' + O.esc(e.folio) + ')</option>'; }).join('') + '</select>' +
          '<button class="btn btn-dark" data-exp="pdf-ind"' + dis + '>Descargar PDF</button></div>' +
      '</div>';
  }
  $('[data-panel="exportar"]').addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-exp]'); if (!b || b.disabled) return;
    var t = b.getAttribute('data-exp');
    var original = b.textContent; b.disabled = true; b.innerHTML = '<span class="spinner"></span> Generando…';
    setTimeout(function () {
      try {
        if (t === 'xls-todas') O.excelTodas(S.evals);
        else if (t === 'xls-comp') O.excelComparacion(S.evals, S.stats);
        else if (t === 'pdf-cons') O.pdfConsolidado(S.evals, S.stats);
        else if (t === 'pdf-ind') { var id = $('#sel-ind').value; O.pdfIndividual(S.evals.find(function (e) { return e.id === id; })); }
        O.toast('Archivo generado.', 'ok');
      } catch (e) {
        console.error(e); O.toast('No se pudo generar el archivo: ' + e.message, 'error');
      } finally { b.disabled = false; b.textContent = original; }
    }, 30);
  });

  // ================================================================ Inicio
  async function iniciar() {
    if (!O.configurado()) {
      mostrarLogin('<b>Plataforma pendiente de configuración</b>Complete <code>SUPABASE_URL</code> y <code>SUPABASE_ANON_KEY</code> en <code>js/config.js</code> (ver README).', 'warn');
      $('#btn-login').disabled = true;
      return;
    }
    cli = O.cliente();
    if (TOKEN) {
      $('#vista-login').classList.add('hidden');
      $('#vista-panel').classList.remove('hidden');
      $('#top-actions').classList.remove('hidden');
      $('#btn-salir').classList.add('hidden');
      await cargar();
      suscribir();
      return;
    }
    var s = await cli.auth.getSession();
    if (s.data && s.data.session) entrar(); else mostrarLogin();
    cli.auth.onAuthStateChange(function (evento) {
      if (evento === 'SIGNED_IN' && $('#vista-panel').classList.contains('hidden')) entrar();
      if (evento === 'SIGNED_OUT' && !$('#vista-panel').classList.contains('hidden')) {
        if (S.canal) { cli.removeChannel(S.canal); S.canal = null; }
        mostrarLogin('La sesión finalizó. Ingrese nuevamente.', 'warn');
      }
    });
  }
  iniciar();
})(window.OFSC);
