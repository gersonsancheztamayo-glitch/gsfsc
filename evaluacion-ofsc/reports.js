/* Exportación de información: Excel (SheetJS) y PDF (jsPDF + AutoTable) */
(function (O) {
  'use strict';

  var NAVY = [10, 27, 54], BLUE = [31, 95, 191], GRAY = [102, 102, 102], LIGHT = [238, 240, 243], RED = [180, 35, 36];

  /** Entrega de archivos: descarga directa o, si la página la redefine, otro mecanismo. */
  O.guardar = O.guardar || function (nombre, blob) { O.descargarBlob(blob, nombre); return Promise.resolve(); };
  function xlsxGuardar(wb, nombre) {
    var buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    return O.guardar(nombre, new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  }

  function hoy() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

  /** Conclusión general — construida solo con los datos almacenados (sin texto inventado). */
  function pl(n, sing, plur) { return n + ' ' + (n === 1 ? sing : plur); }
  O.conclusion = function (stats) {
    if (!stats.total) return [];
    var p = [];
    p.push('Con base en ' + pl(stats.total, 'evaluación registrada', 'evaluaciones registradas') +
      ' de ' + stats.esperados + ' ' + (stats.esperados === 1 ? 'esperada' : 'esperadas') +
      ', el simulador OFSC obtuvo un promedio general de ' + O.num(stats.promedioGeneral) +
      ' sobre 5.00, que corresponde al nivel "' + stats.interpretacion.nivel + '". ' +
      (stats.favorable ? 'Este resultado alcanza el mínimo de 4.00 establecido para una evaluación favorable.'
                       : 'Este resultado no alcanza el mínimo de 4.00 establecido para una evaluación favorable.'));
    var bajos = stats.porCriterio.filter(function (c) { return !c.cumple; });
    var t = stats.criteriosCumplen + ' de 10 criterios alcanzaron un promedio igual o superior a 4.00 (' + stats.cumplimientoPct + '% de cumplimiento).';
    if (bajos.length) t += (bajos.length === 1 ? ' El criterio por debajo de ese valor es: ' : ' Los criterios por debajo de ese valor son: ') +
      bajos.map(function (c) { return c.codigo + ' ' + c.corto + ' (' + O.num(c.promedio) + ')'; }).join('; ') + '.';
    p.push(t);
    var d = {}; stats.dictamenes.forEach(function (x) { d[x.key] = x.cantidad; });
    var partes = [];
    partes.push(pl(stats.aprobaron, 'especialista aprobó', 'especialistas aprobaron') + ' el simulador (' + d.aprobado + ' sin ajustes y ' + d.aprobado_ajustes + ' con ajustes)');
    if (d.mejoras_importantes) partes.push(pl(d.mejoras_importantes, 'indicó', 'indicaron') + ' que requiere mejoras importantes antes de su implementación');
    if (d.no_recomendado) partes.push(pl(d.no_recomendado, 'no lo recomendó', 'no lo recomendaron') + ' en su estado actual');
    p.push('En el dictamen final, ' + (partes.length > 1 ? partes.slice(0, -1).join(', ') + ' y ' + partes[partes.length - 1] : partes[0]) +
      '. La calificación general promedio fue de ' + O.num(stats.calificacionGeneralPromedio) + ' sobre 5.');
    var nc = stats.criticos.length;
    if (nc) {
      p.push((nc === 1 ? 'Se registró 1 observación prioritaria' : 'Se registraron ' + nc + ' observaciones prioritarias') +
        ' por errores técnicos críticos. Conforme a los criterios de esta evaluación, el promedio no sustituye la revisión de ' +
        (nc === 1 ? 'este error, que debe' : 'estos errores, que deben') + ' analizarse de manera prioritaria independientemente del resultado numérico.');
    } else {
      p.push('Ningún especialista registró errores técnicos críticos.');
    }
    if (stats.pendientes > 0) p.push('Resultados parciales: ' + (stats.pendientes === 1 ? 'falta 1 evaluación' : 'faltan ' + stats.pendientes + ' evaluaciones') + ' por recibir; las cifras pueden cambiar al completarse.');
    return p;
  };

  // ============================================================== EXCEL
  function hoja(aoa, anchos) {
    var ws = XLSX.utils.aoa_to_sheet(aoa);
    if (anchos) ws['!cols'] = anchos.map(function (w) { return { wch: w }; });
    return ws;
  }

  O.excelTodas = function (evals) {
    var head = ['Folio', 'Identificador', 'Nombre del especialista', 'Cargo o especialidad', 'Fecha de evaluación']
      .concat(O.CRITERIOS.map(function (c) { return c.codigo + ' ' + c.corto; }))
      .concat(['Promedio', 'Interpretación', 'Calificación general', 'Calificación general (texto)', 'Dictamen final',
               'Error crítico', 'Descripción del error crítico'])
      .concat(O.PREGUNTAS.map(function (p, i) { return 'P' + (i + 1) + '. ' + p.texto; }))
      .concat(['Observaciones finales']);
    var rows = evals.map(function (e) {
      return [e.folio, e.id, e.nombre, e.cargo, O.fechaCorta(e.fecha_evaluacion)]
        .concat(O.CRITERIOS.map(function (c) { return Number(e[c.key]); }))
        .concat([Number(e.promedio), O.interpretar(e.promedio).nivel, Number(e.calificacion_general), O.GENERAL[e.calificacion_general],
                 O.dictamen(e.dictamen).texto, e.error_critico ? 'SÍ (prioritaria)' : 'No', e.error_critico_descripcion || ''])
        .concat(O.PREGUNTAS.map(function (p) { return e[p.key] || ''; }))
        .concat([e.observaciones_finales || '']);
    });
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, hoja([head].concat(rows),
      [11, 38, 28, 26, 18].concat(O.CRITERIOS.map(function () { return 12; })).concat([10, 24, 11, 30, 44, 14, 50, 50, 50, 50, 50, 50, 50])), 'Evaluaciones');
    var leyenda = [['Código', 'Criterio']].concat(O.CRITERIOS.map(function (c) { return [c.codigo, c.texto]; }))
      .concat([[], ['Escala', '']]).concat(Object.keys(O.ESCALA).map(function (k) { return [Number(k), O.ESCALA[k]]; }))
      .concat([[], ['Interpretación del promedio', ''], ['4.50 a 5.00', 'Excelente'], ['4.00 a 4.49', 'Bueno'],
               ['3.00 a 3.99', 'Aceptable, requiere mejoras'], ['2.00 a 2.99', 'Deficiente'], ['1.00 a 1.99', 'No cumple'],
               ['Evaluación favorable', 'Promedio mínimo de 4.00 sobre 5.00']]);
    XLSX.utils.book_append_sheet(wb, hoja(leyenda, [28, 70]), 'Criterios y escala');
    return xlsxGuardar(wb, 'OFSC_evaluaciones_' + hoy() + '.xlsx');
  };

  O.excelComparacion = function (evals, stats) {
    var head = ['Código', 'Criterio'].concat(evals.map(function (e) { return e.nombre; })).concat(['Promedio', 'Mínimo', 'Máximo', 'Estado (umbral 4.00)']);
    var rows = stats.porCriterio.map(function (c) {
      return [c.codigo, c.texto].concat(c.valores).concat([c.promedio, c.min, c.max, c.cumple ? 'Cumple' : 'Requiere mejora']);
    });
    var pie = [
      [],
      ['', 'Promedio del especialista'].concat(evals.map(function (e) { return Number(e.promedio); })).concat([stats.promedioGeneral]),
      ['', 'Interpretación'].concat(evals.map(function (e) { return O.interpretar(e.promedio).nivel; })).concat([stats.interpretacion.nivel]),
      ['', 'Calificación general (1-5)'].concat(evals.map(function (e) { return Number(e.calificacion_general); })).concat([stats.calificacionGeneralPromedio]),
      ['', 'Dictamen final'].concat(evals.map(function (e) { return O.dictamen(e.dictamen).corto; })),
      ['', 'Error crítico'].concat(evals.map(function (e) { return e.error_critico ? 'SÍ' : 'No'; }))
    ];
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, hoja([head].concat(rows).concat(pie), [8, 62].concat(evals.map(function () { return 22; })).concat([10, 9, 9, 20])), 'Comparación');
    var resumen = [
      ['Indicador', 'Valor'],
      ['Especialistas que han evaluado', stats.total],
      ['Evaluaciones pendientes', stats.pendientes],
      ['Promedio general del simulador', stats.promedioGeneral],
      ['Interpretación', stats.interpretacion.nivel],
      ['Evaluación favorable (>= 4.00)', stats.favorable ? 'Sí' : 'No'],
      ['Criterios con promedio >= 4.00', stats.criteriosCumplen + ' de 10'],
      ['Porcentaje de cumplimiento de criterios', stats.cumplimientoPct / 100],
      ['Especialistas que aprobaron (con o sin ajustes)', stats.aprobaron],
      ['Especialistas que recomendaron mejoras', stats.recomendaronMejoras],
      ['Observaciones prioritarias (errores críticos)', stats.criticos.length],
      [],
      ['Dictamen', 'Cantidad']
    ].concat(stats.dictamenes.map(function (d) { return [d.texto, d.cantidad]; }));
    var ws = hoja(resumen, [48, 22]);
    if (ws.B8) ws.B8.z = '0%';
    XLSX.utils.book_append_sheet(wb, ws, 'Resumen');
    return xlsxGuardar(wb, 'OFSC_comparacion_especialistas_' + hoy() + '.xlsx');
  };

  // ============================================================== PDF
  // Las fuentes estándar de PDF solo cubren Latin-1: normalizamos caracteres especiales.
  function limpio(s) {
    return String(s == null ? '' : s)
      .replace(/[‘’‚]/g, "'").replace(/[“”„]/g, '"')
      .replace(/[–—]/g, '-').replace(/…/g, '...').replace(/≥/g, '>=').replace(/≤/g, '<=')
      .replace(/•/g, '-').replace(/ /g, ' ')
      .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '');
  }

  function Doc(titulo) {
    var jsPDF = window.jspdf.jsPDF;
    this.pdf = new jsPDF({ unit: 'mm', format: 'a4' });
    this.W = 210; this.H = 297; this.M = 18; this.y = this.M; this.titulo = titulo;
  }
  Doc.prototype.espacio = function (h) { if (this.y + h > this.H - 20) { this.pdf.addPage(); this.y = 22; } };
  Doc.prototype.h1 = function (t) {
    this.espacio(20); var p = this.pdf;
    p.setFillColor.apply(p, BLUE); p.rect(this.M, this.y, 3, 8, 'F');
    p.setFont('helvetica', 'bold'); p.setFontSize(14); p.setTextColor.apply(p, NAVY);
    p.text(limpio(t), this.M + 6, this.y + 6); this.y += 14;
  };
  Doc.prototype.h2 = function (t) {
    this.espacio(12); var p = this.pdf;
    p.setFont('helvetica', 'bold'); p.setFontSize(11); p.setTextColor.apply(p, NAVY);
    p.text(limpio(t), this.M, this.y + 4); this.y += 8;
  };
  Doc.prototype.p = function (t, opts) {
    opts = opts || {}; var p = this.pdf;
    p.setFont('helvetica', opts.bold ? 'bold' : (opts.italic ? 'italic' : 'normal'));
    p.setFontSize(opts.size || 10); p.setTextColor.apply(p, opts.color || [40, 40, 40]);
    var x = this.M + (opts.indent || 0);
    var lines = p.splitTextToSize(limpio(t), this.W - this.M * 2 - (opts.indent || 0));
    var lh = (opts.size || 10) * 0.45;
    for (var i = 0; i < lines.length; i++) { this.espacio(lh + 1); p.text(lines[i], x, this.y + lh); this.y += lh; }
    this.y += opts.after == null ? 3 : opts.after;
  };
  Doc.prototype.cita = function (texto, autor, critico) {
    var p = this.pdf, ancho = this.W - this.M * 2 - 6;
    p.setFont('helvetica', 'normal'); p.setFontSize(9.5);
    var lines = p.splitTextToSize(limpio(texto), ancho - 4);
    var lh = 4.3, alto = lines.length * lh + 9;
    if (alto > this.H - 40) { // texto muy largo: sin recuadro, en párrafos
      this.p(texto, { size: 9.5, indent: 4 }); this.p('- ' + autor, { size: 8.5, color: GRAY, indent: 4, after: 4 }); return;
    }
    this.espacio(alto + 2);
    p.setFillColor(critico ? 255 : 246, critico ? 246 : 247, critico ? 246 : 249); p.rect(this.M, this.y, this.W - this.M * 2, alto, 'F');
    p.setFillColor.apply(p, critico ? RED : BLUE); p.rect(this.M, this.y, 1.2, alto, 'F');
    p.setTextColor(40, 40, 40);
    for (var i = 0; i < lines.length; i++) p.text(lines[i], this.M + 5, this.y + 5 + i * lh);
    p.setFontSize(8.5); p.setTextColor.apply(p, GRAY);
    p.text(limpio('- ' + autor), this.M + 5, this.y + alto - 2.5);
    this.y += alto + 3;
  };
  Doc.prototype.tabla = function (head, body, opts) {
    var self = this;
    this.pdf.autoTable(Object.assign({
      startY: this.y, head: [head.map(limpio)], body: body.map(function (r) { return r.map(function (c) { return typeof c === 'number' ? c : limpio(c); }); }),
      margin: { left: this.M, right: this.M, top: 22, bottom: 20 },
      styles: { font: 'helvetica', fontSize: 9, cellPadding: 2.2, textColor: [40, 40, 40], lineColor: [227, 230, 235], lineWidth: 0.2 },
      headStyles: { fillColor: NAVY, textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 249, 251] }
    }, opts || {}));
    this.y = this.pdf.lastAutoTable.finalY + 6;
  };
  Doc.prototype.grafico = function (titulo, cfg, pxAlto) {
    var pxAncho = 760, w = this.W - this.M * 2, h = w * pxAlto / pxAncho;
    this.espacio(h + 14); this.h2(titulo);
    this.imagen(O.imagenGrafico(cfg, pxAncho, pxAlto), w, h);
  };
  Doc.prototype.imagen = function (url, w, h) {
    this.espacio(h + 4);
    this.pdf.addImage(url, 'JPEG', this.M, this.y, w, h); this.y += h + 6;
  };
  Doc.prototype.cerrar = function (nombre) {
    var p = this.pdf, n = p.getNumberOfPages();
    for (var i = 1; i <= n; i++) {
      p.setPage(i);
      if (i > 1 || !this.portada) {
        p.setFont('helvetica', 'normal'); p.setFontSize(8); p.setTextColor.apply(p, GRAY);
        p.text(limpio(this.titulo), this.M, 12);
        p.setDrawColor(227, 230, 235); p.line(this.M, 14, this.W - this.M, 14);
        p.text('Página ' + i + ' de ' + n, this.W - this.M, this.H - 10, { align: 'right' });
        p.text('Generado el ' + limpio(O.fecha(new Date(), true)), this.M, this.H - 10);
      }
    }
    return O.guardar(nombre, p.output('blob'));
  };

  function portada(doc, subtitulo, lineas) {
    var p = doc.pdf; doc.portada = true;
    p.setFillColor.apply(p, NAVY); p.rect(0, 0, doc.W, 128, 'F');
    p.setFillColor.apply(p, BLUE); p.rect(0, 128, doc.W, 2.5, 'F');
    p.setTextColor(159, 195, 243); p.setFont('helvetica', 'bold'); p.setFontSize(9);
    p.text('INFORME DE VALIDACIÓN POR ESPECIALISTAS', doc.M, 48);
    p.setTextColor(255, 255, 255); p.setFontSize(26);
    p.text('Evaluación del', doc.M, 66); p.text('simulador OFSC', doc.M, 78);
    p.setFont('helvetica', 'normal'); p.setFontSize(11.5); p.setTextColor(196, 210, 230);
    p.text(p.splitTextToSize(limpio(subtitulo), doc.W - doc.M * 2), doc.M, 94);
    var y = 152;
    p.setTextColor(40, 40, 40);
    lineas.forEach(function (l) {
      p.setFont('helvetica', 'bold'); p.setFontSize(9); p.setTextColor.apply(p, GRAY); p.text(limpio(l[0]).toUpperCase(), doc.M, y);
      p.setFont('helvetica', 'normal'); p.setFontSize(12); p.setTextColor.apply(p, NAVY); p.text(limpio(l[1]), doc.M, y + 6);
      y += 17;
    });
    p.addPage(); doc.y = 22;
  }

  function textoAbierto(evals, key, critico) {
    return evals.filter(function (e) { return (e[key] || '').trim(); })
      .map(function (e) { return { texto: e[key].trim(), autor: e.nombre + ' (' + e.cargo + ')', critico: critico }; });
  }

  O.pdfConsolidado = function (evals, stats) {
    var cfg = window.OFSC_CONFIG || {};
    var doc = new Doc('Evaluación del simulador OFSC - Informe consolidado');
    var lineas = [
      ['Fecha del informe', O.fecha(new Date())],
      ['Especialistas participantes', stats.total + ' de ' + stats.esperados + ' esperados'],
      ['Promedio general', O.num(stats.promedioGeneral) + ' / 5.00 - ' + stats.interpretacion.nivel],
      ['Resultado', stats.favorable ? 'Evaluación favorable (>= 4.00)' : 'Evaluación no favorable (< 4.00)']
    ];
    if (cfg.INSTITUCION) lineas.unshift(['Institución', cfg.INSTITUCION]);
    if (stats.pendientes) lineas.push(['Estado', 'RESULTADOS PARCIALES - faltan ' + stats.pendientes + ' evaluación(es)']);
    portada(doc, 'Informe consolidado de la evaluación técnica y pedagógica realizada por especialistas técnicos.', lineas);

    // 1. Objetivo
    doc.h1('1. Objetivo de la evaluación');
    doc.p('Validar, mediante el juicio de especialistas técnicos, la calidad, funcionalidad y utilidad del simulador OFSC como herramienta de aprendizaje.');
    doc.p('Cada especialista calificó de forma independiente diez criterios técnicos y pedagógicos en una escala de 1 a 5 (1 = Muy malo, 2 = Malo, 3 = Regular, 4 = Bueno, 5 = Excelente), emitió una calificación general, respondió cinco preguntas abiertas y registró un dictamen final. El simulador se considera con evaluación favorable cuando alcanza un promedio mínimo de 4.00 sobre 5.00. Los errores técnicos críticos se registran como observaciones prioritarias, independientemente del promedio.');
    doc.p('Todo el contenido de este informe proviene exclusivamente de las respuestas almacenadas en la base de datos.', { italic: true, color: GRAY, size: 9 });

    // 2. Participantes
    doc.h1('2. Especialistas participantes');
    doc.tabla(['Folio', 'Especialista', 'Cargo o especialidad', 'Fecha de evaluación'],
      evals.map(function (e) { return [e.folio, e.nombre, e.cargo, O.fechaCorta(e.fecha_evaluacion)]; }));

    // 3. Resultados por criterio
    doc.h1('3. Resultados por criterio');
    var cols = ['Criterio'].concat(evals.map(function (e, i) { return 'E' + (i + 1); })).concat(['Prom.', 'Estado']);
    doc.tabla(cols, stats.porCriterio.map(function (c) {
      return [c.codigo + '. ' + c.texto].concat(c.valores.map(String)).concat([O.num(c.promedio), c.cumple ? 'Cumple' : 'Requiere mejora']);
    }), {
      columnStyles: { 0: { cellWidth: 78 } },
      didParseCell: function (d) {
        if (d.section === 'body' && d.column.index > 0) d.cell.styles.halign = 'center';
        if (d.section === 'body' && d.column.index === cols.length - 1 && d.cell.raw === 'Requiere mejora') { d.cell.styles.textColor = RED; d.cell.styles.fontStyle = 'bold'; }
      }
    });
    doc.p(evals.map(function (e, i) { return 'E' + (i + 1) + ' = ' + e.nombre; }).join('   |   '), { size: 8.5, color: GRAY });

    // 4. Promedio general
    doc.h1('4. Promedio general');
    doc.espacio(26);
    var p = doc.pdf;
    p.setFillColor.apply(p, LIGHT); p.roundedRect(doc.M, doc.y, doc.W - doc.M * 2, 22, 2, 2, 'F');
    p.setFont('helvetica', 'bold'); p.setFontSize(22); p.setTextColor.apply(p, NAVY);
    p.text(O.num(stats.promedioGeneral), doc.M + 6, doc.y + 14.5);
    p.setFontSize(11); p.text(limpio(stats.interpretacion.nivel), doc.M + 34, doc.y + 9.5);
    p.setFont('helvetica', 'normal'); p.setFontSize(9.5); p.setTextColor.apply(p, stats.favorable ? [0, 108, 16] : RED);
    p.text(limpio(stats.favorable ? 'Evaluación favorable: alcanza el mínimo de 4.00 sobre 5.00.' : 'Evaluación no favorable: no alcanza el mínimo de 4.00 sobre 5.00.'), doc.M + 34, doc.y + 15.5);
    doc.y += 28;
    doc.tabla(['Especialista', 'Promedio', 'Interpretación', 'Calif. general', 'Dictamen final'],
      evals.map(function (e) { return [e.nombre, O.num(e.promedio), O.interpretar(e.promedio).nivel, e.calificacion_general + ' - ' + O.GENERAL[e.calificacion_general], O.dictamen(e.dictamen).corto]; }));
    doc.tabla(['Indicador', 'Valor'], [
      ['Criterios con promedio >= 4.00', stats.criteriosCumplen + ' de 10 (' + stats.cumplimientoPct + '%)'],
      ['Especialistas que aprobaron (con o sin ajustes)', String(stats.aprobaron)],
      ['Especialistas que recomendaron mejoras', String(stats.recomendaronMejoras)],
      ['Observaciones prioritarias (errores críticos)', String(stats.criticos.length)]
    ], { columnStyles: { 0: { cellWidth: 110 } } });

    // 5. Gráficos
    doc.h1('5. Gráficos comparativos');
    doc.grafico('Comparación de las calificaciones por especialista', O.graficos.comparacion(evals), 380);
    doc.grafico('Promedio por criterio', O.graficos.criterios(stats), 320);
    var gf = O.graficos.ranking(stats, 'fortalezas'), gm = O.graficos.ranking(stats, 'mejoras');
    if (gf) doc.grafico('Fortalezas del simulador (criterios con promedio >= 4.00)', gf, 70 + stats.criteriosCumplen * 34);
    if (gm) doc.grafico('Aspectos que requieren mejoras (criterios con promedio < 4.00)', gm, 70 + (10 - stats.criteriosCumplen) * 34);
    doc.grafico('Distribución de los dictámenes finales', O.graficos.dictamenes(stats), 220);

    // 6. Observaciones prioritarias
    if (stats.criticos.length) {
      doc.h1('6. Observaciones prioritarias');
      doc.p('Errores técnicos críticos identificados por los especialistas. Deben revisarse independientemente del promedio obtenido.', { size: 9.5, color: GRAY });
      stats.criticos.forEach(function (e) { doc.cita(e.error_critico_descripcion, e.nombre + ' (' + e.cargo + ')', true); });
    }
    var n = stats.criticos.length ? 7 : 6;

    // Fortalezas
    doc.h1(n++ + '. Fortalezas identificadas');
    var fuertes = stats.porCriterio.filter(function (c) { return c.cumple; });
    doc.p(fuertes.length ? 'Criterios con promedio igual o superior a 4.00: ' + fuertes.map(function (c) { return c.codigo + ' ' + c.corto + ' (' + O.num(c.promedio) + ')'; }).join('; ') + '.'
                         : 'Ningún criterio alcanzó un promedio igual o superior a 4.00.');
    doc.h2('Aspectos bien logrados, según los especialistas');
    textoAbierto(evals, 'aspectos_logrados').forEach(function (q) { doc.cita(q.texto, q.autor); });

    // Oportunidades de mejora
    doc.h1(n++ + '. Oportunidades de mejora');
    var debiles = stats.porCriterio.filter(function (c) { return !c.cumple; });
    doc.p(debiles.length ? 'Criterios con promedio inferior a 4.00: ' + debiles.map(function (c) { return c.codigo + ' ' + c.corto + ' (' + O.num(c.promedio) + ')'; }).join('; ') + '.'
                         : 'Todos los criterios alcanzaron un promedio igual o superior a 4.00.');
    doc.h2('Errores, fallas o aspectos por corregir');
    textoAbierto(evals, 'errores_corregir').forEach(function (q) { doc.cita(q.texto, q.autor); });

    // Recomendaciones técnicas
    doc.h1(n++ + '. Recomendaciones técnicas');
    doc.h2('Funcionalidades, escenarios o actividades a incorporar');
    textoAbierto(evals, 'funcionalidades_recomendadas').forEach(function (q) { doc.cita(q.texto, q.autor); });
    doc.h2('Recomendaciones para mejorar la experiencia de aprendizaje');
    textoAbierto(evals, 'recomendaciones_experiencia').forEach(function (q) { doc.cita(q.texto, q.autor); });
    doc.h2('¿Prepara adecuadamente al personal para situaciones reales de trabajo?');
    textoAbierto(evals, 'prepara_situaciones_reales').forEach(function (q) { doc.cita(q.texto, q.autor); });
    var obs = textoAbierto(evals, 'observaciones_finales');
    if (obs.length) { doc.h2('Observaciones finales'); obs.forEach(function (q) { doc.cita(q.texto, q.autor); }); }

    // Conclusión
    doc.h1(n++ + '. Conclusión general');
    O.conclusion(stats).forEach(function (t) { doc.p(t, { after: 4 }); });

    return doc.cerrar('OFSC_informe_consolidado_' + hoy() + '.pdf');
  };

  O.pdfIndividual = function (e) {
    var doc = new Doc('Evaluación del simulador OFSC - ' + e.nombre);
    var p = doc.pdf;
    p.setFillColor.apply(p, NAVY); p.rect(0, 0, doc.W, 44, 'F');
    p.setTextColor(159, 195, 243); p.setFont('helvetica', 'bold'); p.setFontSize(8.5);
    p.text('EVALUACIÓN INDIVIDUAL · ' + limpio(e.folio), doc.M, 16);
    p.setTextColor(255, 255, 255); p.setFontSize(15);
    p.text(limpio('EVALUACIÓN TÉCNICA Y PEDAGÓGICA DEL SIMULADOR OFSC'), doc.M, 27);
    p.setFont('helvetica', 'normal'); p.setFontSize(10); p.setTextColor(196, 210, 230);
    p.text(limpio(e.nombre + ' - ' + e.cargo), doc.M, 35);
    doc.y = 54; doc.portada = true;

    doc.h1('A. Datos del evaluador');
    doc.tabla(['Campo', 'Valor'], [
      ['Nombre del especialista', e.nombre], ['Cargo o especialidad', e.cargo],
      ['Fecha de evaluación', O.fecha(e.fecha_evaluacion, true)], ['Folio', e.folio], ['Identificador', e.id]
    ], { columnStyles: { 0: { cellWidth: 55, fontStyle: 'bold' } } });

    doc.h1('B. Evaluación técnica y pedagógica');
    doc.tabla(['N.°', 'Criterio', 'Calif.', 'Valoración'], O.CRITERIOS.map(function (c) {
      return [c.codigo, c.texto, String(e[c.key]), O.ESCALA[e[c.key]]];
    }), { columnStyles: { 0: { cellWidth: 13 }, 2: { halign: 'center', cellWidth: 16 }, 3: { cellWidth: 26 } } });
    doc.p('Promedio de los diez criterios: ' + O.num(e.promedio) + ' / 5.00 - ' + O.interpretar(e.promedio).nivel +
      (Number(e.promedio) >= O.UMBRAL_FAVORABLE ? ' (favorable)' : ' (no alcanza el mínimo de 4.00)'), { bold: true, color: NAVY });

    doc.h1('C. Evaluación general');
    doc.p('Calificación general como herramienta de aprendizaje: ' + e.calificacion_general + ' - ' + O.GENERAL[e.calificacion_general] + '.');

    if (e.error_critico) {
      doc.h1('Observación prioritaria: error técnico crítico');
      doc.cita(e.error_critico_descripcion, e.nombre, true);
    }

    doc.h1('D. Preguntas abiertas');
    O.PREGUNTAS.forEach(function (q, i) { doc.h2((i + 1) + '. ' + q.texto); doc.p(e[q.key] || '-', { after: 5 }); });

    doc.h1('E. Dictamen final del especialista');
    doc.p(O.dictamen(e.dictamen).texto, { bold: true, color: NAVY });
    doc.p('Error técnico crítico identificado: ' + (e.error_critico ? 'Sí (registrado como observación prioritaria).' : 'No.'));
    doc.h2('Observaciones finales');
    doc.p(e.observaciones_finales || 'Sin observaciones adicionales.');

    return doc.cerrar('OFSC_evaluacion_' + O.slug(e.nombre) + '_' + e.folio + '.pdf');
  };
})(window.OFSC);
