// ===============================
// INVENTARIO360 - Flujo principal
// ===============================

// --- Navegación entre módulos ---
// Cambia la vista activa y dispara las recargas necesarias para cada módulo
// Función central que muestra el módulo solicitado y lanza las cargas asociadas.
window.mostrarModulo = function(nombreModulo) {
    // Ocultar todos los módulos
    document.querySelectorAll('.modulo').forEach(sec => {
        sec.style.display = 'none';
        sec.classList.remove('activo');
    });
    document.querySelectorAll('.sidebar [data-modulo]').forEach(item => {
        item.classList.toggle('active', item.dataset.modulo === nombreModulo);
    });

  // Mostrar el módulo seleccionado
    const target = document.getElementById(nombreModulo);
    if (target) {
        target.style.display = 'block';
        target.classList.add('activo');

        // Actualizar título en la barra superior
        // El encabezado general permanece fijo ("Inventario 360") y
        // los nombres de módulo se muestran únicamente en cada sección (h2).

        try {
            switch (nombreModulo) {
                case 'inventario':
                    window.loadProducts && window.loadProducts();
                    window.cargarCategorias && window.cargarCategorias();
                    break;
                case 'ventas':
                    window.loadProducts && window.loadProducts();
                    window.cargarCategorias && window.cargarCategorias();
                    if (window.matchMedia('(min-width: 1025px)').matches) {
                        window.iniciarNuevaVenta && window.iniciarNuevaVenta();
                    } else {
                        window.mostrarInicioVentas && window.mostrarInicioVentas();
                    }
                    break;
                case 'clientes':
                    window.loadClientes && window.loadClientes();
                    break;
                case 'proveedores':
                    window.loadProveedores && window.loadProveedores();
                    break;
                case 'Perfil':
                    window.cargarPerfil && window.cargarPerfil();
                    break;
                case 'Movimientos':
                    window.loadMovimientosUI && window.loadMovimientosUI();
                    break;
                case 'Estadísticas':
                    if (window.filtrarEstadisticas) {
                        window.filtrarEstadisticas();
                    } else if (window.loadStats) {
                        window.loadStats();
                    }
                    break;
                default:
                    break;
            }
        } catch (err) {
            console.warn('Error refrescando módulo', nombreModulo, err);
        }
    }
};

// Inicialización
document.addEventListener('DOMContentLoaded', () => {
    mostrarModulo('inventario');
});

// Normalizar y encapsular handlers definidos con atributo `onclick`
// Esto evita que errores en ejecución de un handler rompan otros scripts.
// También sirve como documentación central de las acciones inline del HTML
// Función que reemplaza atributos onclick inline por listeners controlados con manejo de errores.
function normalizeInlineOnclicks(){
    try{
        const els = Array.from(document.querySelectorAll('[onclick]'));
        els.forEach(el => {
            const code = el.getAttribute('onclick');
            if (!code) return;
            // Remover atributo inline y reemplazar por listener controlado
            el.removeAttribute('onclick');
            el.addEventListener('click', function(evt){
                try{
                    // Ejecutar el código original en contexto del elemento
                    // Usamos Function para replicar comportamiento inline, pero protegido
                    const fn = new Function(code);
                    return fn.call(this, evt);
                } catch(err){
                    console.error('Error ejecutando onclick:', code, err);
                }
            });
        });
    } catch(e){ console.error('normalizeInlineOnclicks error', e); }
}

// Ejecutar normalización también al cargar DOM y cuando se abra el modal
document.addEventListener('DOMContentLoaded', () => normalizeInlineOnclicks());

// --- Acciones internas del inventario ---
// Abre el modal para crear un nuevo producto con todos sus campos
window.crearProducto = function() {
    // Contenido del modal para crear producto
    abrirModal('Crear Producto', `
        <div class="modal-form-row"><div class="col"><label>Producto:</label><input id="producto" name="nombre" type="text" required></div><div class="col"><label>Código:</label><input id="codigoProducto" name="codigo" type="text"></div><div class="col"><label>Categoría:</label><select id="categoria" name="categoria"><option value="">Sin categoría</option></select></div></div>
        <div class="modal-form-row"><div class="col"><label>Cantidad:</label><input id="cantidad" name="cantidad" type="number" value="0"></div><div class="col"><label>Precio:</label><input id="precio" name="precio" type="number" step="0.01" value="0"></div></div>
        <div class="modal-form-row"><div class="col"><label>Costo:</label><input id="costo" name="costo" type="number" step="0.01" value="0"></div></div>
        <div class="modal-form-row"><div class="col"><label>Imagen (opcional):</label><input id="imagenProducto" name="imagenProducto" type="file" accept="image/*"></div></div>
        <div style="text-align:right; margin-top:10px;"><button type="submit" class="btn btn--primary">Guardar Producto</button></div>
    `, { submitHandler: 'producto' });
    // Cargar opciones de categorías dentro del select del modal
    setTimeout(() => { try { window.cargarCategorias(); const sel = document.getElementById('categoria'); if (sel) { sel.innerHTML = '<option value="">Sin categoría</option>'; window.categorias.forEach(c=> { const opt = document.createElement('option'); opt.value = c.id; opt.textContent = c.nombre; sel.appendChild(opt); }); } } catch(e){} }, 50);
};

