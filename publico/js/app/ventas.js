// ===============================
// Lógica de ventas y canasta
// ===============================

window._canasta = window._canasta || [];
window.modoVentaActual = window.modoVentaActual || 'contado';
window._ventasMovimientos = window._ventasMovimientos || [];
window._ventasTabActual = window._ventasTabActual || 'venta';
window._ventaEnCurso = false;
window._ventaPendienteSinRespuesta = false;

function fechaLocalParaInput() {
    const hoy = new Date();
    const mes = String(hoy.getMonth() + 1).padStart(2, '0');
    const dia = String(hoy.getDate()).padStart(2, '0');
    return `${hoy.getFullYear()}-${mes}-${dia}`;
}

const fechaVentaInput = document.getElementById('fechaVenta');
if (fechaVentaInput && !fechaVentaInput.value) {
    fechaVentaInput.value = fechaLocalParaInput();
}

const fechaResumenVentasInput = document.getElementById('ventasFechaResumen');
if (fechaResumenVentasInput) {
    fechaResumenVentasInput.value = fechaLocalParaInput();
    fechaResumenVentasInput.addEventListener('change', () => window.cargarResumenVentas());
}

function monedaVenta(valor) {
    const numero = Number(valor) || 0;
    return typeof window.formatearMoneda === 'function'
        ? window.formatearMoneda(numero)
        : `C$${numero.toFixed(2)}`;
}

function setVistaProcesoVentas(vista = 'selector') {
    const proceso = document.getElementById('ventasProceso');
    const inicio = document.getElementById('ventasInicio');
    if (!proceso || !inicio) return;
    inicio.hidden = true;
    proceso.hidden = false;
    proceso.classList.toggle('is-selector', vista === 'selector');
    proceso.classList.toggle('is-checkout', vista === 'checkout');
}

function obtenerExistenciaDisponible(producto) {
    const yaEnCanasta = window._canasta.find(item => String(item.id) === String(producto.id));
    return Math.max(0, (Number(producto.existencia) || 0) - (Number(yaEnCanasta?.cantidad) || 0));
}

function actualizarCatalogoVentas() {
    if (typeof window.filtrarVentasPorTexto === 'function') {
        window.filtrarVentasPorTexto(window._busquedaVentas || '');
    }
}

function actualizarFooterCarrito() {
    let cantidad = 0;
    let total = 0;
    window._canasta.forEach(item => {
        cantidad += Number(item.cantidad) || 0;
        total += (Number(item.precio) || 0) * (Number(item.cantidad) || 0);
    });
    const cantidadEl = document.getElementById('ventasSeleccionCantidad');
    const totalEl = document.getElementById('ventasSeleccionTotal');
    const boton = document.getElementById('ventasVerCarrito');
    if (cantidadEl) cantidadEl.textContent = String(cantidad);
    if (totalEl) totalEl.textContent = monedaVenta(total);
    if (boton) boton.disabled = cantidad === 0;
}

function renderListaResumenVentas(movimientos) {
    const lista = document.getElementById('ventasResumenLista');
    if (!lista) return;
    lista.replaceChildren();

    const esVenta = window._ventasTabActual === 'venta';
    const items = movimientos.filter(movimiento => esVenta
        ? movimiento.tipo === 'venta'
        : ['egreso', 'gasto', 'ajuste'].includes(movimiento.tipo));

    if (!items.length) {
        const empty = document.createElement('div');
        empty.className = 'ventas-overview-empty';
        const icon = document.createElement('span');
        icon.setAttribute('aria-hidden', 'true');
        icon.textContent = '▤';
        const message = document.createElement('p');
        message.textContent = `No tienes registros de ${esVenta ? 'ventas' : 'egresos'} en esta fecha.`;
        empty.append(icon, message);
        lista.appendChild(empty);
        return;
    }

    items.forEach(movimiento => {
        const item = document.createElement('article');
        item.className = 'ventas-activity-card';

        const icon = document.createElement('span');
        icon.className = `ventas-activity-icon${esVenta ? ' is-income' : ' is-expense'}`;
        icon.setAttribute('aria-hidden', 'true');
        icon.textContent = esVenta ? '↗' : '↙';

        const content = document.createElement('div');
        content.className = 'ventas-activity-content';
        const title = document.createElement('strong');
        title.textContent = movimiento.producto || movimiento.descripcion || (esVenta ? 'Venta de producto' : 'Gasto');
        const details = [];
        if (Number(movimiento.cantidad) > 0) details.push(`${movimiento.cantidad} unidades`);
        if (movimiento.cliente) details.push(movimiento.cliente);
        if (movimiento.proveedor) details.push(movimiento.proveedor);
        const subtitle = document.createElement('small');
        subtitle.textContent = details.join(' · ') || (esVenta ? 'Venta registrada' : 'Egreso registrado');
        content.append(title, subtitle);

        const amount = document.createElement('strong');
        amount.className = `ventas-activity-amount${esVenta ? ' is-income' : ' is-expense'}`;
        amount.textContent = monedaVenta(movimiento.monto);
        item.append(icon, content, amount);
        if (movimiento.tipo === 'venta' || ['gasto', 'egreso'].includes(movimiento.tipo)) {
            const actions = document.createElement('div');
            actions.className = 'ventas-activity-actions';
            const editButton = document.createElement('button');
            editButton.type = 'button';
            editButton.className = 'ventas-activity-edit';
            editButton.textContent = 'Editar';
            editButton.addEventListener('click', () => {
                if (movimiento.tipo === 'venta') window.editarVentaMovimiento(movimiento.id);
                else window.editarEgresoMovimiento(movimiento.id);
            });
            const deleteButton = document.createElement('button');
            deleteButton.type = 'button';
            deleteButton.className = 'ventas-activity-delete';
            deleteButton.textContent = 'Eliminar';
            deleteButton.addEventListener('click', () => {
                if (movimiento.tipo === 'venta') window.eliminarVentaMovimiento(movimiento.id);
                else window.eliminarEgresoMovimiento(movimiento.id);
            });
            actions.append(editButton, deleteButton);
            item.appendChild(actions);
        }
        lista.appendChild(item);
    });
}

