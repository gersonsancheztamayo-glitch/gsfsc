/* Configuración de gráficos (Chart.js) — compartida por el panel y el informe PDF */
(function (O) {
  'use strict';

  var INK = '#191919', INK2 = '#666666', GRID = '#e7e7e7', FONT = "'IBM Plex Sans', system-ui, Arial, sans-serif";

  function colorSerie(i) { return i < O.SERIES.length ? O.SERIES[i] : '#9aa3b2'; }

  // Línea de referencia del umbral favorable (4.00)
  var umbralPlugin = {
    id: 'umbral',
    afterDatasetsDraw: function (chart, args, opts) {
      if (!opts || opts.valor == null) return;
      var horizontal = chart.options.indexAxis === 'y';
      var scale = horizontal ? chart.scales.x : chart.scales.y;
      if (!scale) return;
      var ctx = chart.ctx, a = chart.chartArea, px = scale.getPixelForValue(opts.valor);
      ctx.save();
      ctx.strokeStyle = '#3d4452'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
      ctx.beginPath();
      if (horizontal) { ctx.moveTo(px, a.top); ctx.lineTo(px, a.bottom); } else { ctx.moveTo(a.left, px); ctx.lineTo(a.right, px); }
      ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#3d4452'; ctx.font = '600 11px ' + FONT;
      if (horizontal) { ctx.textAlign = 'center'; ctx.fillText('Umbral 4.00', px, a.top - 6); }
      else { ctx.textAlign = 'right'; ctx.fillText('Umbral favorable 4.00', a.right, px - 6); }
      ctx.restore();
    }
  };

  // Valores sobre las barras (solo en gráficos de una serie)
  var valoresPlugin = {
    id: 'valores',
    afterDatasetsDraw: function (chart, args, opts) {
      if (!opts || !opts.mostrar) return;
      var ctx = chart.ctx, horizontal = chart.options.indexAxis === 'y';
      ctx.save(); ctx.fillStyle = INK; ctx.font = '600 12px ' + FONT;
      chart.data.datasets.forEach(function (ds, di) {
        chart.getDatasetMeta(di).data.forEach(function (bar, i) {
          var v = ds.data[i]; if (v == null) return;
          var txt = opts.decimales === 0 ? String(v) : Number(v).toFixed(2);
          if (horizontal) { ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(txt, bar.x + 6, bar.y); }
          else { ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillText(txt, bar.x, bar.y - 4); }
        });
      });
      ctx.restore();
    }
  };

  function base(extra) {
    var o = {
      responsive: true, maintainAspectRatio: false,
      animation: { duration: 400 },
      layout: { padding: { top: 22, right: 18 } },
      plugins: {
        legend: { labels: { color: INK2, font: { family: FONT, size: 12 }, boxWidth: 12, boxHeight: 12, useBorderRadius: true, borderRadius: 3 } },
        tooltip: {
          backgroundColor: '#0a1b36', titleFont: { family: FONT, weight: '600' }, bodyFont: { family: FONT },
          padding: 10, cornerRadius: 6, displayColors: true, boxPadding: 4
        }
      }
    };
    return Object.assign(o, extra || {});
  }
  function ejeValor(max, paso, titulo) {
    return {
      min: 0, max: max, ticks: { stepSize: paso, color: INK2, font: { family: FONT, size: 11 }, precision: 0 },
      grid: { color: GRID }, border: { display: false },
      title: titulo ? { display: true, text: titulo, color: INK2, font: { family: FONT, size: 11 } } : undefined
    };
  }
  function ejeCategoria() {
    return { ticks: { color: INK2, font: { family: FONT, size: 11 }, autoSkip: false }, grid: { display: false }, border: { color: '#cfd4dc' } };
  }
  function barra(color) {
    return { backgroundColor: color, borderColor: '#ffffff', borderWidth: { top: 0, right: 2, bottom: 0, left: 2 }, borderRadius: 4, borderSkipped: 'start', maxBarThickness: 46 };
  }

  O.graficos = {
    /** 1. Comparación de las calificaciones de cada especialista por criterio */
    comparacion: function (evals) {
      return {
        type: 'bar',
        data: {
          labels: O.CRITERIOS.map(function (c) { return c.codigo; }),
          datasets: evals.map(function (e, i) {
            return Object.assign({ label: e.nombre, data: O.CRITERIOS.map(function (c) { return e[c.key]; }) }, barra(colorSerie(i)), { maxBarThickness: 22 });
          })
        },
        options: base({
          scales: { x: ejeCategoria(), y: ejeValor(5, 1, 'Calificación (1 a 5)') },
          plugins: Object.assign(base().plugins, {
            umbral: { valor: O.UMBRAL_FAVORABLE },
            legend: Object.assign(base().plugins.legend, { position: 'bottom' }),
            tooltip: Object.assign(base().plugins.tooltip, {
              callbacks: {
                title: function (it) { var c = O.CRITERIOS[it[0].dataIndex]; return c.codigo + ' · ' + c.corto; },
                label: function (it) { return ' ' + it.dataset.label + ': ' + it.raw + ' (' + O.ESCALA[it.raw] + ')'; }
              }
            })
          })
        }),
        plugins: [umbralPlugin]
      };
    },

    /** 2. Promedio por cada uno de los diez criterios */
    criterios: function (stats) {
      return {
        type: 'bar',
        data: {
          labels: stats.porCriterio.map(function (c) { return c.codigo; }),
          datasets: [Object.assign({ label: 'Promedio', data: stats.porCriterio.map(function (c) { return c.promedio; }) }, barra('#257de0'))]
        },
        options: base({
          scales: { x: ejeCategoria(), y: ejeValor(5, 1, 'Promedio (1 a 5)') },
          plugins: Object.assign(base().plugins, {
            legend: { display: false },
            umbral: { valor: O.UMBRAL_FAVORABLE },
            valores: { mostrar: true },
            tooltip: Object.assign(base().plugins.tooltip, {
              displayColors: false,
              callbacks: {
                title: function (it) { return stats.porCriterio[it[0].dataIndex].texto; },
                label: function (it) { var c = stats.porCriterio[it.dataIndex]; return 'Promedio ' + O.num(it.raw) + ' · mín ' + c.min + ' · máx ' + c.max; }
              }
            })
          })
        }),
        plugins: [umbralPlugin, valoresPlugin]
      };
    },

    /** 3 y 4. Fortalezas (promedio ≥ 4.00) y aspectos que requieren mejoras (< 4.00) */
    ranking: function (stats, tipo) {
      var lista = stats.porCriterio.filter(function (c) { return tipo === 'fortalezas' ? c.cumple : !c.cumple; })
        .slice().sort(function (a, b) { return tipo === 'fortalezas' ? b.promedio - a.promedio : a.promedio - b.promedio; });
      if (!lista.length) return null;
      var color = tipo === 'fortalezas' ? O.STATUS.good : O.STATUS.serious;
      return {
        type: 'bar',
        data: {
          labels: lista.map(function (c) { return c.codigo + ' · ' + c.corto; }),
          datasets: [Object.assign({ label: 'Promedio', data: lista.map(function (c) { return c.promedio; }) }, barra(color),
            { borderWidth: { top: 2, right: 0, bottom: 2, left: 0 }, maxBarThickness: 30 })]
        },
        options: base({
          indexAxis: 'y',
          layout: { padding: { top: 22, right: 46 } },
          scales: { x: ejeValor(5, 1), y: ejeCategoria() },
          plugins: Object.assign(base().plugins, {
            legend: { display: false },
            umbral: { valor: O.UMBRAL_FAVORABLE },
            valores: { mostrar: true },
            tooltip: Object.assign(base().plugins.tooltip, {
              displayColors: false,
              callbacks: { title: function (it) { return lista[it[0].dataIndex].texto; }, label: function (it) { return 'Promedio ' + O.num(it.raw); } }
            })
          })
        }),
        plugins: [umbralPlugin, valoresPlugin]
      };
    },

    /** 5. Distribución de los dictámenes finales */
    dictamenes: function (stats) {
      return {
        type: 'bar',
        data: {
          labels: stats.dictamenes.map(function (d) { return d.corto; }),
          datasets: [Object.assign({ label: 'Especialistas', data: stats.dictamenes.map(function (d) { return d.cantidad; }) },
            barra(stats.dictamenes.map(function (d) { return O.STATUS[d.status]; })),
            { borderWidth: { top: 2, right: 0, bottom: 2, left: 0 }, maxBarThickness: 34 })]
        },
        options: base({
          indexAxis: 'y',
          layout: { padding: { top: 6, right: 30 } },
          scales: { x: ejeValor(Math.max(stats.total, 1), 1, 'Número de especialistas'), y: ejeCategoria() },
          plugins: Object.assign(base().plugins, {
            legend: { display: false },
            valores: { mostrar: true, decimales: 0 },
            tooltip: Object.assign(base().plugins.tooltip, {
              displayColors: false,
              callbacks: { title: function (it) { return stats.dictamenes[it[0].dataIndex].texto; }, label: function (it) { return it.raw + ' especialista(s)'; } }
            })
          })
        }),
        plugins: [valoresPlugin]
      };
    }
  };

  /** Renderiza un gráfico fuera de pantalla y devuelve una imagen PNG (para el PDF). */
  O.imagenGrafico = function (cfg, ancho, alto) {
    var cv = document.createElement('canvas');
    cv.width = ancho; cv.height = alto;
    cv.style.width = ancho + 'px'; cv.style.height = alto + 'px';
    var holder = document.createElement('div');
    holder.style.cssText = 'position:fixed;left:-10000px;top:0;width:' + ancho + 'px;height:' + alto + 'px';
    holder.appendChild(cv); document.body.appendChild(holder);
    cfg.options = Object.assign({}, cfg.options, { responsive: false, animation: false, devicePixelRatio: 2 });
    var ch = new Chart(cv.getContext('2d'), cfg);
    // fondo blanco
    var ctx = cv.getContext('2d');
    ctx.save(); ctx.globalCompositeOperation = 'destination-over'; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.restore();
    var url = cv.toDataURL('image/jpeg', 0.9);
    ch.destroy(); holder.remove();
    return url;
  };
})(window.OFSC);
