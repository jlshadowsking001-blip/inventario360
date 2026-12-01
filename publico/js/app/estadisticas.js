/**
 * Paleta fija para replicar los colores del mockup compartido.
 */
const STATS_COLOR_SWATCH = ['#3e4395', '#ffdc55', '#7cb5ff', '#6fd4e9', '#292746', '#a8c9ec'];
const buildStatsPalette = (len) => Array.from({ length: len }, (_, i) => STATS_COLOR_SWATCH[i % STATS_COLOR_SWATCH.length]);
const pieSegmentLabelsPlugin = {
    id: 'statsPieSegmentLabels',
    afterDatasetDraw(chart, args) {
        const dataset = chart.data.datasets[args.index];
        const arcs = chart.getDatasetMeta(args.index).data;
        const total = dataset.data.reduce((sum, value) => sum + (Number(value) || 0), 0);
        if (!total) return;

        const { ctx } = chart;
        ctx.save();
        ctx.font = `600 ${Math.max(8, Math.min(11, chart.width / 38))}px Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        arcs.forEach((arc, index) => {
            const value = Number(dataset.data[index]) || 0;
            if (!value || value / total < 0.035) return;

            const angleSpan = arc.endAngle - arc.startAngle;
            const angle = (arc.startAngle + arc.endAngle) / 2;
            const radius = arc.innerRadius + (arc.outerRadius - arc.innerRadius) * 0.68;
            const chordWidth = 2 * radius * Math.sin(Math.min(angleSpan, Math.PI) / 2);
            const maxCharacters = Math.floor(chordWidth / 6);
            if (maxCharacters < 4) return;
            const x = arc.x + Math.cos(angle) * radius;
            const y = arc.y + Math.sin(angle) * radius;
            const label = String(chart.data.labels[index] || '');
            const text = label.length > maxCharacters
                ? `${label.slice(0, maxCharacters - 1)}…`
                : label;
            ctx.lineWidth = 3;
            ctx.lineJoin = 'round';
            ctx.strokeStyle = 'rgba(255,255,255,0.9)';
            ctx.strokeText(text, x, y);
            ctx.fillStyle = '#292746';
            ctx.fillText(text, x, y);
        });

        ctx.restore();
    }
};
window.statsPieSegmentLabelsPlugin = pieSegmentLabelsPlugin;

/**
 * Agrupa los datos por periodo (día, semana, mes, año) y acumula totales.
 */
function aggregatePeriodos(resumen = []) {
    const map = new Map();
    resumen.forEach(row => {
        if (!row) return;
        const key = row.periodo || '—';
        if (!map.has(key)) {
            map.set(key, {
                periodo: key,
                total_unidades: 0,
                total_monto: 0,
                total_costo: 0
            });
        }
        const bucket = map.get(key);
        bucket.total_unidades += Number(row.total_unidades) || 0;
        bucket.total_monto += Number(row.total_monto) || 0;
        bucket.total_costo += Number(row.total_costo) || 0;
    });
    return Array.from(map.values()).sort((a, b) => a.periodo.localeCompare(b.periodo));
}

/**
 * Agrupa los datos por producto y acumula totales.
 */
function aggregateProductos(resumen = []) {
    const map = new Map();
    resumen.forEach(row => {
        if (!row) return;
        const key = row.id || row.producto_id || row.nombre || '—';
        if (!map.has(key)) {
            map.set(key, {
                id: key,
                nombre: row.nombre || `Producto ${key}`,
                total_unidades: 0,
                total_monto: 0,
                total_costo: 0
            });
        }
        const bucket = map.get(key);
        bucket.total_unidades += Number(row.total_unidades) || 0;
        bucket.total_monto += Number(row.total_monto) || 0;
        bucket.total_costo += Number(row.total_costo) || 0;
    });
    return Array.from(map.values()).sort((a, b) => (b.total_monto || 0) - (a.total_monto || 0));
}

// Función que adapta la etiqueta del periodo a un formato abreviado según el rango seleccionado.
function formatPeriodoLabel(raw = '', rango = 'dia') {
    if (!raw) return '—';
    if (rango === 'dia' && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        const [year, month, day] = raw.split('-');
        return `${day}/${month}`;
    }
    if (rango === 'semana' && /^\d{4}-W\d{2}$/.test(raw)) {
        const [yearPart, weekPart] = raw.split('-W');
        return `Sem ${weekPart} ${yearPart}`;
    }
    if (rango === 'mes' && /^\d{4}-\d{2}$/.test(raw)) {
        const [year, month] = raw.split('-');
        return `${month}/${year}`;
    }
    return raw;
}

/**
 * Establece fecha y rango por defecto al cargar el módulo.
 */
window.ensureEstadisticasFiltros = function ensureEstadisticasFiltros() {
    const fechaInput = document.getElementById('fechaBaseEstadisticas');
    const rangoSelect = document.getElementById('rangoTiempoEstadisticas');
    const hoy = new Date().toISOString().slice(0, 10);
    if (fechaInput && !fechaInput.value) fechaInput.value = hoy;
    if (rangoSelect && !rangoSelect.value) rangoSelect.value = 'dia';
};

/**
 * Carga los datos desde el backend y actualiza:
 * - Indicadores agregados por periodo y producto
 * - Totales rápidos
 * - Gráficos de barras y pastel
 */
window.filtrarEstadisticas = async function filtrarEstadisticas() {
    window.ensureEstadisticasFiltros();
    const fechaBase = document.getElementById('fechaBaseEstadisticas')?.value;
    const rango = document.getElementById('rangoTiempoEstadisticas')?.value || 'dia';
    if (!fechaBase) return showToast('Selecciona una fecha base', 'error');

    try {
        const usuario_id = getUsuarioId();
        if (!usuario_id) throw new Error('Usuario no identificado');
        const params = new URLSearchParams({ rango, fechaBase, usuario_id: String(usuario_id) });
        const res = await fetch(`/estadisticas?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) return showToast(data.error || 'Error cargando estadísticas', 'error');

        const resumen = data.resumen || [];
        let periodos = data.periodos || [];
        let productos = data.productos || [];

        if (!periodos.length && resumen.length) {
            periodos = aggregatePeriodos(resumen);
        }
        if (!productos.length && resumen.length) {
            productos = aggregateProductos(resumen);
        }

        // --- Rendimiento agregado por producto ---
        const tbody = document.getElementById('tablaEstadisticasBody');
        tbody.innerHTML = '';
        const totalIngresosProductos = productos.reduce((total, producto) => total + (Number(producto.total_monto) || 0), 0);
        if (!productos.length) {
            const tr = document.createElement('tr');
            const cell = document.createElement('td');
            cell.className = 'stats-empty';
            cell.colSpan = 7;
            cell.textContent = 'No hay ventas en el periodo seleccionado.';
            tr.appendChild(cell);
            tbody.appendChild(tr);
        } else {
            productos.forEach(producto => {
                const unidades = Number(producto.total_unidades) || 0;
                const ingresos = Number(producto.total_monto) || 0;
                const costo = Number(producto.total_costo) || 0;
                const ganancia = ingresos - costo;
                const margen = ingresos ? (ganancia / ingresos) * 100 : 0;
                const precioPromedio = unidades ? ingresos / unidades : 0;
                const participacion = totalIngresosProductos ? (ingresos / totalIngresosProductos) * 100 : 0;
                const tr = document.createElement('tr');
                const values = [
                    ['Producto', producto.nombre || `Producto ${producto.id}`],
                    ['Unidades vendidas', String(unidades)],
                    ['Ingresos', `C$${ingresos.toFixed(2)}`],
                    ['Precio promedio', `C$${precioPromedio.toFixed(2)}`],
                    ['Margen de ganancia', `${margen.toFixed(1)}%`],
                    ['Ganancia', `C$${ganancia.toFixed(2)}`],
                    ['Participación', `${participacion.toFixed(1)}%`]
                ];
                values.forEach(([label, value]) => {
                    const cell = document.createElement('td');
                    cell.dataset.label = label;
                    cell.textContent = value;
                    tr.appendChild(cell);
                });
                tbody.appendChild(tr);
            });
        }

        // --- Totales rápidos en la cabecera del módulo ---
        const totalVentas = periodos.reduce((a, b) => a + (b.total_monto || 0), 0);
        const totalCostos = periodos.reduce((a, b) => a + (b.total_costo || 0), 0);
        const totalUnidades = periodos.reduce((a, b) => a + (b.total_unidades || 0), 0);
        const gananciaTotal = totalVentas - totalCostos;

        document.getElementById('totalVentas').textContent = totalVentas.toFixed(2);
        document.getElementById('costoTotal').textContent = totalCostos.toFixed(2);
        document.getElementById('gananciaTotal').textContent = gananciaTotal.toFixed(2);
        document.getElementById('productosVendidos').textContent = totalUnidades;

            // --- Gráfico de barras: ventas por periodo ---
        const rawLabels = periodos.map(p => p.periodo);
        const labels = rawLabels.map(label => formatPeriodoLabel(label, rango));
        const montosActuales = periodos.map(p => p.total_monto || 0);
        const promedioHistorico = periodos.map((_, i) => {
        const subset = periodos.slice(0, i + 1);
        const total = subset.reduce((acc, p) => acc + (p.total_monto || 0), 0);
        return total / subset.length;
        });

        const safeLabels = labels.length ? labels : ['Sin datos'];
        const safeMontos = montosActuales.length ? montosActuales : [0];
        const safePromedios = promedioHistorico.length ? promedioHistorico : [0];

        const ctxBar = document.getElementById('salesBarChart').getContext('2d');
        if (window.barChart) window.barChart.destroy();
        window.barChart = new Chart(ctxBar, {
        type: 'bar',
        data: {
            labels: safeLabels,
            datasets: [
            {
                label: `Ventas por ${rango}`,
                data: safeMontos,
                backgroundColor: '#3e4395',
                borderRadius: 12,
                borderSkipped: false,
                borderColor: '#3e4395'
            },
            {
                label: 'Promedio acumulado',
                data: safePromedios,
                backgroundColor: '#ffdc55',
                borderRadius: 12,
                borderSkipped: false,
                borderColor: '#ffdc55'
            }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
            legend: { display: false },
            tooltip: {
                backgroundColor: '#292746',
                padding: 10,
                titleFont: { size: 14, family: 'Poppins' },
                bodyFont: { size: 12 }
            }
            },
            scales: {
            x: {
                grid: { display: false },
                ticks: { color: '#4a4171', font: { weight: 600 } }
            },
            y: {
                grid: { color: 'rgba(41,39,70,0.12)', drawBorder: false },
                ticks: { color: '#4a4171' }
            }
            }
        }
        });

        // --- Gráfico de pastel: participación de ingresos por producto ---
        const maxProductosGrafico = window.matchMedia('(max-width: 768px)').matches ? 5 : 8;
        let productosParaGrafico = productos;
        if (productos.length > maxProductosGrafico + 1) {
            const principales = productos.slice(0, maxProductosGrafico);
            const otros = productos.slice(maxProductosGrafico);
            productosParaGrafico = [
                ...principales,
                {
                    nombre: 'Otros productos',
                    total_monto: otros.reduce((total, producto) => total + (Number(producto.total_monto) || 0), 0)
                }
            ];
        }
        const pieLabels = productosParaGrafico.length ? productosParaGrafico.map(p => p.nombre) : ['Sin ventas'];
        const pieData = productosParaGrafico.length ? productosParaGrafico.map(p => Number(p.total_monto) || 0) : [0];
        const piePalette = buildStatsPalette(pieLabels.length || 1);

        const ctxPie = document.getElementById('salesPieChart').getContext('2d');
        if (window.pieChart) window.pieChart.destroy();
        window.pieChart = new Chart(ctxPie, {
            type: 'pie',
            data: {
            labels: pieLabels,
            datasets: [{
                label: 'Participación de ingresos por producto',
                data: pieData,
                backgroundColor: piePalette,
                borderColor: '#fff',
                borderWidth: 2
            }]
            },
            options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                callbacks: {
                    label: function (context) {
                    const label = context.label || '';
                    const value = context.raw || 0;
                    const total = context.dataset.data.reduce((a, b) => a + b, 0);
                    const porcentaje = total ? ((value / total) * 100).toFixed(1) : 0;
                    return `${label}: C$${Number(value).toFixed(2)} (${porcentaje}%)`;
                    }
                }
                }
            }
            },
        plugins: [pieSegmentLabelsPlugin]
        });
    } catch (err) {
        console.error('Error cargando estadísticas:', err);
        showToast('Error al cargar estadísticas', 'error');
    }
};
// Carga automática al iniciar la página
// Callback que dispara la carga inicial de estadísticas una vez preparada la interfaz.
document.addEventListener('DOMContentLoaded', () => {
    try {
        window.ensureEstadisticasFiltros();
        if (!window.__estadisticasAutocargadas) {
            window.__estadisticasAutocargadas = true;
            window.filtrarEstadisticas && window.filtrarEstadisticas();
        }
    } catch (err) {
        console.warn('No se pudieron inicializar los filtros de estadísticas:', err);
    }
});