window.editarVentaMovimiento = function editarVentaMovimiento(movimientoId) {
    const movimiento = [
        ...(window._movimientosCache || []),
        ...(window._ventasMovimientos || [])
    ].find(item => Number(item.id) === Number(movimientoId));
    if (!movimiento || movimiento.tipo !== 'venta') {
        return showToast('No se encontró la venta. Actualiza la lista e inténtalo de nuevo.', 'error');
    }

    const fecha = new Date(Number(movimiento.fecha) * 1000).toISOString().slice(0, 10);
    window.abrirModal('Editar venta', `
        <label for="edicionVentaFecha">Fecha</label>
        <input id="edicionVentaFecha" type="date" value="${fecha}" required>
        <div class="modal-form-row">
            <div class="col">
                <label for="edicionVentaCantidad">Cantidad</label>
                <input id="edicionVentaCantidad" type="number" min="1" step="1" value="${Number(movimiento.cantidad) || 1}" required>
            </div>
            <div class="col">
                <label for="edicionVentaMonto">Total de la venta (C$)</label>
                <input id="edicionVentaMonto" type="number" min="0" step="0.01" value="${Number(movimiento.monto) || 0}" required>
            </div>
        </div>
        <label for="edicionVentaCliente">Cliente</label>
        <select id="edicionVentaCliente">
            <option value="">Sin cliente</option>
        </select>
        <label class="venta-edicion-credito">
            <input id="edicionVentaCredito" type="checkbox" ${Number(movimiento.es_credito) === 1 ? 'checked' : ''}>
            Venta a crédito
        </label>
        <div class="modal-form-actions">
            <button type="submit" class="btn btn--primary">Guardar cambios</button>
        </div>
    `, { submitHandler: 'venta-editar', focusSelector: '#edicionVentaCantidad' });

    const form = document.getElementById('modal-form');
    if (form) form.dataset.movementId = String(movimiento.id);
    const clienteSelect = document.getElementById('edicionVentaCliente');
    (window._clientesCache || []).forEach(cliente => {
        const option = document.createElement('option');
        option.value = String(cliente.id);
        option.textContent = cliente.nombre;
        clienteSelect.appendChild(option);
    });
    if (movimiento.cliente_id) clienteSelect.value = String(movimiento.cliente_id);
};

