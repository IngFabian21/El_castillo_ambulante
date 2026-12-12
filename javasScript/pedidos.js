
/* ==========================================================
   VENTAS - EL CASTILLO

   Tablas:
   - sales
   - sale_details
   - products
   - zones
   - payment_methods

   IMPORTANTE:
   El backend debe registrar cada venta mediante una
   transacción MySQL y descontar automáticamente el inventario.
   El frontend nunca modifica directamente las existencias.
   ========================================================== */

document.addEventListener("DOMContentLoaded", () => {

    "use strict";

    // =====================================================
    // 1. CONFIGURACIÓN
    // =====================================================

    const API_VENTAS = "http://localhost:3000/api/ventas";
    const API_INVENTARIO = "http://localhost:3000/api/inventario";
    const API_CONFIGURACION = "http://localhost:3000/api/configuracion";

    let VENTAS = [];
    let PRODUCTOS = [];
    let ZONAS = [];
    let METODOS_PAGO = [];

    let graficoZonas = null;
    let graficoProductos = null;

    const $ = id => document.getElementById(id);

    const elementos = {
        // Modal nueva venta
        modalAddVenta: $("modalAddVenta"),
        fechaVenta: $("fechaVenta"),
        medioPagoVenta: $("medioPagoVenta"),
        btnAgregarProductoVenta: $("btnAgregarProductoVenta"),
        contenedorProductosVenta: $("contenedorProductosVenta"),
        totalVenta: $("totalVenta"),
        mensajeVenta: $("mensajeVenta"),
        btnConfirmarVenta: $("btnConfirmarVenta"),

        // Consulta
        filtroFecha: $("filtroFecha"),
        filtroMedioPago: $("filtroMedioPago"),
        limpiarFiltros: $("limpiarFiltros"),
        cuerpoTablaVentas: $("cuerpoTablaVentas"),

        // Detalle
        informacionVenta: $("informacionVenta"),
        detalleProductosVenta: $("detalleProductosVenta"),
        totalDetalleVenta: $("totalDetalleVenta"),

        // Estadísticas
        filtroAnioVentas: $("filtroAnioVentas"),
        estadisticasVentasZona: $("estadisticasVentasZona"),
        estadisticasVentasProducto: $("estadisticasVentasProducto"),
        encabezadoResumenFinanciero: $("encabezadoResumenFinanciero"),
        tablaResumenFinanciero: $("tablaResumenFinanciero"),

        // PDF
        fechaGenerarVenta: $("fechaGenerarVenta"),
        btnGenerarPDF: $("btnGenerarPDF"),
        mensajeReporte: $("mensajeReporte"),
        visorPDF: $("visorPDF")
    };

    const requeridos = Object.entries(elementos)
        .filter(([clave, elemento]) => !elemento)
        .map(([clave]) => clave);

    if (requeridos.length) {
        console.error(
            "Ventas: faltan elementos HTML:",
            requeridos
        );

        return;
    }

    // =====================================================
    // 2. FUNCIONES GENERALES
    // =====================================================

    function numero(valor) {
        const resultado = Number(valor);

        return Number.isFinite(resultado) ? resultado : 0;
    }

    function formatoCOP(valor) {
        return new Intl.NumberFormat("es-CO", {
            style: "currency",
            currency: "COP",
            maximumFractionDigits: 0
        }).format(numero(valor));
    }

    function fechaLocal() {
        const hoy = new Date();

        return new Date(
            hoy.getTime() - hoy.getTimezoneOffset() * 60000
        ).toISOString().slice(0, 10);
    }

    function obtenerFecha(fecha) {
        return fecha ? String(fecha).slice(0, 10) : "";
    }

    function formatearFecha(fecha) {
        const texto = obtenerFecha(fecha);

        if (!texto) return "";

        const [anio, mes, dia] = texto.split("-");

        return `${dia}/${mes}/${anio}`;
    }

    function escaparHTML(valor) {
        return String(valor ?? "").replace(/[&<>"']/g, caracter => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[caracter]);
    }

    function mostrarMensaje(elemento, texto, tipo = "danger") {
        elemento.textContent = texto;
        elemento.className = `mt-2 text-${tipo}`;
    }

    function obtenerLista(resultado, propiedades = []) {
        if (Array.isArray(resultado)) {
            return resultado;
        }

        for (const propiedad of propiedades) {
            if (Array.isArray(resultado?.[propiedad])) {
                return resultado[propiedad];
            }
        }

        return [];
    }

    // =====================================================
    // 3. COMUNICACIÓN CON LA API
    // =====================================================

    async function consultarAPI(base, ruta = "", opciones = {}) {

        const token = Auth.obtenerToken();

        if (!token) {
            throw new Error(
                "No hay una sesión activa. Inicia sesión nuevamente."
            );
        }

        const respuesta = await fetch(`${base}${ruta}`, {
            ...opciones,

            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
                ...opciones.headers
            }
        });

        const datos = await respuesta.json().catch(() => ({}));

        if (!respuesta.ok) {
            throw new Error(
                datos.mensaje ||
                datos.error ||
                "Error al comunicarse con el servidor."
            );
        }

        return datos;
    }

    function apiVentas(ruta = "", opciones = {}) {
        return consultarAPI(API_VENTAS, ruta, opciones);
    }

    function apiInventario(ruta = "", opciones = {}) {
        return consultarAPI(API_INVENTARIO, ruta, opciones);
    }

    function apiConfiguracion(ruta = "", opciones = {}) {
        return consultarAPI(API_CONFIGURACION, ruta, opciones);
    }

    // =====================================================
    // 4. NORMALIZAR INFORMACIÓN
    // =====================================================

    function idProducto(producto) {
        return Number(producto.id_prod);
    }

    function nombreProducto(producto) {
        return producto.name_prod || "Producto sin nombre";
    }

    function precioProducto(producto) {
        return numero(producto.sale_price);
    }

    function existenciaProducto(producto) {
        return numero(producto.stock_current);
    }

    function obtenerProducto(id) {
        return PRODUCTOS.find(
            producto => idProducto(producto) === Number(id)
        );
    }

    function nombreZona(producto) {
        if (producto.zone_name || producto.name_zone) {
            return producto.zone_name || producto.name_zone;
        }

        const zona = ZONAS.find(
            elemento => Number(elemento.id_zone) === Number(producto.id_zone)
        );

        return zona?.name_zone || "Sin zona";
    }
    function nombreMedioPago(metodo) {
      return (
        metodo.name_payment ||
        metodo.name_payment_method ||
        metodo.name_method ||
        metodo.payment_method ||
        metodo.name_pay ||
        metodo.nombre ||
        "Medio de pago"
      );
    }

    function metodoPagoActivo(metodo) {
      const estado = String(
        metodo.status_payment ??
          metodo.status_payment_method ??
          metodo.status_method ??
          metodo.status_pay ??
          metodo.status ??
          "",
      ).toUpperCase();

      return estado === "AC";
    }

    function idMedioPago(metodo) {
        return Number(
            metodo.id_payment_method ??
            metodo.id_method ??
            metodo.id
        );
    }

    function metodoPagoActivo(metodo) {
        const estado =
            metodo.status_payment_method ??
            metodo.status_method ??
            metodo.status_pay ??
            metodo.status ??
            "AC";

        return estado === "AC";
    }

    function nombreMetodoVenta(venta) {
      const metodo = METODOS_PAGO.find(
        (elemento) => idMedioPago(elemento) === Number(venta.id_payment_method),
      );

      return (
        venta.payment_method_snapshot ||
        venta.payment_method_name ||
        venta.name_payment ||
        venta.name_payment_method ||
        venta.name_method ||
        nombreMedioPago(metodo || {}) ||
        "No especificado"
      );
    }

    function detallesVenta(venta) {
        return Array.isArray(venta.detalles)
            ? venta.detalles
            : Array.isArray(venta.details)
                ? venta.details
                : [];
    }

    function idVenta(venta) {
        return Number(venta.id_sale ?? venta.id);
    }

    function fechaVenta(venta) {
        return obtenerFecha(venta.date_sale);
    }

    function totalVentaRegistrada(venta) {
        if (venta.total_sale !== undefined) {
            return numero(venta.total_sale);
        }

        return detallesVenta(venta).reduce(
            (total, detalle) => total + numero(detalle.subtotal),
            0
        );
    }

    function ventaAnulada(venta) {
        const estado = String(venta.status_sale ?? "").toUpperCase();

        return [
            "AN",
            "ANULADA",
            "ANULADO",
            "CANCELADA",
            "CANCELADO",
            "IN"
        ].includes(estado);
    }

    function ventasValidas() {
        return VENTAS.filter(venta => !ventaAnulada(venta));
    }

    // =====================================================
    // 5. CARGAR DATOS DESDE MYSQL
    // =====================================================

    async function cargarDatosDesdeBD() {

        const [
            resultadoVentas,
            resultadoProductos,
            resultadoZonas,
            resultadoMetodos
        ] = await Promise.all([

            apiVentas(),

            apiInventario("/productos"),

            apiConfiguracion("/zonas"),

            apiConfiguracion("/metodos-pago")

        ]);

        VENTAS = obtenerLista(resultadoVentas, [
            "ventas",
            "datos",
            "data"
        ]);

        PRODUCTOS = obtenerLista(resultadoProductos, [
            "productos",
            "datos",
            "data"
        ]);

        ZONAS = obtenerLista(resultadoZonas, [
            "zonas",
            "datos",
            "data"
        ]);

        METODOS_PAGO = obtenerLista(resultadoMetodos, [
            "metodos",
            "metodosPago",
            "metodos_pago",
            "datos",
            "data"
        ]);
        // Normalizar detalles de cada venta.
        VENTAS = VENTAS.map(venta => ({
            ...venta,
            detalles: detallesVenta(venta)
        }));
    }

    // =====================================================
    // 6. CARGAR MEDIOS DE PAGO
    // =====================================================

    function cargarMediosPago() {

        const selectNuevo = elementos.medioPagoVenta;
        const selectFiltro = elementos.filtroMedioPago;

        const valorNuevo = selectNuevo.value;
        const valorFiltro = selectFiltro.value;

        selectNuevo.innerHTML = `
            <option value="">Seleccione un medio de pago</option>
        `;

        selectFiltro.innerHTML = `
            <option value="">Todos los medios de pago</option>
        `;

        METODOS_PAGO
            .filter(metodoPagoActivo)
            .forEach(metodo => {

                const id = idMedioPago(metodo);
                const nombre = nombreMedioPago(metodo);

                const opcionNuevo = document.createElement("option");

                opcionNuevo.value = id;
                opcionNuevo.textContent = nombre;

                selectNuevo.appendChild(opcionNuevo);

                const opcionFiltro = document.createElement("option");

                opcionFiltro.value = id;
                opcionFiltro.textContent = nombre;

                selectFiltro.appendChild(opcionFiltro);
            });

        selectNuevo.value = valorNuevo;
        selectFiltro.value = valorFiltro;
    }

    // =====================================================
    // 7. PRODUCTOS DISPONIBLES PARA VENDER
    // =====================================================

    function productosDisponibles() {
        return PRODUCTOS.filter(producto =>
            producto.status_prod === "AC" &&
            existenciaProducto(producto) > 0
        );
    }

    function crearFilaProducto() {

        const disponibles = productosDisponibles();

        if (!disponibles.length) {
            mostrarMensaje(
                elementos.mensajeVenta,
                "No hay productos activos con existencias disponibles."
            );

            return;
        }

        const fila = document.createElement("div");

        fila.className = "row g-2 align-items-end border-bottom py-3 filaProductoVenta";

        fila.innerHTML = `

            <div class="col-md-4">

                <label class="form-label textSecondary fw-semibold">
                    Producto
                </label>

                <select class="form-select selectorProductoVenta">

                    <option value="">
                        Seleccione un producto
                    </option>

                </select>

                <small class="textSecondary zonaProductoVenta"></small>

            </div>

            <div class="col-md-2">

                <label class="form-label textSecondary fw-semibold">
                    Existencia
                </label>

                <input type="text"
                    class="form-control existenciaProductoVenta"
                    value="0"
                    disabled>

            </div>

            <div class="col-md-2">

                <label class="form-label textSecondary fw-semibold">
                    Cantidad
                </label>

                <input type="number"
                    class="form-control cantidadProductoVenta"
                    min="1"
                    step="1"
                    value="1">

            </div>

            <div class="col-md-2">

                <label class="form-label textSecondary fw-semibold">
                    Precio unitario
                </label>

                <input type="text"
                    class="form-control precioProductoVenta"
                    value="$0"
                    disabled>

            </div>

            <div class="col-md-2">

                <label class="form-label textSecondary fw-semibold">
                    Subtotal
                </label>

                <input type="text"
                    class="form-control subtotalProductoVenta"
                    value="$0"
                    disabled>

            </div>

            <div class="col-12 text-end">

                <button type="button"
                    class="btn btn-outline-danger btn-sm eliminarProductoVenta">

                    <i class="bi bi-trash"></i>
                    Quitar producto

                </button>

            </div>
        `;

        const selector = fila.querySelector(".selectorProductoVenta");
        const cantidad = fila.querySelector(".cantidadProductoVenta");

        disponibles.forEach(producto => {

            const opcion = document.createElement("option");

            opcion.value = idProducto(producto);

            opcion.textContent =
                `${nombreProducto(producto)} — ${formatoCOP(precioProducto(producto))}`;

            selector.appendChild(opcion);
        });

        selector.addEventListener("change", () => {
            actualizarFilaProducto(fila);
            actualizarTotalVenta();
        });

        cantidad.addEventListener("input", () => {
            actualizarFilaProducto(fila);
            actualizarTotalVenta();
        });

        fila.querySelector(".eliminarProductoVenta")
            .addEventListener("click", () => {

                fila.remove();

                actualizarTotalVenta();
            });

        elementos.contenedorProductosVenta.appendChild(fila);
    }

    function actualizarFilaProducto(fila) {

        const id = Number(
            fila.querySelector(".selectorProductoVenta").value
        );

        const cantidad = Number(
            fila.querySelector(".cantidadProductoVenta").value
        );

        const producto = obtenerProducto(id);

        const existencia = producto
            ? existenciaProducto(producto)
            : 0;

        const precio = producto
            ? precioProducto(producto)
            : 0;

        const cantidadValida =
            Number.isInteger(cantidad) &&
            cantidad > 0 &&
            cantidad <= existencia;

        const subtotal = cantidadValida
            ? cantidad * precio
            : 0;

        fila.querySelector(".existenciaProductoVenta").value =
            existencia;

        fila.querySelector(".precioProductoVenta").value =
            formatoCOP(precio);

        fila.querySelector(".subtotalProductoVenta").value =
            formatoCOP(subtotal);

        fila.querySelector(".zonaProductoVenta").textContent =
            producto ? `Zona: ${nombreZona(producto)}` : "";

        return {
            producto,
            cantidad,
            precio,
            subtotal,
            cantidadValida
        };
    }

    function actualizarTotalVenta() {

        let total = 0;

        elementos.contenedorProductosVenta
            .querySelectorAll(".filaProductoVenta")
            .forEach(fila => {

                const datos = actualizarFilaProducto(fila);

                total += datos.subtotal;
            });

        elementos.totalVenta.textContent = formatoCOP(total);
    }

    // =====================================================
    // 8. REGISTRAR NUEVA VENTA
    // =====================================================

    function prepararDetallesVenta() {

        const filas = [
            ...elementos.contenedorProductosVenta
                .querySelectorAll(".filaProductoVenta")
        ];

        if (!filas.length) {
            throw new Error("Agrega al menos un producto a la venta.");
        }

        const detalles = [];
        const productosRepetidos = new Set();

        for (const fila of filas) {

            const datos = actualizarFilaProducto(fila);

            if (!datos.producto) {
                throw new Error("Selecciona un producto en cada fila.");
            }

            if (
                !Number.isInteger(datos.cantidad) ||
                datos.cantidad <= 0
            ) {
                throw new Error("Ingresa una cantidad válida.");
            }

            if (datos.cantidad > existenciaProducto(datos.producto)) {
                throw new Error(
                    `No hay suficientes existencias de ${nombreProducto(datos.producto)}.`
                );
            }

            if (datos.precio <= 0) {
                throw new Error(
                    `El producto ${nombreProducto(datos.producto)} no tiene un precio de venta válido.`
                );
            }

            const id = idProducto(datos.producto);

            if (productosRepetidos.has(id)) {
                throw new Error(
                    "No repitas productos. Modifica la cantidad en la fila existente."
                );
            }

            productosRepetidos.add(id);

            detalles.push({
                id_prod: id,
                quantity: datos.cantidad,
                unit_sale_price: datos.precio
            });
        }

        return detalles;
    }

    async function confirmarVenta() {

        const fecha = elementos.fechaVenta.value;
        const idMetodoPago = Number(elementos.medioPagoVenta.value);

        if (!fecha) {
            throw new Error("Selecciona la fecha de la venta.");
        }

        if (fecha > fechaLocal()) {
            throw new Error("La fecha de venta no puede ser futura.");
        }

        const metodo = METODOS_PAGO.find(
            elemento =>
                idMedioPago(elemento) === idMetodoPago &&
                metodoPagoActivo(elemento)
        );

        if (!metodo) {
            throw new Error("Selecciona un medio de pago activo.");
        }

        const detalles = prepararDetallesVenta();

        const total = detalles.reduce(
            (suma, detalle) =>
                suma + detalle.quantity * detalle.unit_sale_price,
            0
        );

        if (total <= 0) {
            throw new Error("El total de la venta debe ser mayor que cero.");
        }

        const datos = {
            date_sale: fecha,
            id_payment_method: idMetodoPago,
            detalles
        };

        elementos.btnConfirmarVenta.disabled = true;

        mostrarMensaje(
            elementos.mensajeVenta,
            "Registrando venta...",
            "secondary"
        );

        try {

            await apiVentas("", {
                method: "POST",
                body: JSON.stringify(datos)
            });

            // El servidor debe haber guardado la venta y descontado
            // el inventario dentro de una transacción MySQL.
            await cargarDatosDesdeBD();

            cargarMediosPago();

            mostrarTablaVentas();
            actualizarEstadisticas();

            limpiarFormularioVenta();

            bootstrap.Modal
                .getOrCreateInstance(elementos.modalAddVenta)
                .hide();

            alert(
                "Venta registrada correctamente. El inventario fue actualizado."
            );

        } finally {

            elementos.btnConfirmarVenta.disabled = false;
        }
    }

    function limpiarFormularioVenta() {

        elementos.fechaVenta.value = fechaLocal();

        elementos.medioPagoVenta.value = "";

        elementos.contenedorProductosVenta.innerHTML = "";

        elementos.totalVenta.textContent = formatoCOP(0);

        elementos.mensajeVenta.textContent = "";

        elementos.mensajeVenta.className = "mt-2";
    }

    elementos.btnAgregarProductoVenta.addEventListener(
        "click",
        crearFilaProducto
    );

    elementos.btnConfirmarVenta.addEventListener(
        "click",
        async () => {

            try {

                await confirmarVenta();

            } catch (error) {

                console.error("Error al registrar venta:", error);

                mostrarMensaje(
                    elementos.mensajeVenta,
                    error.message
                );
            }
        }
    );

    elementos.modalAddVenta.addEventListener(
        "shown.bs.modal",
        () => {

            elementos.fechaVenta.value = fechaLocal();

            if (
                elementos.contenedorProductosVenta.children.length === 0
            ) {
                crearFilaProducto();
            }

        }
    );

    elementos.modalAddVenta.addEventListener(
        "hidden.bs.modal",
        limpiarFormularioVenta
    );

    // =====================================================
    // 9. TABLA DE VENTAS
    // =====================================================

    function mostrarTablaVentas() {

        const fecha = elementos.filtroFecha.value;
        const medioPago = elementos.filtroMedioPago.value;

        const lista = ventasValidas()
            .filter(venta => {

                const coincideFecha =
                    !fecha || fechaVenta(venta) === fecha;

                const coincideMedio =
                    !medioPago ||
                    Number(venta.id_payment_method) === Number(medioPago);

                return coincideFecha && coincideMedio;
            })
            .sort((a, b) =>
                fechaVenta(b).localeCompare(fechaVenta(a)) ||
                idVenta(b) - idVenta(a)
            );

        elementos.cuerpoTablaVentas.innerHTML = "";

        if (!lista.length) {

            elementos.cuerpoTablaVentas.innerHTML = `
                <tr>
                    <td colspan="6" class="text-center textSecondary">
                        No se encontraron ventas.
                    </td>
                </tr>
            `;

            return;
        }

        lista.forEach(venta => {

            const detalles = detallesVenta(venta);

            const cantidadProductos = detalles.reduce(
                (total, detalle) =>
                    total + numero(detalle.quantity),
                0
            );

            const fila = document.createElement("tr");

            fila.innerHTML = `

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${formatearFecha(fechaVenta(venta))}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        #${idVenta(venta)}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${cantidadProductos} unidades
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${escaparHTML(nombreMetodoVenta(venta))}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${formatoCOP(totalVentaRegistrada(venta))}
                    </h6>
                </td>

                <td>
                    <button type="button"
                        class="btn btn-sm btn-outline-secondary verDetalleVenta"
                        data-id="${idVenta(venta)}"
                        title="Ver detalle">

                        <i class="bi bi-eye"></i>

                    </button>
                </td>
            `;

            elementos.cuerpoTablaVentas.appendChild(fila);
        });
    }

    elementos.filtroFecha.addEventListener(
        "change",
        mostrarTablaVentas
    );

    elementos.filtroMedioPago.addEventListener(
        "change",
        mostrarTablaVentas
    );

    elementos.limpiarFiltros.addEventListener(
        "click",
        () => {

            elementos.filtroFecha.value = "";

            elementos.filtroMedioPago.value = "";

            mostrarTablaVentas();
        }
    );

    // =====================================================
    // 10. DETALLE DE UNA VENTA
    // =====================================================

    function mostrarDetalleVenta(id) {

        const venta = VENTAS.find(
            elemento => idVenta(elemento) === Number(id)
        );

        if (!venta) return;

        elementos.informacionVenta.innerHTML = `

            <p>
                <strong>Venta:</strong>
                #${idVenta(venta)}
            </p>

            <p>
                <strong>Fecha:</strong>
                ${formatearFecha(fechaVenta(venta))}
            </p>

            <p>
                <strong>Medio de pago:</strong>
                ${escaparHTML(nombreMetodoVenta(venta))}
            </p>

        `;

        elementos.detalleProductosVenta.innerHTML = "";

        const detalles = detallesVenta(venta);

        if (!detalles.length) {

            elementos.detalleProductosVenta.innerHTML = `
                <tr>
                    <td colspan="4" class="text-center">
                        Esta venta no tiene productos registrados.
                    </td>
                </tr>
            `;

        } else {

            detalles.forEach(detalle => {

                const nombre =
                    detalle.product_name_snapshot ||
                    detalle.name_prod ||
                    "Producto";

                const cantidad = numero(detalle.quantity);

                const precio = numero(detalle.unit_sale_price);

                const subtotal = detalle.subtotal !== undefined
                    ? numero(detalle.subtotal)
                    : cantidad * precio;

                const fila = document.createElement("tr");

                fila.innerHTML = `

                    <td>
                        ${escaparHTML(nombre)}
                    </td>

                    <td>
                        ${cantidad}
                    </td>

                    <td>
                        ${formatoCOP(precio)}
                    </td>

                    <td>
                        ${formatoCOP(subtotal)}
                    </td>

                `;

                elementos.detalleProductosVenta.appendChild(fila);
            });
        }

        elementos.totalDetalleVenta.textContent =
            formatoCOP(totalVentaRegistrada(venta));

        bootstrap.Modal
            .getOrCreateInstance($("modalMostrarVenta"))
            .show();
    }

    elementos.cuerpoTablaVentas.addEventListener(
        "click",
        evento => {

            const boton = evento.target.closest(".verDetalleVenta");

            if (!boton) return;

            mostrarDetalleVenta(boton.dataset.id);
        }
    );

    // =====================================================
    // 11. ESTADÍSTICAS: AÑOS DISPONIBLES
    // =====================================================

    function cargarAnios() {

        const anioAnterior = elementos.filtroAnioVentas.value;

        const anios = [
            ...new Set(
                ventasValidas()
                    .map(venta => fechaVenta(venta).slice(0, 4))
                    .filter(anio => /^\d{4}$/.test(anio))
            )
        ].sort((a, b) => Number(b) - Number(a));

        const anioActual = String(new Date().getFullYear());

        if (!anios.includes(anioActual)) {
            anios.unshift(anioActual);
        }

        elementos.filtroAnioVentas.innerHTML = anios
            .map(anio => `
                <option value="${anio}">${anio}</option>
            `)
            .join("");

        elementos.filtroAnioVentas.value =
            anios.includes(anioAnterior)
                ? anioAnterior
                : anioActual;
    }

    // =====================================================
    // 12. ESTADÍSTICAS POR ZONA Y PRODUCTO
    // =====================================================

    function obtenerEstadisticas(anio) {

        const ventasAnio = ventasValidas().filter(
            venta => fechaVenta(venta).slice(0, 4) === String(anio)
        );

        const porZona = {};
        const porProducto = {};

        const financiero = {};

        ventasAnio.forEach(venta => {

            const fecha = fechaVenta(venta);

            const mes = Number(fecha.slice(5, 7));

            detallesVenta(venta).forEach(detalle => {

                const cantidad = numero(detalle.quantity);

                const subtotal = detalle.subtotal !== undefined
                    ? numero(detalle.subtotal)
                    : cantidad * numero(detalle.unit_sale_price);

                const inversion =
                    cantidad * numero(detalle.unit_cost_snapshot);

                const zona =
                    detalle.zone_name_snapshot ||
                    detalle.zone_name ||
                    "Sin zona";

                const producto =
                    detalle.product_name_snapshot ||
                    detalle.name_prod ||
                    "Producto sin nombre";

                // Ventas por zona.
                porZona[zona] = (porZona[zona] || 0) + subtotal;

                // Ventas por producto.
                if (!porProducto[producto]) {
                    porProducto[producto] = 0;
                }

                porProducto[producto] += subtotal;

                // Resumen financiero por mes y zona.
                const clave = `${mes}|${zona}`;

                if (!financiero[clave]) {

                    financiero[clave] = {
                        mes,
                        zona,
                        inversion: 0,
                        venta: 0,
                        ganancia: 0
                    };
                }

                financiero[clave].inversion += inversion;

                financiero[clave].venta += subtotal;

                financiero[clave].ganancia =
                    financiero[clave].venta -
                    financiero[clave].inversion;
            });
        });

        return {
            porZona,
            porProducto,
            financiero
        };
    }

    // =====================================================
    // 13. GRÁFICOS
    // =====================================================

    function inicializarGraficos() {

        if (typeof ApexCharts === "undefined") {
            console.warn("ApexCharts no está disponible.");
            return;
        }

        graficoZonas = new ApexCharts(
            elementos.estadisticasVentasZona,
            {
                series: [{
                    name: "Ventas",
                    data: []
                }],

                chart: {
                    type: "bar",
                    height: 350,
                    toolbar: {
                        show: true
                    }
                },

                plotOptions: {
                    bar: {
                        horizontal: true,
                        borderRadius: 4
                    }
                },

                dataLabels: {
                    enabled: true,
                    formatter: valor => formatoCOP(valor)
                },

                xaxis: {
                    categories: []
                },

                tooltip: {
                    y: {
                        formatter: valor => formatoCOP(valor)
                    }
                },

                noData: {
                    text: "No hay ventas para mostrar"
                }
            }
        );

        graficoProductos = new ApexCharts(
            elementos.estadisticasVentasProducto,
            {
                series: [],

                chart: {
                    type: "bar",
                    height: 400,
                    toolbar: {
                        show: true
                    }
                },

                plotOptions: {
                    bar: {
                        horizontal: true,
                        borderRadius: 4
                    }
                },

                dataLabels: {
                    enabled: true,
                    formatter: valor => formatoCOP(valor)
                },

                xaxis: {
                    categories: []
                },

                tooltip: {
                    y: {
                        formatter: valor => formatoCOP(valor)
                    }
                },

                noData: {
                    text: "No hay ventas para mostrar"
                }
            }
        );

        graficoZonas.render();
        graficoProductos.render();
    }

    function actualizarGraficos(datos) {

        const zonas = Object.entries(datos.porZona)
            .sort((a, b) => b[1] - a[1]);

        const productos = Object.entries(datos.porProducto)
            .sort((a, b) => b[1] - a[1]);

        if (graficoZonas) {

            graficoZonas.updateOptions({
                xaxis: {
                    categories: zonas.map(item => item[0])
                }
            });

            graficoZonas.updateSeries([{
                name: "Ventas",
                data: zonas.map(item => item[1])
            }]);
        }

        if (graficoProductos) {

            graficoProductos.updateOptions({
                xaxis: {
                    categories: productos.map(item => item[0])
                }
            });

            graficoProductos.updateSeries([{
                name: "Ventas",
                data: productos.map(item => item[1])
            }]);
        }
    }

    // =====================================================
    // 14. TABLA FINANCIERA MENSUAL POR ZONA
    // =====================================================

    function mostrarResumenFinanciero(datos) {

        const meses = [
            "Enero",
            "Febrero",
            "Marzo",
            "Abril",
            "Mayo",
            "Junio",
            "Julio",
            "Agosto",
            "Septiembre",
            "Octubre",
            "Noviembre",
            "Diciembre"
        ];

        const filas = Object.values(datos.financiero)
            .sort((a, b) =>
                a.mes - b.mes ||
                a.zona.localeCompare(b.zona)
            );

        elementos.encabezadoResumenFinanciero.innerHTML = `

            <tr>
                <th>Mes</th>
                <th>Zona</th>
                <th>Inversión</th>
                <th>Venta</th>
                <th>Ganancia</th>
            </tr>

        `;

        elementos.tablaResumenFinanciero.innerHTML = "";

        if (!filas.length) {

            elementos.tablaResumenFinanciero.innerHTML = `
                <tr>
                    <td colspan="5" class="text-center textSecondary">
                        No hay información financiera para este año.
                    </td>
                </tr>
            `;

            return;
        }

        filas.forEach(fila => {

            const tr = document.createElement("tr");

            tr.innerHTML = `

                <td>
                    ${meses[fila.mes - 1]}
                </td>

                <td>
                    ${escaparHTML(fila.zona)}
                </td>

                <td>
                    ${formatoCOP(fila.inversion)}
                </td>

                <td>
                    ${formatoCOP(fila.venta)}
                </td>

                <td class="${fila.ganancia >= 0 ? "text-success" : "text-danger"} fw-semibold">
                    ${formatoCOP(fila.ganancia)}
                </td>

            `;

            elementos.tablaResumenFinanciero.appendChild(tr);
        });
    }

    // =====================================================
    // 15. ACTUALIZAR ESTADÍSTICAS
    // =====================================================

    function actualizarEstadisticas() {

        cargarAnios();

        const anio = elementos.filtroAnioVentas.value;

        const datos = obtenerEstadisticas(anio);

        actualizarGraficos(datos);

        mostrarResumenFinanciero(datos);
    }

    elementos.filtroAnioVentas.addEventListener(
        "change",
        actualizarEstadisticas
    );

    // =====================================================
    // 16. REPORTE PDF DE VENTAS
    // =====================================================

    function generarPDF() {

        const fecha = elementos.fechaGenerarVenta.value;

        if (!fecha) {
            mostrarMensaje(
                elementos.mensajeReporte,
                "Selecciona una fecha para generar el reporte."
            );

            return;
        }

        if (!window.jspdf?.jsPDF) {
            mostrarMensaje(
                elementos.mensajeReporte,
                "No se pudo cargar la librería jsPDF."
            );

            return;
        }

        const ventasFecha = ventasValidas().filter(
            venta => fechaVenta(venta) === fecha
        );

        if (!ventasFecha.length) {
            mostrarMensaje(
                elementos.mensajeReporte,
                "No hay ventas registradas para la fecha seleccionada.",
                "warning"
            );

            return;
        }

        const { jsPDF } = window.jspdf;

        const documento = new jsPDF({
            orientation: "landscape",
            unit: "mm",
            format: "a4"
        });

        const filas = [];

        ventasFecha.forEach(venta => {

            detallesVenta(venta).forEach(detalle => {

                const cantidad = numero(detalle.quantity);

                const precio = numero(detalle.unit_sale_price);

                const subtotal = detalle.subtotal !== undefined
                    ? numero(detalle.subtotal)
                    : cantidad * precio;

                filas.push([

                    `#${idVenta(venta)}`,

                    nombreMetodoVenta(venta),

                    detalle.product_name_snapshot ||
                    detalle.name_prod ||
                    "Producto",

                    detalle.zone_name_snapshot ||
                    detalle.zone_name ||
                    "Sin zona",

                    cantidad,

                    formatoCOP(precio),

                    formatoCOP(subtotal)

                ]);
            });
        });

        const totalGeneral = ventasFecha.reduce(
            (total, venta) =>
                total + totalVentaRegistrada(venta),
            0
        );

        documento.setFont("helvetica", "bold");

        documento.setFontSize(16);

        documento.text(
            "EL CASTILLO",
            14,
            15
        );

        documento.setFontSize(13);

        documento.text(
            "REPORTE DIARIO DE VENTAS",
            14,
            23
        );

        documento.setFont("helvetica", "normal");

        documento.setFontSize(10);

        documento.text(
            `Fecha: ${formatearFecha(fecha)}`,
            14,
            31
        );

        documento.text(
            `Ventas registradas: ${ventasFecha.length}`,
            14,
            37
        );

        documento.text(
            `Total vendido: ${formatoCOP(totalGeneral)}`,
            14,
            43
        );

        documento.autoTable({

            startY: 49,

            head: [[
                "Venta",
                "Medio de pago",
                "Producto",
                "Zona",
                "Cantidad",
                "Precio unitario",
                "Subtotal"
            ]],

            body: filas,

            theme: "grid",

            styles: {
                font: "helvetica",
                fontSize: 8,
                cellPadding: 2
            },

            headStyles: {
                fillColor: [70, 70, 70]
            },

            alternateRowStyles: {
                fillColor: [235, 235, 235]
            }

        });

        const nombreArchivo = `reporte_ventas_${fecha}.pdf`;

        const blob = documento.output("blob");

        const url = URL.createObjectURL(blob);

        elementos.visorPDF.src = url;

        documento.save(nombreArchivo);

        mostrarMensaje(
            elementos.mensajeReporte,
            "El reporte PDF se generó correctamente.",
            "success"
        );
    }

    elementos.btnGenerarPDF.addEventListener(
        "click",
        generarPDF
    );

    // =====================================================
    // 17. INICIALIZACIÓN
    // =====================================================

    async function iniciar() {

        try {

            mostrarMensaje(
                elementos.mensajeVenta,
                "Cargando información...",
                "secondary"
            );

            await cargarDatosDesdeBD();

            cargarMediosPago();

            mostrarTablaVentas();

            inicializarGraficos();

            actualizarEstadisticas();

            limpiarFormularioVenta();

            elementos.mensajeVenta.textContent = "";

            console.log("Módulo Ventas inicializado correctamente.");

        } catch (error) {

            console.error(
                "Error al iniciar el módulo Ventas:",
                error
            );

            elementos.cuerpoTablaVentas.innerHTML = `

                <tr>
                    <td colspan="6" class="text-center text-danger">
                        No se pudo cargar la información de ventas.
                        ${escaparHTML(error.message)}
                    </td>
                </tr>

            `;

            mostrarMensaje(
                elementos.mensajeVenta,
                error.message
            );
        }
    }

    iniciar();

});