// Modal rápido para registrar una nueva categoría de producto
window.crearCategorias = function() {
    abrirModal('Crear Categoría', `
        <label>Nombre de categoría:</label>
        <input id="nombreCategoria" name="nombre" type="text" required>
        <div style="text-align:right; margin-top:10px;"><button type="submit" class="btn">Guardar Categoría</button></div>
    `, { submitHandler: 'categoria' });
};

// Muestra en un modal la lista de categorías existentes
window.verCategorias = function() {
    abrirModal('Categorías', `
        <ul id="listaCategorias">
        <!-- Aquí se llenará dinámicamente -->
        </ul>
    `);
};

// Formulario modal con los campos necesarios para registrar un cliente
window.crearCliente = function() {
    abrirModal('Crear Cliente', `
        <div class="modal-form-row"><div class="col"><label>Nombre:</label><input id="nombreCliente" name="nombre" type="text" required></div></div>
        <div class="modal-form-row"><div class="col"><label>Teléfono:</label><input id="telefonoCliente" name="telefono" type="text" required></div></div>
        <div class="modal-form-row"><div class="col"><label>Dirección:</label><input id="direccionCliente" name="direccion" type="text"></div></div>
        <div class="modal-form-row"><div class="col"><label>Correo:</label><input id="correoCliente" name="correo" type="email"></div></div>
        <div style="text-align:right; margin-top:10px;"><button type="submit" class="btn">Guardar Cliente</button></div>
    `, { submitHandler: 'cliente' });
};

// Modal para dar de alta un proveedor con datos básicos de contacto
window.crearProveedor = function() {
    abrirModal('Crear Proveedor', `
        <div class="modal-form-row"><div class="col"><label>Nombre:</label><input id="nombreProveedor" name="nombre" type="text" required></div></div>
        <div class="modal-form-row"><div class="col"><label>Teléfono:</label><input id="telefonoProveedor" name="telefono" type="text" required></div></div>
        <div class="modal-form-row"><div class="col"><label>Dirección:</label><input id="direccionProveedor" name="direccion" type="text"></div></div>
        <div class="modal-form-row"><div class="col"><label>Correo:</label><input id="correoProveedor" name="correo" type="email"></div></div>
        <div style="text-align:right; margin-top:10px;"><button type="submit" class="btn">Guardar Proveedor</button></div>
    `, { submitHandler: 'proveedor' });
};

// Tabla de handlers que asocia cada modal con la función que procesa su submit
const MODAL_HANDLERS = {
    producto: () => window.guardarProducto && window.guardarProducto(),
    categoria: () => window.guardarCategoria && window.guardarCategoria(),
    cliente: () => window.guardarCliente && window.guardarCliente(),
    proveedor: () => window.guardarProveedor && window.guardarProveedor(),
    'producto-editar': () => window.actualizarProductoModal && window.actualizarProductoModal(),
    gasto: () => window.guardarGasto && window.guardarGasto(),
    'venta-editar': () => window.guardarEdicionVenta && window.guardarEdicionVenta(),
    'egreso-editar': () => window.guardarEdicionEgreso && window.guardarEdicionEgreso()
};

// Intercepta los envíos del formulario del modal y redirige al handler configurado
document.addEventListener('submit', async (e) => {
    const form = e.target;
    if (!form || form.id !== 'modal-form') return;

    e.preventDefault();
    if (form.dataset.submitting === 'true') return;
    const handlerKey = form.dataset.submitHandler;
    const handler = handlerKey ? MODAL_HANDLERS[handlerKey] : null;
    if (typeof handler !== 'function') return;
    form.dataset.submitting = 'true';
    const submitButtons = [...form.querySelectorAll('button[type="submit"]')];
    const originalButtonLabels = submitButtons.map(button => button.textContent);
    submitButtons.forEach(button => {
        button.disabled = true;
        button.textContent = 'Esperando respuesta…';
    });
    try {
        await handler();
    } catch (err) {
        console.error('Error procesando formulario modal:', err);
        showToast(
            form.dataset.serverResponseUnknown === 'true'
                ? 'No se recibió respuesta. Verifica el registro y recarga la página antes de volver a intentarlo.'
                : 'Error procesando formulario',
            'error'
        );
    } finally {
        if (form.dataset.serverResponseUnknown !== 'true') {
            form.dataset.submitting = 'false';
            delete form.dataset.serverResponded;
            submitButtons.forEach((button, index) => {
                button.disabled = false;
                button.textContent = originalButtonLabels[index];
            });
        }
    }
});