window.guardarEdicionVenta = async function guardarEdicionVenta() {
    const form = document.getElementById('modal-form');
    const movimientoId = form?.dataset.movementId;
    const cantidad = Number(document.getElementById('edicionVentaCantidad')?.value);
    const monto = Number(document.getElementById('edicionVentaMonto')?.value);
    const fecha = document.getElementById('edicionVentaFecha')?.value;
    const clienteId = document.getElementById('edicionVentaCliente')?.value || null;
    const esCredito = document.getElementById('edicionVentaCredito')?.checked;
    const usuario_id = getUsuarioId();
    if (!movimientoId || !usuario_id) return showToast('No se pudo identificar la venta o el usuario.', 'error');
    if (!Number.isInteger(cantidad) || cantidad <= 0) return showToast('La cantidad debe ser un entero mayor que cero.', 'error');
    if (!Number.isFinite(monto) || monto < 0) return showToast('El total debe ser un valor no negativo.', 'error');
    if (!fecha) return showToast('Selecciona la fecha de la venta.', 'error');
    if (esCredito && !clienteId) return showToast('Selecciona un cliente para una venta a crédito.', 'error');

    let respuestaRecibida = false;
    try {
        const response = await fetch(`/movimientos/${encodeURIComponent(movimientoId)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                usuario_id,
                fecha,
                cantidad,
                monto,
                cliente_id: clienteId,
                es_credito: esCredito ? 1 : 0
            })
        });
        respuestaRecibida = true;
        form.setAttribute('data-server-responded', 'true');
        const data = await response.json();
        if (!response.ok) return showToast(data.error || 'No se pudo actualizar la venta.', 'error');

        cerrarModal();
        showToast('Venta actualizada y existencias sincronizadas.', 'success');
        await Promise.all([
            window.loadProducts(),
            window.loadMovimientosUI(),
            window.loadStats(),
            window.cargarResumenVentas()
        ]);
    } catch (error) {
        console.error('Error actualizando venta:', error);
        if (!respuestaRecibida) form?.setAttribute('data-server-response-unknown', 'true');
        showToast(`No se pudo actualizar la venta. ${error.message}`, 'error');
    }
};

window.eliminarVentaMovimiento = async function eliminarVentaMovimiento(movimientoId) {
    const movimiento = [
        ...(window._movimientosCache || []),
        ...(window._ventasMovimientos || [])
    ].find(item => Number(item.id) === Number(movimientoId));
    if (!movimiento || movimiento.tipo !== 'venta') {
        return showToast('No se encontró la venta. Actualiza la lista e inténtalo de nuevo.', 'error');
    }
    if (!confirm(`¿Eliminar la venta de "${movimiento.producto || 'producto'}" por ${monedaVenta(movimiento.monto)}? Las existencias se devolverán al inventario.`)) return;
    const usuario_id = getUsuarioId();
    if (!usuario_id) return showToast('Usuario no identificado. Inicia sesión nuevamente.', 'error');

    try {
        const response = await fetch(`/movimientos/${encodeURIComponent(movimientoId)}?usuario_id=${encodeURIComponent(usuario_id)}`, {
            method: 'DELETE'
        });
        const data = await response.json();
        if (!response.ok) return showToast(data.error || 'No se pudo eliminar la venta.', 'error');

        showToast('Venta eliminada y existencias restauradas.', 'success');
        await Promise.all([
            window.loadProducts(),
            window.loadMovimientosUI(),
            window.loadStats(),
            window.cargarResumenVentas()
        ]);
    } catch (error) {
        console.error('Error eliminando venta:', error);
        showToast(`No se pudo eliminar la venta. ${error.message}`, 'error');
    }
};

window.editarEgresoMovimiento = function editarEgresoMovimiento(movimientoId) {
    const movimiento = [
        ...(window._movimientosCache || []),
        ...(window._ventasMovimientos || [])
    ]
        .find(item => Number(item.id) === Number(movimientoId));
    if (!movimiento || !['gasto', 'egreso'].includes(movimiento.tipo)) {
        return showToast('No se encontró el egreso. Actualiza la lista e inténtalo de nuevo.', 'error');
    }

    const fecha = new Date(Number(movimiento.fecha) * 1000).toISOString().slice(0, 10);
    window.abrirModal('Editar egreso', `
        <label for="edicionEgresoMonto">Monto (C$)</label>
        <input id="edicionEgresoMonto" type="number" min="0.01" step="0.01" required>
        <label for="edicionEgresoProveedor">Proveedor (opcional)</label>
        <select id="edicionEgresoProveedor">
            <option value="">Sin proveedor</option>
        </select>
        <label for="edicionEgresoFecha">Fecha del egreso</label>
        <input id="edicionEgresoFecha" type="date" required>
        <label for="edicionEgresoDescripcion">Descripción</label>
        <textarea id="edicionEgresoDescripcion" rows="3"></textarea>
        <div class="modal-form-actions">
            <button type="submit" class="btn btn--primary">Guardar cambios</button>
        </div>
    `, { submitHandler: 'egreso-editar', focusSelector: '#edicionEgresoMonto' });

    const form = document.getElementById('modal-form');
    if (form) {
        form.dataset.movementId = String(movimiento.id);
        form.dataset.movementType = movimiento.tipo;
    }
    document.getElementById('edicionEgresoMonto').value = String(Number(movimiento.monto) || '');
    document.getElementById('edicionEgresoFecha').value = fecha;
    document.getElementById('edicionEgresoDescripcion').value = movimiento.descripcion || '';

    const proveedorSelect = document.getElementById('edicionEgresoProveedor');
    (window._proveedoresCache || []).forEach(proveedor => {
        const option = document.createElement('option');
        option.value = String(proveedor.id);
        option.textContent = proveedor.nombre;
        proveedorSelect.appendChild(option);
    });
    if (movimiento.proveedor_id) proveedorSelect.value = String(movimiento.proveedor_id);
};

window.guardarEdicionEgreso = async function guardarEdicionEgreso() {
    const form = document.getElementById('modal-form');
    const movimientoId = form?.dataset.movementId;
    const tipo = form?.dataset.movementType;
    const monto = Number(document.getElementById('edicionEgresoMonto')?.value);
    const fecha = document.getElementById('edicionEgresoFecha')?.value;
    const descripcion = document.getElementById('edicionEgresoDescripcion')?.value.trim();
    const proveedorId = document.getElementById('edicionEgresoProveedor')?.value || null;
    const usuario_id = getUsuarioId();
    if (!movimientoId || !['gasto', 'egreso'].includes(tipo) || !usuario_id) {
        return showToast('No se pudo identificar el egreso o el usuario.', 'error');
    }
    if (!Number.isFinite(monto) || monto <= 0) return showToast('El monto debe ser mayor que cero.', 'error');
    if (!fecha) return showToast('Selecciona la fecha del egreso.', 'error');

    let respuestaRecibida = false;
    try {
        const response = await fetch(`/movimientos/${encodeURIComponent(movimientoId)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                usuario_id,
                tipo,
                fecha,
                monto,
                descripcion,
                proveedor_id: proveedorId
            })
        });
        respuestaRecibida = true;
        form.setAttribute('data-server-responded', 'true');
        const data = await response.json();
        if (!response.ok) return showToast(data.error || 'No se pudo actualizar el egreso.', 'error');

        cerrarModal();
        showToast('Egreso actualizado correctamente.', 'success');
        await Promise.all([
            window.loadProducts(),
            window.loadMovimientosUI(),
            window.loadStats(),
            window.cargarResumenVentas()
        ]);
    } catch (error) {
        console.error('Error actualizando egreso:', error);
        if (!respuestaRecibida) form?.setAttribute('data-server-response-unknown', 'true');
        showToast(`No se pudo actualizar el egreso. ${error.message}`, 'error');
    }
};

