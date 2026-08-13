(function () {
  'use strict';

  // Presión atmosférica fija: 1100 hPa = 110000 Pa (SI)
  const P = 110000;

  psychrolib.SetUnitSystem(psychrolib.SI);

  const PALETTE = [
    '#e6194b', '#3cb44b', '#ffd400', '#4363d8', '#f58231',
    '#911eb4', '#42d4f4', '#f032e6', '#bcf60c', '#fabebe'
  ];

  // Rango original de la carta (el que se muestra cuando no hay archivos cargados).
  // El zoom out nunca puede exceder estos límites, aunque los datos estén más acotados.
  const ZOOM_X_MIN = 0;
  const ZOOM_X_MAX = 50;
  const ZOOM_Y_MIN = 0;
  const ZOOM_Y_MAX = 0.03;

  // ---------- Zonas bioclimáticas de Givoni ----------
  // Cada zona se define con puntos {T, RH} (RH en %) según la figura 14.1 del
  // documento docs/Givoni.pdf (adaptación a latitud 28ºN). La humedad absoluta
  // (W en kg/kg) se calcula con psychrolib a la presión fija P.

  // Un punto {T, RH} en la carta
  function g(T, RH) {
    return { x: T, y: psychrolib.GetHumRatioFromRelHum(T, RH / 100, P) };
  }

  // Genera una curva de RH constante entre T1 y T2 (paso 0.25 °C)
  function rhCurve(T1, T2, RH) {
    const pts = [];
    const step = T2 >= T1 ? 0.25 : -0.25;
    for (let T = T1; (step > 0 ? T <= T2 + 1e-6 : T >= T2 - 1e-6); T += step) {
      pts.push(g(T, RH));
    }
    return pts;
  }

  // Genera una línea vertical a T constante desde RH1% hasta RH2%
  function vLine(T, RH1, RH2) {
    return [g(T, RH1), g(T, RH2)];
  }

  // Genera una línea recta en T-W entre dos puntos {x, y} (paso 0.25 °C)
  function straightLine(p1, p2) {
    const pts = [];
    const steps = Math.max(1, Math.ceil(Math.abs(p2.x - p1.x) / 0.25));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      pts.push({ x: p1.x + (p2.x - p1.x) * t, y: p1.y + (p2.y - p1.y) * t });
    }
    return pts;
  }

  // Construye un polígono a partir de segmentos encadenados.
  // Cada segmento puede ser un array de puntos {x, y} o un punto suelto {x, y}.
  function polyFromSegments(segments) {
    const out = [];
    segments.forEach(seg => {
      if (Array.isArray(seg)) {
        if (seg.length === 1) {
          out.push(seg[0]);
        } else {
          seg.forEach(p => out.push(p));
        }
      } else if (seg && typeof seg.x === 'number' && typeof seg.y === 'number') {
        out.push(seg);
      }
    });
    return out;
  }

  const ZONAS_GIVONI = [
    {
      id: 'calefaccionArtificial',
      nombre: 'Calefacción artificial',
      color: 'rgba(244,67,54,0.20)',
      border: '#f44336',
      puntos: polyFromSegments([
        [{ x: 0, y: 0 }],
        vLine(0, 0, 100),
        rhCurve(0, 10.5, 100),
        vLine(10.5, 100, 0),
        [{ x: 10.5, y: 0 }],
        [{ x: 0, y: 0 }]
      ])
    },
    {
      id: 'solarPasiva',
      nombre: 'Calefacción solar pasiva',
      color: 'rgba(255,152,0,0.20)',
      border: '#ff9800',
      puntos: polyFromSegments([
        [{ x: 10.5, y: 0 }],
        vLine(10.5, 0, 100),
        rhCurve(10.5, 14, 100),
        vLine(14, 100, 0),
        [{ x: 14, y: 0 }],
        [{ x: 10.5, y: 0 }]
      ])
    },
    {
      id: 'solarAltaInercia',
      nombre: 'Calefacción solar — alta inercia térmica',
      color: 'rgba(255,193,7,0.20)',
      border: '#ffc107',
      puntos: polyFromSegments([
        [{ x: 14, y: 0 }],
        vLine(14, 0, 100),
        rhCurve(14, 20, 100),
        vLine(20, 100, 80),
        rhCurve(20, 18, 80),
        vLine(18, 80, 31.24),
        straightLine(g(18, 31.24), g(20, 27.57)),
        vLine(20, 27.57, 0),
        [{ x: 14, y: 0 }]
      ])
    },
    {
      id: 'ventilacion',
      nombre: 'Ventilación',
      color: 'rgba(33,150,243,0.18)',
      border: '#2196f3',
      puntos: polyFromSegments([
        [g(20, 80)],
        vLine(20, 80, 100),
        rhCurve(20, 25.3, 100),
        straightLine(g(25.3, 100), g(30, 75.84)),
        straightLine(g(30, 75.84), g(32, 50)),
        vLine(32, 50, 13.5),
        straightLine(g(32, 13.5), g(29, 16)),
        vLine(29, 16, 50),
        straightLine(g(29, 50), g(27, 75.27)),
        straightLine(g(27, 75.27), g(26, 80)),
        rhCurve(26, 20, 80),
        [g(20, 80)]
      ])
    },
    {
      id: 'confort',
      nombre: 'Zona de confort',
      color: 'rgba(76,175,80,0.22)',
      border: '#4caf50',
      puntos: polyFromSegments([
        [g(18, 31.24)],
        vLine(18, 31.24, 80),
        rhCurve(18, 26, 80),
        straightLine(g(26, 80), g(27, 75.27)),
        straightLine(g(27, 75.27), g(29, 50)),
        vLine(29, 50, 16),
        straightLine(g(29, 16), g(18, 31.24)),
        [g(18, 31.24)]
      ])
    },
    {
      id: 'humidificacion',
      nombre: 'Humidificación',
      color: 'rgba(0,188,212,0.20)',
      border: '#00bcd4',
      puntos: polyFromSegments([
        [g(20, 0)],
        vLine(20, 0, 27.57),
        straightLine(g(20, 27.57), g(21, 25.92)),
        straightLine(g(21, 25.92), g(30, 0)),
        [g(20, 0)]
      ])
    },
    {
      id: 'enfriamientoAltaInercia',
      nombre: 'Enfriamiento — alta inercia térmica',
      color: 'rgba(244,67,54,0.15)',
      border: '#e53935',
      puntos: polyFromSegments([
        [g(27, 75.27)],
        straightLine(g(27, 75.27), g(33, 53)),
        straightLine(g(33, 53), g(38, 9.72)),
        straightLine(g(38, 9.72), g(29, 16)),
        vLine(29, 16, 50),
        straightLine(g(29, 50), g(27, 75.27)),
        [g(27, 75.27)]
      ])
    },
    {
      id: 'evaporacion',
      nombre: 'Enfriamiento evaporativo',
      color: 'rgba(3,169,244,0.15)',
      border: '#03a9f4',
      puntos: polyFromSegments([
        [g(27, 75.27)],
        straightLine(g(27, 75.27), g(29, 67)),
        straightLine(g(29, 67), g(44, 19.25)),
        vLine(44, 19.25, 0),
        straightLine(g(44, 0), g(30, 0)),
        straightLine(g(30, 0), g(21, 25.92)),
        straightLine(g(21, 25.92), g(38, 9.72)),
        straightLine(g(38, 9.72), g(29, 16)),
        vLine(29, 16, 50),
        straightLine(g(29, 50), g(27, 75.27)),
        [g(27, 75.27)]
      ])
    },
    {
      id: 'aireAcondicionado',
      nombre: 'Aire acondicionado',
      color: 'rgba(156,39,176,0.16)',
      border: '#9c27b0',
      puntos: polyFromSegments([
        [g(25.3, 100)],
        rhCurve(25.3, 31.6, 100),
        straightLine(g(31.6, 100), g(50, 37.6)),
        vLine(50, 37.6, 0),
        straightLine(g(50, 0), g(44, 0)),
        vLine(44, 0, 19.25),
        straightLine(g(44, 19.25), g(33.7, 45.7)),
        straightLine(g(33.7, 45.7), g(33, 52.8)),
        straightLine(g(33, 52.8), g(31.3, 58.45)),
        straightLine(g(31.3, 58.45), g(30, 75.84)),
        straightLine(g(30, 75.84), g(25.3, 100)),
        [g(25.3, 100)]
      ])
    }
  ];

  // Cierra todos los polígonos si su primer y último punto no coinciden
  ZONAS_GIVONI.forEach(z => {
    if (z.puntos.length > 0) {
      const a = z.puntos[0];
      const b = z.puntos[z.puntos.length - 1];
      if (a.x !== b.x || a.y !== b.y) z.puntos.push({ x: a.x, y: a.y });
    }
  });

  // ---------- Leyenda de zonas (visible/ocultable) ----------
  const zonasLegendToggle = document.getElementById('zonasLegendToggle');
  const zonasList = document.getElementById('zonasList');

  ZONAS_GIVONI.forEach(z => {
    const li = document.createElement('li');
    const sw = document.createElement('span');
    sw.className = 'zswatch';
    sw.style.background = z.color;
    sw.style.borderColor = z.border;
    const nm = document.createElement('span');
    nm.className = 'zname';
    nm.textContent = z.nombre;
    li.append(sw, nm);
    zonasList.appendChild(li);
  });

  // Estado inicial: leyenda visible
  let zonasLegendVisible = true;
  zonasLegendToggle.addEventListener('click', () => {
    zonasLegendVisible = !zonasLegendVisible;
    zonasList.classList.toggle('hidden', !zonasLegendVisible);
    zonasLegendToggle.textContent = (zonasLegendVisible ? '\u25bc' : '\u25b6') + ' Leyenda de zonas';
  });

  let mostrarGivoni = document.getElementById('givoniToggle').checked;

  // ---------- Plugin de Chart.js para dibujar polígonos rellenos ----------
  const givoniPolygonPlugin = {
    id: 'givoniPolygons',
    beforeDatasetsDraw(chart, args, opts) {
      if (!mostrarGivoni) return;

      const xScale = chart.scales.x;
      const yScale = chart.scales.y;
      if (!xScale || !yScale) return;

      const ctx = chart.ctx;
      ctx.save();

      ZONAS_GIVONI.forEach(zona => {
        ctx.beginPath();
        let started = false;
        zona.puntos.forEach(p => {
          const px = xScale.getPixelForValue(p.x);
          const py = yScale.getPixelForValue(p.y);
          if (!started) {
            ctx.moveTo(px, py);
            started = true;
          } else {
            ctx.lineTo(px, py);
          }
        });

        ctx.closePath();
        ctx.fillStyle = zona.color;
        ctx.fill();
        ctx.strokeStyle = zona.border;
        ctx.lineWidth = 1;
        ctx.setLineDash([]);
        ctx.stroke();
      });

      ctx.restore();
    }
  };

  // Registrar el plugin de polígonos
  if (window.Chart) Chart.register(givoniPolygonPlugin);

  let state = { files: [] };
  let chart = null;
  let wbgtChart = null;
  let reportPsychroChart = null;
  let reportWbgtChart = null;
  let colorIndex = 0;
  let activeTab = 'psicrometrica';
  let selectedWbgtFile = null;

  // ---------- DOM ----------
  const fileInput = document.getElementById('fileInput');
  const uploadBtn = document.getElementById('uploadBtn');
  const docsBtn = document.getElementById('docsBtn');
  const resetZoomBtn = document.getElementById('resetZoomBtn');
  const clearBtn = document.getElementById('clearBtn');
  const givoniToggle = document.getElementById('givoniToggle');
  const fileList = document.getElementById('fileList');
  const ctx = document.getElementById('chart').getContext('2d');
  const wbgtFileSelect = document.getElementById('wbgtFileSelect');
  const psicrometricaSection = document.getElementById('psicrometricaSection');
  const wbgtSection = document.getElementById('wbgtSection');
  const informeSection = document.getElementById('informeSection');
  const generateReportBtn = document.getElementById('generateReportBtn');
  const reportPlaceholder = document.getElementById('reportPlaceholder');
  const reportContent = document.getElementById('reportContent');
  const tabButtons = document.querySelectorAll('.tab');

  givoniToggle.addEventListener('change', () => {
    mostrarGivoni = givoniToggle.checked;
    if (chart) chart.update();
  });

  uploadBtn.addEventListener('click', () => fileInput.click());

  // Cargar todas las mediciones .txt de la carpeta docs/ del servidor
 // docsBtn.addEventListener('click', loadFromDocs);

  // Restablecer el zoom/paneo al rango original
  resetZoomBtn.addEventListener('click', () => {
    const activeChart = activeTab === 'wbgt' ? wbgtChart : chart;
    if (activeChart && typeof activeChart.resetZoom === 'function') {
      activeChart.resetZoom();
      resetZoomBtn.disabled = true;
    }
  });

  async function loadFromDocs() {
    try {
      const resp = await fetch('/api/archivos');
      if (!resp.ok) throw new Error('El servidor no responde. Ejecutá `node server.js` y abrí http://localhost:3000');
      const { files } = await resp.json();
      if (!files.length) { alert('No hay archivos .txt en docs/'); return; }

      const nuevos = await Promise.all(files.map(async (nombre) => {
        const r = await fetch('/api/archivo?nombre=' + encodeURIComponent(nombre));
        if (!r.ok) return null;
        const texto = await r.text();
        try {
          const rows = parseTxt(texto);
          return { id: Date.now() + Math.random(), name: nombre, rows };
        } catch (err) {
          console.warn('No se pudo parsear:', nombre, err.message);
          return null;
        }
      }));

      const validos = nuevos.filter(Boolean);
      if (!validos.length) { alert('Ningún archivo de docs/ se pudo parsear.'); return; }
      state.files = state.files.concat(validos);
      clearReport();
      render();
      updateWbgtSelector();
      renderWbgtChart();
    } catch (err) {
      alert(err.message);
    }
  }
  clearBtn.addEventListener('click', () => {
    if (!confirm('¿Borrar todas las mediciones y empezar de cero?')) return;
    state.files = [];
    selectedWbgtFile = null;
    clearReport();
    render();
    renderWbgtChart();
  });

  // ---------- Tabs ----------
  tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;
      if (tab === activeTab) return;
      activeTab = tab;
      tabButtons.forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
      psicrometricaSection.style.display = tab === 'psicrometrica' ? '' : 'none';
      wbgtSection.style.display = tab === 'wbgt' ? '' : 'none';
      informeSection.style.display = tab === 'informe' ? '' : 'none';
      // Small timeout to ensure the section is laid out before rendering
      setTimeout(() => {
        if (tab === 'psicrometrica') {
          render();
          if (chart) chart.resize();
        } else if (tab === 'wbgt') {
          renderWbgtChart();
          if (wbgtChart) wbgtChart.resize();
        } else if (tab === 'informe') {
          if (reportPsychroChart) reportPsychroChart.resize();
          if (reportWbgtChart) reportWbgtChart.resize();
        }
      }, 10);
    });
  });

  fileInput.addEventListener('change', () => {
    const files = Array.from(fileInput.files);
    fileInput.value = '';
    files.forEach(readFile);
  });

  // WBGT file selector
  wbgtFileSelect.addEventListener('change', () => {
    const val = wbgtFileSelect.value;
    selectedWbgtFile = val ? state.files.find(f => f.id.toString() === val) || null : null;
    renderSidebar();
    renderWbgtChart();
  });

  generateReportBtn.addEventListener('click', generateReport);

  // Arrastrar y soltar archivos sobre las zonas de gráfico
  const dropZones = document.querySelectorAll('.chart-section, .wbgt-container');
  dropZones.forEach(dropZone => {
    ['dragover', 'dragenter'].forEach(ev =>
      dropZone.addEventListener(ev, e => { e.preventDefault(); dropZone.style.background = '#e6f2ff'; })
    );
    ['dragleave', 'drop'].forEach(ev =>
      dropZone.addEventListener(ev, e => { e.preventDefault(); dropZone.style.background = ''; })
    );
    dropZone.addEventListener('drop', e => {
      if (e.dataTransfer.files) Array.from(e.dataTransfer.files).forEach(readFile);
    });
  });

  // ---------- Lectura y parseo ----------
  function readFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const rows = parseTxt(reader.result);
        state.files.push({ id: Date.now() + Math.random(), name: file.name, rows });
        clearReport();
        render();
        renderWbgtChart();
      } catch (err) {
        alert('Error al leer "' + file.name + '":\n' + err.message);
      }
    };
    reader.readAsText(file);
  }

  function parseTxt(content) {
    const lines = content.split(/\r?\n/).map(l => l.trim()).filter(l => l.length);
    if (lines.length < 2) throw new Error('el archivo no contiene datos.');

    // Los encabezados pueden estar separados por tabs o espacios múltiples
    const headers = lines[0].split(/\s+/).map(h => h.trim().toLowerCase());
    const idx = {
      tbs: headers.findIndex(h => h.includes('tbs')),
      hr: headers.findIndex(h => h.includes('hr%') || h.includes('hr')),
      hora: headers.findIndex(h => h.includes('hora') || h.includes('time')),
      wbgtI: headers.findIndex(h => h.includes('wbgt') && h.includes('i')),
      wbgtE: headers.findIndex(h => h.includes('wbgt') && h.includes('e'))
    };
    if (idx.tbs < 0) throw new Error('columna TBS no encontrada.');
    if (idx.hr < 0) throw new Error('columna HR% no encontrada.');

    const rows = [];
    for (let i = 1; i < lines.length; i++) {
      const parts = lines[i].split(/\s+/).map(p => p.trim());
      const tbs = parseFloat(parts[idx.tbs]);
      const relHum = parseFloat(parts[idx.hr]) / 100;
      const hora = idx.hora >= 0 ? parts[idx.hora] : '';
      const wbgtI = idx.wbgtI >= 0 ? parseFloat(parts[idx.wbgtI]) : NaN;
      const wbgtE = idx.wbgtE >= 0 ? parseFloat(parts[idx.wbgtE]) : NaN;
      if (isNaN(tbs) || isNaN(relHum)) continue;
      if (relHum < 0 || relHum > 1) continue;

      // Se ignora la columna Patm: presión fija P para todos los puntos
      const w = psychrolib.GetHumRatioFromRelHum(tbs, relHum, P);
      const h = psychrolib.GetMoistAirEnthalpy(tbs, w) / 1000; // kJ/kg
      rows.push({ tbs, relHum, hora, w, h, wbgtI, wbgtE });
    }
    if (!rows.length) throw new Error('no se pudieron parsear datos numéricos.');

    rows.sort((a, b) => a.hora.localeCompare(b.hora));
    return rows;
  }

  function nextColor() {
    return PALETTE[colorIndex++ % PALETTE.length];
  }

  function timeToMinutes(hora, fallbackIndex = 0) {
    const match = String(hora || '').match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (!match) return fallbackIndex * 5;
    return Number(match[1]) * 60 + Number(match[2]) + Number(match[3] || 0) / 60;
  }

  function formatMinutesAsTime(value) {
    const totalSeconds = Math.round(Number(value) * 60);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    return String(hours).padStart(2, '0') + ':' + String(minutes).padStart(2, '0');
  }

  // ---------- Sidebar ----------
  function renderSidebar() {
    if (!state.files.length) {
      fileList.innerHTML = '<div class="empty">Sin mediciones cargadas.</div>';
      return;
    }
    fileList.innerHTML = '';
    state.files.forEach(f => {
      const row = document.createElement('div');
      row.className = 'file-row';

      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.background = f.color;

      const name = document.createElement('span');
      name.className = 'fname';
      name.textContent = f.name;
      name.title = f.name;
      if (selectedWbgtFile && selectedWbgtFile.id === f.id) {
        name.style.fontWeight = '700';
        name.style.color = '#0f6ecd';
      }

      const count = document.createElement('span');
      count.className = 'fcount';
      count.textContent = f.rows.length + ' puntos';

      const del = document.createElement('button');
      del.className = 'fdel';
      del.textContent = '\u00d7';
      del.title = 'Quitar esta medición';
      del.addEventListener('click', () => {
        state.files = state.files.filter(x => x !== f);
        if (selectedWbgtFile && selectedWbgtFile.id === f.id) selectedWbgtFile = null;
        clearReport();
        render();
        updateWbgtSelector();
        renderWbgtChart();
      });

      row.append(dot, name, count, del);
      fileList.appendChild(row);
    });
  }

  // ---------- WBGT Chart ----------
  function updateWbgtSelector() {
    const prevValue = wbgtFileSelect.value;
    wbgtFileSelect.innerHTML = '';
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Seleccionar archivo...';
    wbgtFileSelect.appendChild(placeholder);

    state.files.forEach(f => {
      const opt = document.createElement('option');
      opt.value = f.id.toString();
      opt.textContent = f.name;
      wbgtFileSelect.appendChild(opt);
    });

    // Restore selection if still valid
    if (prevValue && state.files.some(f => f.id.toString() === prevValue)) {
      wbgtFileSelect.value = prevValue;
    } else if (selectedWbgtFile) {
      const match = state.files.find(f => f.id === selectedWbgtFile.id);
      if (match) {
        wbgtFileSelect.value = match.id.toString();
      } else {
        selectedWbgtFile = null;
      }
    }
  }

  function renderWbgtChart() {
    // Always update the selector
    updateWbgtSelector();

    if (activeTab !== 'wbgt') return;

    // If no file selected, show empty chart
    if (!selectedWbgtFile || !selectedWbgtFile.rows.length) {
      if (wbgtChart) {
        wbgtChart.destroy();
        wbgtChart = null;
      }
      if (wbgtSection) {
        // Clear chart area
        const wrapper = wbgtSection.querySelector('.chart-wrapper');
        wrapper.innerHTML = '<canvas id="wbgtChart"></canvas>';
        // Size the canvas to fill the wrapper
        const canvas = wrapper.querySelector('canvas');
        const rect = wrapper.getBoundingClientRect();
        canvas.width = Math.max(rect.width, 100);
        canvas.height = Math.max(rect.height, 100);
        // Draw "no data" message
        const cctx = canvas.getContext('2d');
        cctx.clearRect(0, 0, canvas.width, canvas.height);
        cctx.fillStyle = '#98a2b3';
        cctx.font = '14px Segoe UI, sans-serif';
        cctx.textAlign = 'center';
        cctx.fillText('Seleccioná un archivo para graficar WBGT', canvas.width / 2, canvas.height / 2);
      }
      return;
    }

    const fileData = selectedWbgtFile.rows.filter(r => !isNaN(r.wbgtI) || !isNaN(r.wbgtE));

    if (!fileData.length) {
      if (wbgtChart) {
        wbgtChart.destroy();
        wbgtChart = null;
      }
      if (wbgtSection) {
        const wrapper = wbgtSection.querySelector('.chart-wrapper');
        wrapper.innerHTML = '<canvas id="wbgtChart"></canvas>';
        const canvas = wrapper.querySelector('canvas');
        const rect = wrapper.getBoundingClientRect();
        canvas.width = Math.max(rect.width, 100);
        canvas.height = Math.max(rect.height, 100);
        const cctx = canvas.getContext('2d');
        cctx.clearRect(0, 0, canvas.width, canvas.height);
        cctx.fillStyle = '#98a2b3';
        cctx.font = '14px Segoe UI, sans-serif';
        cctx.textAlign = 'center';
        cctx.fillText('El archivo seleccionado no contiene datos de WBGT', canvas.width / 2, canvas.height / 2);
      }
      return;
    }

    const timeValues = fileData.map((r, index) => timeToMinutes(r.hora, index));
    const xMin = timeValues[0];
    const xMax = timeValues[timeValues.length - 1];
    // Aligned arrays: null for missing values so series align with time labels
    const wbgtIData = fileData.map(r => isNaN(r.wbgtI) ? null : r.wbgtI);
    const wbgtEData = fileData.map(r => isNaN(r.wbgtE) ? null : r.wbgtE);

    const datasets = [];

    if (wbgtIData.some(v => v !== null)) {
      datasets.push({
        label: 'WBGTi (°C)',
        data: wbgtIData.map((value, index) => value === null ? null : { x: timeValues[index], y: value }),
        borderColor: '#e53935',
        backgroundColor: '#e53935',
        borderWidth: 2,
        pointRadius: 3,
        pointHoverRadius: 5,
        spanGaps: false,
        tension: 0.2,
        order: 0
      });
    }

    if (wbgtEData.some(v => v !== null)) {
      datasets.push({
        label: 'WBGTe (°C)',
        data: wbgtEData.map((value, index) => value === null ? null : { x: timeValues[index], y: value }),
        borderColor: '#1e88e5',
        backgroundColor: '#1e88e5',
        borderWidth: 2,
        pointRadius: 3,
        pointHoverRadius: 5,
        spanGaps: false,
        tension: 0.2,
        order: 0
      });
    }

    // Get min/max for y-axis
    let yMin = Infinity, yMax = -Infinity;
    fileData.forEach(r => {
      if (!isNaN(r.wbgtI)) { yMin = Math.min(yMin, r.wbgtI); yMax = Math.max(yMax, r.wbgtI); }
      if (!isNaN(r.wbgtE)) { yMin = Math.min(yMin, r.wbgtE); yMax = Math.max(yMax, r.wbgtE); }
    });
    if (yMin === Infinity) { yMin = 0; yMax = 40; }
    else {
      const pad = Math.max((yMax - yMin) * 0.15, 1);
      yMin = Math.floor(yMin - pad);
      yMax = Math.ceil(yMax + pad);
    }
    // chartjs-plugin-zoom v2 sólo aplica minRange directamente. Para limitar
    // el zoom out se fijan los extremos máximos permitidos del eje vertical.
    const yInitialRange = yMax - yMin;
    const yZoomOutPadding = Math.max((50 - yInitialRange) / 2, 0);
    const yZoomOutMin = yMin - yZoomOutPadding;
    const yZoomOutMax = yMax + yZoomOutPadding;

    const config = {
      type: 'line',
      data: { datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: 'nearest', intersect: true },
        plugins: {
          legend: { display: true, position: 'top' },
          zoom: {
            wheel: { enabled: true, speed: 0.1 },
            pan: {
              enabled: true,
              mode: 'xy',
              modifierKey: 'shift'
            },
            zoom: {
              wheel: { enabled: true },
              pinch: { enabled: true },
              drag: {
                enabled: true,
                backgroundColor: 'rgba(0,0,0,0.15)',
                threshold: 12
              },
              mode: 'xy',
              onZoom: () => { resetZoomBtn.disabled = false; },
              onPan: () => { resetZoomBtn.disabled = false; }
            },
            limits: {
              x: {
                min: xMin,
                max: xMax,
                minRange: 15
              },
              y: {
                min: yZoomOutMin,
                max: yZoomOutMax,
                minRange: 10
              }
            }
          },
          tooltip: {
            callbacks: {
              title: (items) => {
                if (!items.length) return '';
                const idx = items[0].dataIndex;
                return 'Hora: ' + fileData[idx].hora;
              },
              label: (item) => {
                return item.dataset.label + ': ' + item.parsed.y.toFixed(1) + '\u00b0C';
              }
            }
          }
        },
        scales: {
          x: {
            type: 'linear',
            min: xMin,
            max: xMax,
            title: { display: true, text: 'Hora' },
            ticks: {
              maxTicksLimit: 48,
              maxRotation: 45,
              callback: value => formatMinutesAsTime(value)
            }
          },
          y: {
            type: 'linear',
            min: yMin,
            max: yMax,
            title: { display: true, text: 'Temperatura (\u00b0C)' },
            ticks: { callback: v => Number(v).toFixed(1) + '\u00b0C' }
          }
        }
      }
    };

    // Re-obtain canvas context (in case it was recreated)
    const canvas = document.getElementById('wbgtChart');
    if (!canvas) return;
    const chartCtx = canvas.getContext('2d');

    if (wbgtChart) wbgtChart.destroy();
    wbgtChart = new Chart(chartCtx, config);
    resetZoomBtn.disabled = true;
  }

  // ---------- Render principal ----------
  function render() {
    const hasData = state.files.some(f => f.rows.length > 0);

    // Asignar colores estables a cada archivo
    colorIndex = 0;
    state.files.forEach(f => (f.color = nextColor()));

    renderSidebar();
    clearBtn.disabled = !hasData;

    // Rango del gráfico
    let xMin, xMax, yMax;
    if (hasData) {
      let tMin = Infinity, tMax = -Infinity, wMax = 0;
      state.files.forEach(f => f.rows.forEach(r => {
        tMin = Math.min(tMin, r.tbs);
        tMax = Math.max(tMax, r.tbs);
        wMax = Math.max(wMax, r.w);
      }));
      xMin = Math.floor(tMin - 3);
      xMax = Math.ceil(tMax + 3);
      yMax = Math.max(wMax * 1.25, psychrolib.GetSatHumRatio(xMax, P));
      yMax = Math.ceil(yMax * 2000) / 2000;
    } else {
      xMin = 0; xMax = 50; yMax = 0.03;
    }

    const datasets = [];

    // La carta de referencia se dibuja SIEMPRE en el rango completo
    // (ZOOM_X_MIN..ZOOM_X_MAX), aunque la vista inicial se ajuste al
    // rango de los datos cargados. Así, al hacer zoom out aparece la
    // carta completa sin recortes.

    // Curva de saturación (RH 100%)
    const sat = linePoints(ZOOM_X_MIN, ZOOM_X_MAX, T => psychrolib.GetSatHumRatio(T, P), 0.25);
    datasets.push({
      label: 'Saturación (RH 100%)',
      data: sat,
      showLine: true,
      pointRadius: 0,
      borderColor: '#141414',
      borderWidth: 2,
      order: 10
    });

    // Líneas de humedad relativa 10-90%
    [10, 20, 30, 40, 50, 60, 70, 80, 90].forEach(rh => {
      const data = linePoints(ZOOM_X_MIN, ZOOM_X_MAX, T => psychrolib.GetHumRatioFromRelHum(T, rh / 100, P), 0.5);
      datasets.push({
        label: 'RH ' + rh + '%',
        data,
        showLine: true,
        pointRadius: 0,
        borderColor: '#9aa5b5',
        borderDash: [4, 4],
        borderWidth: 1,
        order: 11
      });
    });

    // Líneas de bulbo húmedo
    for (let tw = Math.ceil(ZOOM_X_MIN / 2) * 2; tw <= ZOOM_X_MAX; tw += 2) {
      const data = [];
      for (let T = tw; T <= ZOOM_X_MAX + 0.001; T += 0.25) {
        try {
          data.push({ x: T, y: psychrolib.GetHumRatioFromTWetBulb(T, tw, P) });
        } catch (e) { break; }
      }
      datasets.push({
        label: 'WB ' + tw + '\u00b0C',
        data,
        showLine: true,
        pointRadius: 0,
        borderColor: 'rgba(33,150,243,0.55)',
        borderDash: [3, 3],
        borderWidth: 1,
        order: 11
      });
    }

    // Líneas de entalpía (kJ/kg)
    for (let h = 0; h <= 130; h += 10) {
      const data = [];
      for (let T = -5; T <= ZOOM_X_MAX + 0.001; T += 0.25) {
        const W = (h - 1.006 * T) / (2501 + 1.86 * T); // despeje de GetMoistAirEnthalpy / 1000
        if (W <= 0) continue;
        if (W > psychrolib.GetSatHumRatio(T, P)) break;
        if (T < ZOOM_X_MIN) continue;
        data.push({ x: T, y: W });
      }
      if (data.length > 1) {
        datasets.push({
          label: 'h ' + h + ' kJ/kg',
          data,
          showLine: true,
          pointRadius: 0,
          borderColor: 'rgba(46,125,50,0.5)',
          borderDash: [2, 3],
          borderWidth: 1,
          order: 11
        });
      }
    }

    // Mediciones (superpuestas, una serie por archivo)
    state.files.forEach(f => {
      datasets.push({
        label: f.name,
        data: f.rows.map(r => ({ x: r.tbs, y: r.w })),
        showLine: false,
        spanGaps: true,
        borderColor: f.color,
        backgroundColor: f.color,
        borderWidth: 1.5,
        pointRadius: 2.5,
        pointHoverRadius: 5,
        order: 0,
        _file: f
      });
    });

    if (activeTab !== 'psicrometrica') return; // No rebuild hidden chart
    buildChart(datasets, xMin, xMax, yMax);
  }

  function linePoints(t0, t1, fn, step) {
    const pts = [];
    for (let T = t0; T <= t1 + 0.001; T += step) {
      try {
        pts.push({ x: T, y: fn(T) });
      } catch (e) {
        break;
      }
    }
    return pts;
  }

  // ---------- Chart.js ----------
  function buildChart(datasets, xMin, xMax, yMax) {
    const config = {
      type: 'scatter',
      data: { datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: 'nearest', intersect: true },
        plugins: {
          legend: { display: false },
          zoom: {
            wheel: { enabled: true, speed: 0.1 },
            pan: {
              enabled: true,
              mode: 'xy',
              modifierKey: 'shift'
            },
            zoom: {
              wheel: { enabled: true },
              pinch: { enabled: true },
              drag: {
                enabled: true,
                backgroundColor: 'rgba(0,0,0,0.15)',
                threshold: 12
              },
              mode: 'xy',
              onZoom: () => { resetZoomBtn.disabled = false; },
              onPan: () => { resetZoomBtn.disabled = false; }
            },
            limits: {
              x: {
                min: ZOOM_X_MIN,
                max: ZOOM_X_MAX,
                minRange: 2
              },
              y: {
                min: ZOOM_Y_MIN,
                max: ZOOM_Y_MAX,
                minRange: 0.001
              }
            }
          },
          tooltip: {
            callbacks: {
              label: (item) => {
                const ds = item.dataset;
                if (ds._file) {
                  const r = ds._file.rows[item.dataIndex];
                  if (!r) return ds.label;
                  return ds.label + ': ' +
                    r.tbs.toFixed(2) + '\u00b0C TBS \u00b7 ' +
                    (r.w * 1000).toFixed(2) + ' g/kg \u00b7 ' +
                    (r.relHum * 100).toFixed(1) + '% RH \u00b7 ' +
                    r.h.toFixed(1) + ' kJ/kg' +
                    (r.hora ? ' \u00b7 ' + r.hora : '');
                }
                const p = item.parsed;
                return ds.label + ': ' + p.x.toFixed(1) + '\u00b0C \u00b7 ' +
                  (p.y * 1000).toFixed(2) + ' g/kg';
              }
            }
          }
        },
        scales: {
          x: {
            type: 'linear',
            min: xMin,
            max: xMax,
            title: { display: true, text: 'Temperatura de bulbo seco (\u00b0C)' },
            ticks: { callback: v => v + '\u00b0' }
          },
          y: {
            type: 'linear',
            min: 0,
            max: yMax,
            title: { display: true, text: 'Humedad absoluta W (kg/kg)' },
            ticks: { callback: v => (v * 1000).toFixed(0) + ' g/kg' }
          }
        }
      }
    };

    if (chart) chart.destroy();
    chart = new Chart(ctx, config);
    resetZoomBtn.disabled = true;
  }

  // ---------- Informe ----------
  // La prioridad sigue el orden operativo del documento de estrategias para que
  // cada medición se asigne a una única zona, aun cuando los polígonos se solapen.
  const REPORT_ZONES = [
    { id: 'confort', nombre: 'Confort', zona: 'confort', interpretacion: 'El punto se encuentra dentro de un rango aceptable de temperatura y humedad.', accion: 'Mantener modo libre, monitorear las condiciones y evitar sistemas activos innecesarios.' },
    { id: 'aireAcondicionado', nombre: 'Refrigeración convencional', zona: 'refrigeracion', interpretacion: 'Las condiciones son demasiado cálidas o húmedas para resolver el confort únicamente con estrategias pasivas.', accion: 'Reducir primero las ganancias solares, infiltraciones y cargas internas; considerar refrigeración eficiente con control de humedad.' },
    { id: 'calefaccionArtificial', nombre: 'Calefacción convencional', zona: 'calefaccion', interpretacion: 'Las condiciones son demasiado frías para que las estrategias pasivas garanticen confort.', accion: 'Mejorar envolvente, hermeticidad y aislamiento antes de dimensionar calefacción eficiente y zonificada.' },
    { id: 'evaporacion', nombre: 'Enfriamiento evaporativo', zona: 'evaporacion', interpretacion: 'Condiciones cálidas y secas donde la diferencia entre temperatura de bulbo seco y temperatura de bulbo húmedo permite enfriar por evaporación.', accion: 'Verificar la viabilidad por bulbo húmedo; evaluar enfriamiento evaporativo y mantener el sistema de agua.' },
    { id: 'ventilacion', nombre: 'Ventilación natural', zona: 'ventilacion', interpretacion: 'Las condiciones son cálidas pero potencialmente aceptables si se aumenta la velocidad del aire o se renueva el aire interior.', accion: 'Favorecer ventilación cruzada o por efecto chimenea; considerar ventiladores de techo y ventilación nocturna.' },
    { id: 'enfriamientoAltaInercia', nombre: 'Masa térmica / inercia térmica', zona: 'inercia', interpretacion: 'La masa térmica puede ayudar a estabilizar temperaturas interiores, almacenando calor durante el día y liberándolo de noche, o almacenando fresco nocturno para el día.', accion: 'Analizar el ciclo diario e incorporar masa térmica combinada con ventilación nocturna cuando sea favorable.' },
    { id: 'solarAltaInercia', nombre: 'Calefacción solar — alta inercia térmica', zona: 'inercia', interpretacion: 'La masa térmica puede ayudar a estabilizar temperaturas interiores, almacenando calor durante el día y liberándolo de noche, o almacenando fresco nocturno para el día.', accion: 'Analizar el ciclo diario e incorporar masa térmica combinada con ganancia solar o ventilación nocturna cuando sea favorable.' },
    { id: 'solarPasiva', nombre: 'Calefacción pasiva / ganancia solar', zona: 'solar', interpretacion: 'Las condiciones son frías, pero existe potencial para alcanzar el confort mediante ganancias solares, ganancias internas o mejoras en la envolvente.', accion: 'Optimizar captación solar, protecciones nocturnas, aislamiento y ganancias internas.' },
    { id: 'humidificacion', nombre: 'Humidificación', zona: 'humidificacion', interpretacion: 'El aire está demasiado seco, lo que puede producir disconfort respiratorio, sequedad de piel, electricidad estática o sensación térmica inadecuada.', accion: 'Controlar la baja humedad; ajustar infiltraciones o ventilación y aplicar humidificación controlada sin riesgo de condensación.' }
  ];

  function escapeHtml(value) {
    return String(value).replace(/[&<>'"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[c]);
  }

  function isInsidePolygon(point, polygon) {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const a = polygon[i], b = polygon[j];
      const intersects = ((a.y > point.y) !== (b.y > point.y)) &&
        (point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x);
      if (intersects) inside = !inside;
    }
    return inside;
  }

  function classifyReportPoint(row) {
    const point = { x: row.tbs, y: row.w };
    for (const definition of REPORT_ZONES) {
      const polygon = ZONAS_GIVONI.find(z => z.id === definition.id);
      if (polygon && isInsidePolygon(point, polygon.puntos)) return definition.id;
    }
    return 'fuera';
  }

  function importanceLevel(percent) {
    if (percent === 0) return 'Sin presencia';
    if (percent < 5) return 'Anecdótico';
    if (percent < 15) return 'Secundario';
    if (percent < 30) return 'Prioritario';
    if (percent < 50) return 'Dominante';
    return 'Mayoritario';
  }

  function recommendationFor(definition, percent) {
    if (percent < 5) return 'Presencia puntual: no justifica una estrategia principal. ' + definition.accion;
    if (percent <= 30) return 'Presencia recurrente: conviene incorporar medidas de bajo costo y control. ' + definition.accion;
    return 'Estrategia principal por su alta presencia temporal. ' + definition.accion;
  }

  function clearReport() {
    if (reportPsychroChart) { reportPsychroChart.destroy(); reportPsychroChart = null; }
    if (reportWbgtChart) { reportWbgtChart.destroy(); reportWbgtChart = null; }
    reportContent.hidden = true;
    reportContent.innerHTML = '';
    reportPlaceholder.hidden = false;
    generateReportBtn.disabled = !state.files.some(f => f.rows.length);
  }

  function getCurrentPsychroImage() {
    // Se utiliza la misma construcción de carta, polígonos y series que la pestaña principal.
    const previousTab = activeTab;
    const previousPsychroDisplay = psicrometricaSection.style.display;
    const previousReportDisplay = informeSection.style.display;
    psicrometricaSection.style.display = '';
    informeSection.style.display = 'none';
    activeTab = 'psicrometrica';
    render();
    if (chart) chart.resize();
    const image = chart ? chart.toBase64Image() : '';
    activeTab = previousTab;
    psicrometricaSection.style.display = previousPsychroDisplay;
    informeSection.style.display = previousReportDisplay;
    return image;
  }

  function buildReportWbgtChart() {
    const canvas = document.getElementById('reportWbgtChart');
    if (!canvas) return;
    const datasets = [];
    let hasValues = false;
    state.files.forEach(file => {
      const rows = file.rows.filter(r => !isNaN(r.wbgtI) || !isNaN(r.wbgtE));
      if (!rows.length) return;
      const labels = rows.map(r => (file.name + ' · ' + (r.hora || 'sin hora')));
      const interior = rows.map(r => isNaN(r.wbgtI) ? null : { x: file.name + ' · ' + (r.hora || 'sin hora'), y: r.wbgtI });
      const exterior = rows.map(r => isNaN(r.wbgtE) ? null : { x: file.name + ' · ' + (r.hora || 'sin hora'), y: r.wbgtE });
      if (interior.some(Boolean)) { datasets.push({ label: file.name + ' — WBGTi', data: interior, borderColor: file.color, backgroundColor: file.color, borderWidth: 2, pointRadius: 2, tension: .2, spanGaps: false }); hasValues = true; }
      if (exterior.some(Boolean)) { datasets.push({ label: file.name + ' — WBGTe', data: exterior, borderColor: file.color, backgroundColor: file.color, borderDash: [5, 3], borderWidth: 2, pointRadius: 2, tension: .2, spanGaps: false }); hasValues = true; }
    });
    if (!hasValues) {
      const parent = canvas.parentElement;
      parent.innerHTML = '<p class="report-meta">No hay índices WBGT disponibles en las mediciones cargadas.</p>';
      return;
    }
    reportWbgtChart = new Chart(canvas.getContext('2d'), {
      type: 'line', data: { datasets }, options: {
        responsive: true, maintainAspectRatio: false, animation: false,
        plugins: { legend: { display: true, position: 'top', labels: { boxWidth: 12 } }, tooltip: { callbacks: { label: item => item.dataset.label + ': ' + item.parsed.y.toFixed(2) + ' °C' } } },
        scales: { x: { type: 'category', title: { display: true, text: 'Archivo · hora' }, ticks: { maxTicksLimit: 10, maxRotation: 45 } }, y: { title: { display: true, text: 'WBGT (°C)' }, ticks: { callback: value => value + '°C' } } }
      }
    });
  }

  function exportReportPdf() {
    const report = reportContent.querySelector('.report-document');
    if (!report) return;

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('No se pudo abrir la vista de exportación. Permití las ventanas emergentes e intentá nuevamente.');
      return;
    }

    const printableReport = report.cloneNode(true);
    printableReport.querySelector('#regenerateReportBtn')?.remove();
    printableReport.querySelector('.report-actions')?.remove();

    const originalCanvases = report.querySelectorAll('canvas');
    const printableCanvases = printableReport.querySelectorAll('canvas');
    printableCanvases.forEach((canvas, index) => {
      const source = originalCanvases[index];
      if (!source) return;
      const image = document.createElement('img');
      image.className = 'report-print-chart';
      image.alt = canvas.previousElementSibling?.textContent || 'Gráfico del informe';
      image.src = source.toDataURL('image/png');
      canvas.replaceWith(image);
    });

    const printStyles = `
      @page { size: A4; margin: 14mm; }
      * { box-sizing: border-box; }
      body { margin: 0; color: #253244; font-family: "Segoe UI", Arial, sans-serif; font-size: 10pt; }
      .report-document { max-width: none; }
      .report-document h2 { margin: 0 0 6px; color: #0f2a43; font-size: 19pt; }
      .report-document h3 { margin: 22px 0 8px; color: #0f2a43; font-size: 13pt; break-after: avoid-page; }
      .report-document h4 { color: #0f2a43; }
      .report-meta, .report-document p { line-height: 1.5; }
      .report-meta { color: #5b6675; font-size: 8.5pt; }
      .report-grid { display: block; margin-top: 14px; }
      .report-chart { height: auto; margin: 0 0 14px; padding: 10px; border: 1px solid #dde3ea; border-radius: 6px; break-inside: avoid; }
      .report-chart h3 { margin: 0 0 8px; font-size: 10pt; }
      .report-chart img, .report-print-chart { display: block; width: 100%; height: auto; max-height: 165mm; object-fit: contain; }
      .report-table-wrap { overflow: visible; border: 1px solid #dde3ea; border-radius: 6px; }
      .report-table { width: 100%; border-collapse: collapse; font-size: 8.5pt; }
      .report-table th, .report-table td { padding: 7px 8px; border-bottom: 1px solid #edf0f4; text-align: left; vertical-align: top; }
      .report-table th { background: #f4f7fa; color: #3d4656; }
      .report-table thead { display: table-header-group; }
      .report-table tr { break-inside: avoid; }
      .report-interpretations { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
      .report-interpretation { padding: 10px; border: 1px solid #dde3ea; border-left: 4px solid #0f6ecd; border-radius: 6px; break-inside: avoid; }
      .report-interpretation h4 { margin: 0 0 5px; font-size: 10pt; }
      .report-interpretation p { margin: 0; font-size: 8.5pt; }
      .report-recommendations { padding-left: 18px; line-height: 1.5; }
      .report-recommendations li { margin: 6px 0; }
    `;

    printWindow.onload = () => {
      printWindow.focus();
      printWindow.print();
    };
    printWindow.document.write('<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Informe de condiciones psicrométricas</title><style>' + printStyles + '</style></head><body>' + printableReport.outerHTML + '</body></html>');
    printWindow.document.close();
  }

  function generateReport() {
    const rows = state.files.flatMap(file => file.rows.map(row => ({ file, row })));
    if (!rows.length) { alert('Cargá al menos una medición antes de generar el informe.'); return; }
    const definitions = REPORT_ZONES.map(d => ({ ...d, count: 0 }));
    const byId = Object.fromEntries(definitions.map(d => [d.id, d]));
    let outside = 0;
    rows.forEach(({ row }) => {
      const id = classifyReportPoint(row);
      if (id === 'fuera') outside++;
      else byId[id].count++;
    });
    const total = rows.length;
    const tableRows = definitions.map(d => {
      const percent = d.count * 100 / total;
      return '<tr><td>' + escapeHtml(d.nombre) + '</td><td>' + d.count + '</td><td>' + (d.count / 12).toFixed(1) + '</td><td>' + percent.toFixed(1) + '%</td><td>' + importanceLevel(percent) + '</td></tr>';
    }).join('') + '<tr><td>Fuera de las zonas definidas</td><td>' + outside + '</td><td>' + (outside / 12).toFixed(1) + '</td><td>' + (outside * 100 / total).toFixed(1) + '%</td><td>' + importanceLevel(outside * 100 / total) + '</td></tr>';
    const interpretationCards = definitions.filter(d => d.count > 0).map(d => {
      const percent = d.count * 100 / total;
      return '<section class="report-interpretation"><h4>' + escapeHtml(d.nombre) + '</h4><span class="report-meta">' + d.count + ' punto(s) · ' + (d.count / 12).toFixed(1) + ' h · ' + percent.toFixed(1) + '% · ' + importanceLevel(percent) + '</span><p><strong>Interpretación:</strong> ' + escapeHtml(d.interpretacion) + '</p></section>';
    }).join('');
    const interpretationsSection = interpretationCards ? '<h3>Interpretación por zona</h3><div class="report-interpretations">' + interpretationCards + '</div>' : '';
    const sorted = definitions.filter(d => d.count).sort((a, b) => b.count - a.count);
    const comfort = byId.confort.count * 100 / total;
    const conventional = (byId.aireAcondicionado.count + byId.calefaccionArtificial.count) * 100 / total;
    const recommendations = [];
    if (comfort >= 80) recommendations.push('El ' + comfort.toFixed(1) + '% de los puntos está en confort: el funcionamiento puede ser predominantemente pasivo; mantener monitoreo y no sobredimensionar sistemas activos.');
    else if (comfort >= 60) recommendations.push('El confort alcanza ' + comfort.toFixed(1) + '%: el desempeño es bueno, con períodos de disconfort. Mejorar las estrategias asociadas a las zonas más frecuentes.');
    else if (comfort >= 40) recommendations.push('El confort alcanza ' + comfort.toFixed(1) + '%: el desempeño es mixto y conviene evaluar un apoyo híbrido según las zonas dominantes.');
    else recommendations.push('El confort alcanza ' + comfort.toFixed(1) + '%: el confort pasivo es bajo; se requiere aplicar las estrategias correctivas dominantes y evaluar acondicionamiento activo eficiente.');
    if (conventional > 20) recommendations.push('Las zonas convencionales suman ' + conventional.toFixed(1) + '%: el documento indica probable necesidad de acondicionamiento activo, reduciendo demanda antes de dimensionar equipos.');
    sorted.slice(0, 4).forEach(d => recommendations.push('<strong>' + escapeHtml(d.nombre) + ' (' + (d.count * 100 / total).toFixed(1) + '%):</strong> ' + escapeHtml(recommendationFor(d, d.count * 100 / total))));
    if (outside) recommendations.push(outside + ' punto(s) (' + (outside * 100 / total).toFixed(1) + '%) quedan fuera de los polígonos definidos; requieren revisión específica y no se asignan a una estrategia no definida.');

    const psychroImage = getCurrentPsychroImage();
    reportContent.innerHTML = '<article class="report-document"><div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><h2>Informe de condiciones psicrométricas</h2><button id="regenerateReportBtn" type="button">Generar informe nuevamente</button></div><p class="report-meta">Generado el ' + new Date().toLocaleString('es-AR') + ' · ' + state.files.length + ' archivo(s) · ' + total + ' punto(s). Las horas equivalentes se calculan a razón de 5 minutos por punto, según la guía de estrategias.</p><div class="report-grid"><div class="report-chart"><h3>Carta psicrométrica y mediciones actuales</h3><img alt="Carta psicrométrica con mediciones" src="' + psychroImage + '" style="width:100%;height:calc(100% - 28px);object-fit:contain"></div><div class="report-chart"><h3>Índices WBGT a lo largo del tiempo</h3><canvas id="reportWbgtChart"></canvas></div></div><h3>Distribución de los puntos</h3><div class="report-table-wrap"><table class="report-table"><thead><tr><th>Zona</th><th>Puntos</th><th>Horas equivalentes</th><th>Porcentaje</th><th>Nivel</th></tr></thead><tbody>' + tableRows + '</tbody></table></div>' + interpretationsSection + '<h3>Situación medida</h3><p>Se clasificaron ' + total + ' puntos válidos con los polígonos activos de la carta y la prioridad operativa del documento: confort, refrigeración convencional, calefacción convencional, enfriamiento evaporativo, ventilación, masa térmica, ganancia solar y humidificación. ' + (sorted.length ? 'La mayor presencia corresponde a <strong>' + escapeHtml(sorted[0].nombre) + '</strong> (' + (sorted[0].count * 100 / total).toFixed(1) + '%).' : 'No se encontraron puntos dentro de zonas definidas.') + '</p><h3>Conclusiones y recomendaciones</h3><ul class="report-recommendations">' + recommendations.map(r => '<li>' + r + '</li>').join('') + '</ul><div class="report-actions"><button id="exportReportPdfBtn" class="report-export-btn" type="button">Exportar informe</button></div></article>';
    reportPlaceholder.hidden = true;
    reportContent.hidden = false;
    document.getElementById('regenerateReportBtn').addEventListener('click', generateReport);
    document.getElementById('exportReportPdfBtn').addEventListener('click', exportReportPdf);
    buildReportWbgtChart();
  }

  // Carga inicial
  render();
  renderWbgtChart();
  clearReport();
})();