window.eliminarEgresoMovimiento = async function eliminarEgresoMovimiento(movimientoId) {
    const movimiento = [
        ...(window._movimientosCache || []),
        ...(window._ventasMovimientos || [])
    ]
        .find(item => Number(item.id) === Number(movimientoId));
    if (!movimiento || !['gasto', 'egreso'].includes(movimiento.tipo)) {
        return showToast('No se encontró el egreso. Actualiza la lista e inténtalo de nuevo.', 'error');
    }
    const descripcion = movimiento.descripcion || movimiento.producto || 'egreso';
    const stockMensaje = movimiento.tipo === 'egreso' && movimiento.producto_id
        ? ' Las unidades descontadas volverán al inventario.'
        : '';
    if (!confirm(`¿Eliminar "${descripcion}" por ${monedaVenta(movimiento.monto)}?${stockMensaje}`)) return;
    const usuario_id = getUsuarioId();
    if (!usuario_id) return showToast('Usuario no identificado. Inicia sesión nuevamente.', 'error');

    try {
        const response = await fetch(`/movimientos/${encodeURIComponent(movimientoId)}?usuario_id=${encodeURIComponent(usuario_id)}`, {
            method: 'DELETE'
        });
        const data = await response.json();
        if (!response.ok) return showToast(data.error || 'No se pudo eliminar el egreso.', 'error');

        showToast(data.mensaje || 'Egreso eliminado correctamente.', 'success');
        await Promise.all([
            window.loadProducts(),
            window.loadMovimientosUI(),
            window.loadStats(),
            window.cargarResumenVentas()
        ]);
    } catch (error) {
        console.error('Error eliminando egreso:', error);
        showToast(`No se pudo eliminar el egreso. ${error.message}`, 'error');
    }
};

window.cargarResumenVentas = async function cargarResumenVentas() {
    const lista = document.getElementById('ventasResumenLista');
    const fecha = document.getElementById('ventasFechaResumen')?.value || fechaLocalParaInput();
    const usuarioId = getUsuarioId();
    if (!usuarioId) {
        if (lista) lista.textContent = 'No se pudo identificar al usuario. Inicia sesión nuevamente.';
        return;
    }

    if (lista) lista.textContent = 'Cargando movimientos…';
    try {
        const query = new URLSearchParams({
            usuario_id: usuarioId,
            fechaBase: fecha,
            rango: 'dia'
        });
        const response = await fetch(`/movimientos?${query.toString()}`);
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'No se pudieron cargar los movimientos');
        if (document.getElementById('ventasFechaResumen')?.value !== fecha) return;

        const movimientos = Array.isArray(data.movimientos) ? data.movimientos : [];
        window._ventasMovimientos = movimientos;
        const ingresos = movimientos
            .filter(movimiento => movimiento.tipo === 'venta')
            .reduce((total, movimiento) => total + (Number(movimiento.monto) || 0), 0);
        const egresos = movimientos
            .filter(movimiento => ['egreso', 'gasto', 'ajuste'].includes(movimiento.tipo))
            .reduce((total, movimiento) => total + (Number(movimiento.monto) || 0), 0);

        document.getElementById('ventasBalanceTotal').textContent = monedaVenta(ingresos - egresos);
        document.getElementById('ventasIngresosTotal').textContent = monedaVenta(ingresos);
        document.getElementById('ventasEgresosTotal').textContent = monedaVenta(egresos);
        renderListaResumenVentas(movimientos);
    } catch (error) {
        console.error('Error cargando resumen de ventas:', error);
        if (lista) {
            lista.replaceChildren();
            const message = document.createElement('p');
            message.className = 'ventas-overview-error';
            message.textContent = `No se pudieron cargar los movimientos. ${error.message}`;
            lista.appendChild(message);
        }
    }
};

window.seleccionarPestanaVentas = function seleccionarPestanaVentas(tipo) {
    window._ventasTabActual = tipo === 'egreso' ? 'egreso' : 'venta';
    document.querySelectorAll('.ventas-overview-tabs [data-tipo]').forEach(button => {
        const active = button.dataset.tipo === window._ventasTabActual;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-selected', String(active));
    });
    renderListaResumenVentas(window._ventasMovimientos);
};

window.mostrarInicioVentas = function mostrarInicioVentas() {
    if (window.matchMedia('(min-width: 1025px)').matches) {
        window.iniciarNuevaVenta();
        return;
    }
    const proceso = document.getElementById('ventasProceso');
    const inicio = document.getElementById('ventasInicio');
    if (proceso) proceso.hidden = true;
    if (inicio) inicio.hidden = false;
    window.cargarResumenVentas();
};

window.iniciarNuevaVenta = function iniciarNuevaVenta() {
    window._categoriaVentaActiva = null;
    window._busquedaVentas = '';
    const buscador = document.getElementById('buscadorVentas');
    if (buscador) buscador.value = '';
    setVistaProcesoVentas();
    window.renderizarCategoriasVentas?.();
    window.filtrarVentasPorTexto?.('');
    window.renderCanasta();
};

window.mostrarCarritoVentas = function mostrarCarritoVentas() {
    if (!window._canasta.length) return showToast('Agrega productos antes de continuar.', 'info');
    setVistaProcesoVentas('checkout');
};

window.volverASeleccionVentas = function volverASeleccionVentas() {
    setVistaProcesoVentas('selector');
};

// Función que muestra u oculta el aviso cuando se intenta vender a crédito sin cliente asignado.
function actualizarAvisoCredito() {
    const aviso = document.getElementById('ventasCreditoAviso');
    const clienteSelect = document.getElementById('clienteVentaSelect');
    const requiereAviso = window.modoVentaActual === 'credito' && !(clienteSelect && clienteSelect.value);
    if (aviso) {
        aviso.hidden = !requiereAviso;
    }
}

// Función que aplica el estado activo a los botones de modo de pago y refresca el aviso.
function sincronizarModoVentaUI() {
    document.querySelectorAll('.ventas-pago-btn').forEach(btn => {
        const isActive = btn.dataset.mode === window.modoVentaActual;
        btn.classList.toggle('is-active', isActive);
    });
    actualizarAvisoCredito();
}

// Función pública que cambia entre venta de contado o a crédito y refresca la vista.
window.seleccionarModoVenta = function seleccionarModoVenta(modo) {
    window.modoVentaActual = modo === 'credito' ? 'credito' : 'contado';
    sincronizarModoVentaUI();
};

window.actualizarAvisoCredito = actualizarAvisoCredito;

// IIFE que espera a que exista el selector de clientes, liga su evento change y sincroniza la UI.
(function ensureClienteSelectListener() {
    const select = document.getElementById('clienteVentaSelect');
    if (!select) {
        setTimeout(ensureClienteSelectListener, 150);
        return;
    }
    if (!select.dataset.ventaListener) {
        select.addEventListener('change', actualizarAvisoCredito);
        select.dataset.ventaListener = '1';
    }
    sincronizarModoVentaUI();
})();

/**
 * Renderiza la tabla de productos disponibles para venta.
 * @param {Array} productos - Lista de productos.
 */
window.renderSalesInventory = function renderSalesInventory(productos) {
    const contenedor = document.getElementById('tablaventasBody');
    if (!contenedor) return;
    contenedor.innerHTML = '';

    const lista = Array.isArray(productos)
        ? [...productos]
            .filter(producto => Number(producto.existencia) > 0)
            .sort((a, b) => String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es', { sensitivity: 'base' }))
        : [];
    if (!lista.length) {
        const mensaje = window._busquedaVentas?.trim()
            ? 'No se encontraron productos.'
            : 'No hay productos con existencias disponibles.';
        const empty = document.createElement('p');
        empty.className = 'ventas-empty';
        empty.textContent = mensaje;
        contenedor.appendChild(empty);
        return;
    }

    lista.forEach(p => {
        const card = document.createElement('article');
        card.className = 'venta-card';
        const maxSeleccionable = obtenerExistenciaDisponible(p);
        const agregarProducto = document.createElement('button');
        agregarProducto.type = 'button';
        agregarProducto.className = 'venta-card-add';
        agregarProducto.setAttribute('aria-label', `Agregar ${p.nombre || 'producto'} al carrito`);
        agregarProducto.setAttribute('aria-pressed', String(
            window._canasta.some(item => String(item.id) === String(p.id))
        ));
        agregarProducto.addEventListener('click', () => window.addToCanasta(p.id, 1));
        const imageWrapper = document.createElement('div');
        imageWrapper.className = 'venta-card-img-wrapper';
        const image = document.createElement('img');
        image.src = p.image_url || p.imagen || 'assets/logoinventario360.png';
        image.alt = p.nombre || 'Producto';
        imageWrapper.appendChild(image);

        const info = document.createElement('div');
        info.className = 'venta-card-info';
        const title = document.createElement('span');
        title.className = 'venta-card-title';
        title.textContent = p.nombre || 'Producto sin nombre';
        const stock = document.createElement('span');
        stock.className = 'venta-card-stock';
        stock.textContent = `${maxSeleccionable} disponibles`;
        const price = document.createElement('strong');
        price.className = 'venta-card-price';
        price.textContent = monedaVenta(p.precio);
        info.append(title, stock, price);
        agregarProducto.append(imageWrapper, info);

        card.classList.toggle('is-selected', window._canasta.some(item => String(item.id) === String(p.id)));
        agregarProducto.disabled = maxSeleccionable === 0;
        card.append(agregarProducto);
        contenedor.appendChild(card);
    });
};

/**
 * Agrega un producto a la canasta o incrementa su cantidad si ya existe.
 * @param {string} id - ID del producto.
 * @param {number} cantidad - Cantidad a agregar.
 */
window.addToCanasta = function addToCanasta(id, cantidad) {
    const prod = (window._productosCache || []).find(x => String(x.id) === String(id));
    if (!prod) return showToast('Producto no encontrado', 'error');
    const cantidadAgregar = Number(cantidad);
    if (!Number.isInteger(cantidadAgregar) || cantidadAgregar <= 0) {
        return showToast('La cantidad debe ser un número entero mayor que cero.', 'error');
    }
    if (cantidadAgregar > obtenerExistenciaDisponible(prod)) {
        return showToast('No hay existencias disponibles para agregar otra unidad.', 'error');
    }
    const exist = window._canasta.find(i => String(i.id) === String(id));
    if (exist) {
        exist.cantidad = Number(exist.cantidad) + cantidadAgregar;
    } else {
        window._canasta.push({ id: prod.id, nombre: prod.nombre, precio: prod.precio || 0, cantidad: cantidadAgregar });
    }
    renderCanasta();
};

/**
 * Renderiza la tabla de productos en la canasta de venta.
 */
window.renderCanasta = function renderCanasta() {
    const body = document.getElementById('canastaBody');
    const totalEl = document.getElementById('canastaTotal');
    actualizarFooterCarrito();
    if (!body) return;
    body.innerHTML = '';

    let totalGeneral = 0;
    const productos = window._productosCache || [];

    if (!window._canasta.length) {
        body.innerHTML = '<p class="ventas-empty">Tu canasta está vacía.</p>';
        if (totalEl) {
            const totalTexto = typeof window.formatearMoneda === 'function'
                ? window.formatearMoneda(0)
                : 'C$0.00';
            totalEl.textContent = totalTexto;
        }
        actualizarCatalogoVentas();
        return;
    }

    window._canasta.forEach(item => {
        const subtotal = Number(item.precio || 0) * Number(item.cantidad || 0);
        totalGeneral += subtotal;
        const productoRef = productos.find(p => String(p.id) === String(item.id));
        const imagen = productoRef?.image_url || productoRef?.imagen || 'assets/logoinventario360.png';
        const subtotalTexto = typeof window.formatearMoneda === 'function'
            ? window.formatearMoneda(subtotal)
            : `C$${subtotal.toFixed(2)}`;

        const row = document.createElement('div');
        row.className = 'canasta-item';
        row.innerHTML = `
            <div class="canasta-item-thumb"><img src="${imagen}" alt="${item.nombre}"></div>
            <div class="canasta-item-content">
                <div class="canasta-item-title">${item.nombre}</div>
                <div class="canasta-item-controls">
                    <label>Cantidad</label>
                    <input data-id="${item.id}" class="canasta-cantidad" type="number" min="1" value="${item.cantidad}">
                    <label class="canasta-precio-label">Precio unitario
                        <input data-id="${item.id}" class="canasta-precio" type="number" min="0" step="0.01" value="${Number(item.precio) || 0}" aria-label="Precio unitario de ${item.nombre}" required>
                    </label>
                    <span class="canasta-item-subtotal">${subtotalTexto}</span>
                </div>
            </div>
            <button class="canasta-remove" data-id="${item.id}" aria-label="Eliminar">×</button>
        `;
        body.appendChild(row);
    });

    if (totalEl) {
        const totalTexto = typeof window.formatearMoneda === 'function'
            ? window.formatearMoneda(totalGeneral)
            : `C$${totalGeneral.toFixed(2)}`;
        totalEl.textContent = totalTexto;
    }

    body.querySelectorAll('.canasta-cantidad').forEach(inp => inp.addEventListener('change', (e) => {
        const id = e.target.dataset.id;
        const producto = productos.find(item => String(item.id) === String(id));
        const valor = parseInt(e.target.value, 10);
        if (!producto || !Number.isInteger(valor) || valor < 1 || valor > Number(producto.existencia || 0)) {
            showToast('La cantidad debe estar entre 1 y las existencias disponibles.', 'error');
            renderCanasta();
            return;
        }
        const it = window._canasta.find(i => String(i.id) === String(id));
        if (it) {
            it.cantidad = valor;
            renderCanasta();
        }
    }));

    body.querySelectorAll('.canasta-precio').forEach(input => input.addEventListener('change', (event) => {
        const id = event.target.dataset.id;
        const precio = Number(event.target.value);
        const item = window._canasta.find(producto => String(producto.id) === String(id));
        if (!item) return;
        if (event.target.value === '' || !Number.isFinite(precio) || precio < 0) {
            showToast('El precio debe ser un valor no negativo.', 'error');
            renderCanasta();
            return;
        }
        item.precio = precio;
        renderCanasta();
    }));

    body.querySelectorAll('.canasta-remove').forEach(btn => btn.addEventListener('click', (e) => {
        const id = e.target.dataset.id;
        window._canasta = window._canasta.filter(i => String(i.id) !== String(id));
        renderCanasta();
    }));
    actualizarCatalogoVentas();
};

/**
 * Vacía la canasta sin registrar venta.
 */
window.vaciarcanasta = function vaciarcanasta() {
    if (!window._canasta.length) return;
    window._canasta = [];
    renderCanasta();
    window.showToast('La canasta se vació correctamente', 'success');
};

/**
 * Finaliza la venta actual y registra los movimientos en el servidor.
 */
window.terminarventa = async function terminarventa() {
    if (window._ventaPendienteSinRespuesta) {
        return showToast('No se confirmó la venta. Verifica Movimientos antes de recargar o intentar otra vez.', 'error', 7000);
    }
    if (window._ventaEnCurso) return showToast('La venta se está registrando. Espera la respuesta antes de volver a intentarlo.', 'info');
    if (!window._canasta?.length) return showToast('Canasta vacía', 'info');
    const usuario_id = getUsuarioId();
    if (!usuario_id) return showToast('Usuario no identificado. Inicia sesión nuevamente.', 'error');
    const clienteSelect = document.getElementById('clienteVentaSelect');
    const clienteId = clienteSelect && clienteSelect.value ? clienteSelect.value : null;
    if (window.modoVentaActual === 'credito' && !clienteId) {
        actualizarAvisoCredito();
        return showToast('Selecciona un cliente para registrar una venta a crédito.', 'error');
    }
    const fecha = document.getElementById('fechaVenta')?.value;
    if (!fecha) return showToast('Selecciona la fecha de la venta.', 'error');

    window._ventaEnCurso = true;
    const botonFinalizar = document.querySelector('.ventas-footer-actions button');
    if (botonFinalizar) {
        botonFinalizar.disabled = true;
        botonFinalizar.textContent = 'Registrando venta…';
    }
    try {
        for (const item of window._canasta) {
        let res;
        try {
            res = await fetch('/movimientos', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    tipo: 'venta',
                    usuario_id,
                    fecha,
                    producto_id: item.id,
                    cantidad: item.cantidad,
                    monto: Number(item.precio) * Number(item.cantidad),
                    cliente_id: clienteId || null,
                    es_credito: window.modoVentaActual === 'credito' ? 1 : 0
                })
            });
        } catch (error) {
            window._ventaPendienteSinRespuesta = true;
            throw error;
        }
        const data = await res.json();
        if (!res.ok) {
            throw new Error(data.error || `No se pudo registrar la venta de ${item.nombre}`);
        }
        }

        showToast('Venta registrada correctamente', 'success');
        window._canasta = [];
        renderCanasta();
        const fechaInput = document.getElementById('fechaVenta');
        if (fechaInput) fechaInput.value = fechaLocalParaInput();
        seleccionarModoVenta('contado');
        window.mostrarInicioVentas();
        loadProducts();
        loadMovimientos();
        loadMovimientosUI();
        loadStats();
    } catch (err) {
        console.error('Error finalizando venta:', err);
        showToast(
            window._ventaPendienteSinRespuesta
                ? `No se recibió respuesta del servidor. Verifica Movimientos antes de reintentar. ${err.message}`
                : `No se pudo completar la venta. Verifica los movimientos antes de volver a intentarlo. ${err.message}`,
            'error',
            7000
        );
        loadProducts();
        loadMovimientos();
        loadMovimientosUI();
        loadStats();
    } finally {
        if (!window._ventaPendienteSinRespuesta) {
            window._ventaEnCurso = false;
            if (botonFinalizar) {
                botonFinalizar.disabled = false;
                botonFinalizar.textContent = 'Finalizar venta';
            }
        } else if (botonFinalizar) {
            botonFinalizar.disabled = true;
            botonFinalizar.textContent = 'Verifica la venta';
        }
    }
};

// Función que despliega el modal para capturar un gasto manual asociado (o no) a un proveedor.
window.abrirModalGasto = function abrirModalGasto() {
    const proveedores = window._proveedoresCache || [];
    const options = proveedores.map(p => `<option value="${p.id}">${p.nombre}</option>`).join('');
    abrirModal('Registrar gasto', `
        <div class="modal-form-row">
            <div class="col">
                <label>Monto (C$)</label>
                <input id="gastoMonto" type="number" step="0.01" min="0" required>
            </div>
            <div class="col">
                <label>Proveedor (opcional)</label>
                <select id="gastoProveedor">
                    <option value="">Sin proveedor</option>
                    ${options}
                </select>
            </div>
        </div>
        <label for="gastoFecha">Fecha del gasto</label>
        <input id="gastoFecha" type="date" value="${fechaLocalParaInput()}" required>
        <label>Descripción</label>
        <textarea id="gastoDescripcion" rows="3" placeholder="Describe el gasto"></textarea>
        <div style="text-align:right; margin-top:12px;">
            <button type="submit" class="btn btn--primary">Guardar gasto</button>
        </div>
    `, { submitHandler: 'gasto', focusSelector: '#gastoMonto' });
};

// Función que valida el formulario del modal de gasto y crea el movimiento vía API.
window.guardarGasto = async function guardarGasto() {
    const monto = parseFloat(document.getElementById('gastoMonto').value);
    if (!monto || monto <= 0) return showToast('El monto es obligatorio', 'error');
    const usuario_id = getUsuarioId();
    if (!usuario_id) return showToast('Usuario no identificado. Inicia sesión nuevamente.', 'error');
    const descripcion = (document.getElementById('gastoDescripcion').value || '').trim() || 'Gasto';
    const proveedor = document.getElementById('gastoProveedor').value || null;
    const fecha = document.getElementById('gastoFecha').value;
    if (!fecha) return showToast('Selecciona la fecha del gasto.', 'error');

    let respuestaRecibida = false;
    try {
        const res = await fetch('/movimientos', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tipo: 'gasto', usuario_id, fecha, monto, descripcion, proveedor_id: proveedor || null })
        });
        respuestaRecibida = true;
        document.getElementById('modal-form')?.setAttribute('data-server-responded', 'true');
        const data = await res.json();
        if (!res.ok) return showToast(data.error || 'No se pudo registrar el gasto', 'error');
        showToast('Gasto registrado', 'success');
        cerrarModal();
        loadMovimientos();
        loadMovimientosUI();
        window.cargarResumenVentas();
    } catch (err) {
        console.error('Error guardando gasto:', err);
        if (!respuestaRecibida) {
            document.getElementById('modal-form')?.setAttribute('data-server-response-unknown', 'true');
            throw err;
        }
        showToast('Error guardando gasto', 'error');
    }
};
