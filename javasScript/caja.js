
const API_CAJA = "http://localhost:3000/api/caja";

let cajaActual = null;
let movimientosCaja = [];

let modalApertura;
let modalMovimiento;
let modalCierre;

document.addEventListener("DOMContentLoaded", () => {

    // ==========================================
    // ELEMENTOS Y MODALES
    // ==========================================

    const elementoModalApertura = document.getElementById("modalAperturaCaja");
    const elementoModalMovimiento = document.getElementById("modalMovimientoCaja");
    const elementoModalCierre = document.getElementById("modalCierreCaja");

    modalApertura = new bootstrap.Modal(elementoModalApertura);
    modalMovimiento = new bootstrap.Modal(elementoModalMovimiento);
    modalCierre = new bootstrap.Modal(elementoModalCierre);

    const formAperturaCaja = document.getElementById("formAperturaCaja");
    const formMovimientoCaja = document.getElementById("formMovimientoCaja");
    const formCierreCaja = document.getElementById("formCierreCaja");

    const btnMostrarApertura = document.getElementById("btnMostrarApertura");
    const btnMostrarMovimiento = document.getElementById("btnMostrarMovimiento");
    const btnMostrarCierre = document.getElementById("btnMostrarCierre");
    const btnNuevoMovimiento = document.getElementById("btnNuevoMovimiento");

    const btnActualizarHistorialCaja = document.getElementById("btnActualizarHistorialCaja");

    // ==========================================
    // FUNCIONES GENERALES
    // ==========================================

    function mostrarMensaje(elemento, mensaje, tipo = "danger") {

        if (!elemento) return;

        elemento.innerHTML = `
            <div class="alert alert-${tipo} alert-dismissible fade show" role="alert">
                ${escaparHTML(mensaje)}
                <button type="button" class="btn-close"
                    data-bs-dismiss="alert" aria-label="Cerrar"></button>
            </div>
        `;
    }

    function limpiarMensaje(elemento) {

        if (elemento) {
            elemento.innerHTML = "";
        }
    }

    function escaparHTML(valor) {

        return String(valor ?? "").replace(/[&<>"']/g, caracter => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[caracter]);
    }

    function dinero(valor) {

        return new Intl.NumberFormat("es-CO", {
            style: "currency",
            currency: "COP",
            minimumFractionDigits: 0,
            maximumFractionDigits: 2
        }).format(Number(valor) || 0);
    }

    function obtenerFechaActual() {

        const ahora = new Date();

        const anio = ahora.getFullYear();
        const mes = String(ahora.getMonth() + 1).padStart(2, "0");
        const dia = String(ahora.getDate()).padStart(2, "0");

        return `${anio}-${mes}-${dia}`;
    }

    function formatearFecha(fecha) {

        if (!fecha) return "Sin fecha";

        const texto = String(fecha).substring(0, 10);
        const partes = texto.split("-");

        if (partes.length !== 3) return texto;

        return `${partes[2]}/${partes[1]}/${partes[0]}`;
    }

    function formatearFechaHora(fecha) {

        if (!fecha) return "Sin registro";

        const texto = String(fecha);

        const coincidencia = texto.match(
            /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/
        );

        if (!coincidencia) return texto;

        return `${coincidencia[3]}/${coincidencia[2]}/${coincidencia[1]} ${coincidencia[4]}:${coincidencia[5]}`;
    }

    function obtenerToken() {

        if (window.Auth && typeof window.Auth.obtenerToken === "function") {
            return window.Auth.obtenerToken();
        }

        return null;
    }

    async function consultarAPI(endpoint = "", opciones = {}) {

        const token = obtenerToken();

        const respuesta = await fetch(`${API_CAJA}${endpoint}`, {
            ...opciones,
            headers: {
                "Content-Type": "application/json",
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
                ...(opciones.headers || {})
            }
        });

        const datos = await respuesta.json().catch(() => ({}));

        if (!respuesta.ok) {
            throw new Error(datos.mensaje || datos.error || "No fue posible completar la solicitud.");
        }

        return datos;
    }

    function establecerEstadoCaja(abierta) {

        const estadoCaja = document.getElementById("estadoCaja");
        const cajaCerrada = document.getElementById("cajaCerrada");
        const cajaAbierta = document.getElementById("cajaAbierta");

        if (abierta) {

            estadoCaja.textContent = "Abierta";
            estadoCaja.className = "badge bg-success fs-6";

            cajaCerrada.classList.add("d-none");
            cajaAbierta.classList.remove("d-none");

        } else {

            estadoCaja.textContent = "Cerrada";
            estadoCaja.className = "badge bg-secondary fs-6";

            cajaAbierta.classList.add("d-none");
            cajaCerrada.classList.remove("d-none");
        }
    }

    // ==========================================
    // CARGAR CAJA DEL DÍA
    // ==========================================

    async function cargarCaja() {

        const mensajeCaja = document.getElementById("mensajeCaja");

        try {

            limpiarMensaje(mensajeCaja);

            const datos = await consultarAPI();

            cajaActual = datos.caja || null;
            movimientosCaja = Array.isArray(datos.movimientos)
                ? datos.movimientos
                : [];

            if (!cajaActual) {

                establecerEstadoCaja(false);

                actualizarResumenCaja(null, []);

                pintarMovimientos([]);

                return;
            }

            establecerEstadoCaja(true);

            actualizarResumenCaja(cajaActual, movimientosCaja);

            pintarMovimientos(movimientosCaja);

        } catch (error) {

            console.error("Error al consultar la caja:", error);

            mostrarMensaje(
                mensajeCaja,
                error.message || "No fue posible consultar la caja."
            );
        }
    }

    // ==========================================
    // ACTUALIZAR RESUMEN DE CAJA
    // ==========================================

    function actualizarResumenCaja(caja, movimientos) {

        const valorEfectivoInicial = document.getElementById("valorEfectivoInicial");
        const valorMovimientosNetos = document.getElementById("valorMovimientosNetos");
        const valorEfectivoEsperado = document.getElementById("valorEfectivoEsperado");

        const totalIngresosCaja = document.getElementById("totalIngresosCaja");
        const totalEgresosCaja = document.getElementById("totalEgresosCaja");

        let ingresos = 0;
        let egresos = 0;

        movimientos.forEach(movimiento => {

            const valor = Number(movimiento.amount) || 0;

            if (movimiento.movement_type === "ENT") {
                ingresos += valor;
            }

            if (movimiento.movement_type === "SAL") {
                egresos += valor;
            }
        });

        const efectivoInicial = Number(caja?.opening_cash) || 0;

        const efectivoEsperado = caja
            ? Number(caja.expected_cash ?? (efectivoInicial + ingresos - egresos))
            : 0;

        valorEfectivoInicial.textContent = dinero(efectivoInicial);

        valorMovimientosNetos.textContent = dinero(ingresos - egresos);

        valorEfectivoEsperado.textContent = dinero(efectivoEsperado);

        totalIngresosCaja.textContent = dinero(ingresos);

        totalEgresosCaja.textContent = dinero(egresos);
    }

    // ==========================================
    // PINTAR MOVIMIENTOS
    // ==========================================

    function pintarMovimientos(movimientos) {

        const tabla = document.getElementById("tablaMovimientosCaja");

        if (!movimientos.length) {

            tabla.innerHTML = `
                <tr>
                    <td colspan="4" class="text-center text-muted">
                        No hay movimientos registrados.
                    </td>
                </tr>
            `;

            return;
        }

        tabla.innerHTML = movimientos.map(movimiento => {

            const esIngreso = movimiento.movement_type === "ENT";

            const tipo = esIngreso ? "Ingreso" : "Egreso";

            const clase = esIngreso ? "text-success" : "text-danger";

            const icono = esIngreso
                ? "bi-arrow-down-circle"
                : "bi-arrow-up-circle";

            return `
                <tr>
                    <td>${escaparHTML(formatearFechaHora(movimiento.date_movement))}</td>

                    <td>
                        <span class="${clase} fw-semibold">
                            <i class="bi ${icono}"></i>
                            ${tipo}
                        </span>
                    </td>

                    <td>${escaparHTML(movimiento.description)}</td>

                    <td class="text-end fw-semibold ${clase}">
                        ${dinero(movimiento.amount)}
                    </td>
                </tr>
            `;

        }).join("");
    }

    // ==========================================
    // ABRIR MODAL DE APERTURA
    // ==========================================

    btnMostrarApertura?.addEventListener("click", () => {

        limpiarMensaje(document.getElementById("mensajeFormularioApertura"));

        formAperturaCaja.reset();

        modalApertura.show();
    });

    // ==========================================
    // REGISTRAR APERTURA DE CAJA
    // ==========================================

    formAperturaCaja?.addEventListener("submit", async evento => {

        evento.preventDefault();

        const mensaje = document.getElementById("mensajeFormularioApertura");
        const boton = document.getElementById("btnAbrirCaja");

        try {

            limpiarMensaje(mensaje);

            const efectivoInicial = Number(
                document.getElementById("efectivoInicialCaja").value
            );

            const notas = document.getElementById("notasAperturaCaja").value.trim();

            if (!Number.isFinite(efectivoInicial) || efectivoInicial < 0) {
                throw new Error("El efectivo inicial no es válido.");
            }

            boton.disabled = true;

            await consultarAPI("/abrir", {
                method: "POST",
                body: JSON.stringify({
                    opening_cash: efectivoInicial,
                    notes: notas
                })
            });

            modalApertura.hide();

            formAperturaCaja.reset();

            mostrarMensaje(
                document.getElementById("mensajeCaja"),
                "La caja se abrió correctamente.",
                "success"
            );

            await cargarCaja();

        } catch (error) {

            console.error("Error al abrir caja:", error);

            mostrarMensaje(mensaje, error.message);

        } finally {

            boton.disabled = false;
        }
    });

    // ==========================================
    // ABRIR MODAL DE MOVIMIENTO
    // ==========================================

    function abrirModalMovimiento() {

        limpiarMensaje(document.getElementById("mensajeFormularioMovimiento"));

        formMovimientoCaja.reset();

        modalMovimiento.show();
    }

    btnMostrarMovimiento?.addEventListener("click", abrirModalMovimiento);

    btnNuevoMovimiento?.addEventListener("click", abrirModalMovimiento);

    // ==========================================
    // REGISTRAR MOVIMIENTO MANUAL
    // ==========================================

    formMovimientoCaja?.addEventListener("submit", async evento => {

        evento.preventDefault();

        const mensaje = document.getElementById("mensajeFormularioMovimiento");
        const boton = document.getElementById("btnGuardarMovimiento");

        try {

            limpiarMensaje(mensaje);

            const tipo = document.getElementById("tipoMovimientoCaja").value;

            const valor = Number(
                document.getElementById("valorMovimientoCaja").value
            );

            const descripcion = document.getElementById(
                "descripcionMovimientoCaja"
            ).value.trim();

            if (!["ENT", "SAL"].includes(tipo)) {
                throw new Error("Selecciona un tipo de movimiento válido.");
            }

            if (!Number.isFinite(valor) || valor <= 0) {
                throw new Error("El valor del movimiento debe ser mayor que cero.");
            }

            if (!descripcion) {
                throw new Error("Debes escribir una descripción.");
            }

            boton.disabled = true;

            await consultarAPI("/movimientos", {
                method: "POST",
                body: JSON.stringify({
                    movement_type: tipo,
                    amount: valor,
                    description: descripcion
                })
            });

            modalMovimiento.hide();

            formMovimientoCaja.reset();

            await cargarCaja();

            mostrarMensaje(
                document.getElementById("mensajeMovimientosCaja"),
                "El movimiento se registró correctamente.",
                "success"
            );

        } catch (error) {

            console.error("Error al registrar movimiento:", error);

            mostrarMensaje(mensaje, error.message);

        } finally {

            boton.disabled = false;
        }
    });

    // ==========================================
    // ABRIR MODAL DE CIERRE
    // ==========================================

    btnMostrarCierre?.addEventListener("click", () => {

        limpiarMensaje(document.getElementById("mensajeFormularioCierre"));

        formCierreCaja.reset();

        const esperado = Number(cajaActual?.expected_cash) || 0;

        document.getElementById("efectivoEsperadoCierreModal").value =
            dinero(esperado);

        modalCierre.show();
    });

    // ==========================================
    // CERRAR CAJA
    // ==========================================

    formCierreCaja?.addEventListener("submit", async evento => {

        evento.preventDefault();

        const mensaje = document.getElementById("mensajeFormularioCierre");
        const boton = document.getElementById("btnCerrarCaja");

        try {

            limpiarMensaje(mensaje);

            const efectivoContado = Number(
                document.getElementById("efectivoContadoCaja").value
            );

            const notas = document.getElementById("notasCierreCaja").value.trim();

            if (!Number.isFinite(efectivoContado) || efectivoContado < 0) {
                throw new Error("El efectivo contado no es válido.");
            }

            boton.disabled = true;

            const resultado = await consultarAPI("/cerrar", {
                method: "POST",
                body: JSON.stringify({
                    counted_cash: efectivoContado,
                    notes: notas
                })
            });

            modalCierre.hide();

            const esperado = Number(resultado.expected_cash) || 0;
            const contado = Number(resultado.counted_cash) || 0;
            const diferencia = Number(resultado.difference_cash) || 0;

            document.getElementById("cierreEfectivoEsperado").textContent =
                dinero(esperado);

            document.getElementById("cierreEfectivoContado").textContent =
                dinero(contado);

            const elementoDiferencia = document.getElementById("cierreDiferencia");

            elementoDiferencia.textContent = dinero(diferencia);

            elementoDiferencia.className = diferencia === 0
                ? "h5 fw-semibold text-success"
                : "h5 fw-semibold text-danger";

            document.getElementById("resumenCajaCerrada").classList.remove("d-none");

            await cargarCaja();

            mostrarMensaje(
                document.getElementById("mensajeCaja"),
                "La caja se cerró correctamente.",
                "success"
            );

            await cargarHistorialCaja();

        } catch (error) {

            console.error("Error al cerrar caja:", error);

            mostrarMensaje(mensaje, error.message);

        } finally {

            boton.disabled = false;
        }
    });

    // ==========================================
    // CARGAR HISTORIAL DE CAJAS
    // ==========================================

    async function cargarHistorialCaja() {

        const tabla = document.getElementById("tablaHistorialCaja");
        const mensaje = document.getElementById("mensajeHistorialCaja");

        try {

            limpiarMensaje(mensaje);

            tabla.innerHTML = `
                <tr>
                    <td colspan="8" class="text-center text-muted">
                        Consultando historial...
                    </td>
                </tr>
            `;

            const datos = await consultarAPI("/historial");

            const historial = Array.isArray(datos.historial)
                ? datos.historial
                : [];

            if (!historial.length) {

                tabla.innerHTML = `
                    <tr>
                        <td colspan="8" class="text-center text-muted">
                            No hay cajas registradas.
                        </td>
                    </tr>
                `;

                return;
            }

            tabla.innerHTML = historial.map((caja, indice) => {

                const idDetalle = `detalleCaja${indice}`;

                const abierta = caja.status_cash === "OP";

                const estado = abierta ? "Abierta" : "Cerrada";

                const claseEstado = abierta ? "bg-success" : "bg-secondary";

                const ventas = Number(caja.total_ventas) || 0;

                const esperado = caja.expected_cash == null
                    ? null
                    : Number(caja.expected_cash);

                const contado = caja.counted_cash == null
                    ? null
                    : Number(caja.counted_cash);

                const diferencia = caja.difference_cash == null
                    ? null
                    : Number(caja.difference_cash);

                const ventasPorMedio = Array.isArray(caja.ventas_por_medio)
                    ? caja.ventas_por_medio
                    : [];

                let totalEfectivo = 0;
                let totalOtrosMedios = 0;

                const detalleMedios = ventasPorMedio.map(venta => {

                    const nombreMedio = String(
                        venta.medio_pago || "Sin identificar"
                    );

                    const total = Number(venta.total_vendido) || 0;

                    const cantidad = Number(venta.cantidad_ventas) || 0;

                    if (nombreMedio.trim().toLowerCase() === "efectivo") {
                        totalEfectivo += total;
                    } else {
                        totalOtrosMedios += total;
                    }

                    return `
                        <tr>
                            <td>${escaparHTML(nombreMedio)}</td>
                            <td class="text-center">${cantidad}</td>
                            <td class="text-end">${dinero(total)}</td>
                        </tr>
                    `;

                }).join("");

                const fechaApertura = formatearFechaHora(caja.opened_at);
                const fechaCierre = caja.closed_at
                    ? formatearFechaHora(caja.closed_at)
                    : "Pendiente";

                const totalEntradas = Number(caja.total_entradas) || 0;
                const totalSalidas = Number(caja.total_salidas) || 0;

                return `
                    <tr>
                        <td>${escaparHTML(formatearFecha(caja.cash_date))}</td>

                        <td>
                            <span class="badge ${claseEstado}">
                                ${estado}
                            </span>
                        </td>

                        <td class="text-end">
                            ${dinero(caja.opening_cash)}
                        </td>

                        <td class="text-end fw-semibold">
                            ${dinero(ventas)}
                        </td>

                        <td class="text-end">
                            ${esperado === null ? "—" : dinero(esperado)}
                        </td>

                        <td class="text-end">
                            ${contado === null ? "—" : dinero(contado)}
                        </td>

                        <td class="text-end">
                            ${diferencia === null ? "—" : dinero(diferencia)}
                        </td>

                        <td>
                            <button class="btn btn-sm btn-outline-secondary"
                                type="button"
                                data-bs-toggle="collapse"
                                data-bs-target="#${idDetalle}"
                                aria-expanded="false"
                                aria-controls="${idDetalle}">
                                <i class="bi bi-eye"></i> Ver
                            </button>
                        </td>
                    </tr>

                    <tr class="collapse" id="${idDetalle}">
                        <td colspan="8">

                            <div class="border rounded p-3 my-2">

                                <h3 class="h6 textSecondary fw-semibold">
                                    Detalle de la caja
                                </h3>

                                <div class="row g-3 mb-3">

                                    <div class="col-md-6">
                                        <p class="mb-1 textSecondary">
                                            Apertura
                                        </p>
                                        <strong>${escaparHTML(fechaApertura)}</strong>
                                    </div>

                                    <div class="col-md-6">
                                        <p class="mb-1 textSecondary">
                                            Cierre
                                        </p>
                                        <strong>${escaparHTML(fechaCierre)}</strong>
                                    </div>

                                </div>

                                <h4 class="h6 textSecondary fw-semibold">
                                    Ventas por medio de pago
                                </h4>

                                <div class="table-responsive">
                                    <table class="table table-sm">
                                        <thead>
                                            <tr>
                                                <th>Medio de pago</th>
                                                <th class="text-center">Cantidad</th>
                                                <th class="text-end">Total vendido</th>
                                            </tr>
                                        </thead>

                                        <tbody>
                                            ${detalleMedios || `
                                                <tr>
                                                    <td colspan="3" class="text-center text-muted">
                                                        No hay ventas registradas.
                                                    </td>
                                                </tr>
                                            `}
                                        </tbody>
                                    </table>
                                </div>

                                <div class="row g-3 mb-3">

                                    <div class="col-md-4">
                                        <p class="textSecondary mb-1">
                                            Ventas en efectivo
                                        </p>
                                        <strong>${dinero(totalEfectivo)}</strong>
                                    </div>

                                    <div class="col-md-4">
                                        <p class="textSecondary mb-1">
                                            Ventas por otros medios
                                        </p>
                                        <strong>${dinero(totalOtrosMedios)}</strong>
                                    </div>

                                    <div class="col-md-4">
                                        <p class="textSecondary mb-1">
                                            Total de ventas
                                        </p>
                                        <strong>${dinero(ventas)}</strong>
                                    </div>

                                </div>

                                <h4 class="h6 textSecondary fw-semibold">
                                    Movimientos manuales
                                </h4>

                                <div class="row g-3 mb-3">

                                    <div class="col-md-6">
                                        <p class="textSecondary mb-1">
                                            Ingresos
                                        </p>
                                        <strong class="text-success">
                                            ${dinero(totalEntradas)}
                                        </strong>
                                    </div>

                                    <div class="col-md-6">
                                        <p class="textSecondary mb-1">
                                            Egresos
                                        </p>
                                        <strong class="text-danger">
                                            ${dinero(totalSalidas)}
                                        </strong>
                                    </div>

                                </div>

                                <div class="mb-2">
                                    <p class="textSecondary mb-1">
                                        Observaciones
                                    </p>

                                    <span>
                                        ${escaparHTML(caja.notes || "Sin observaciones.")}
                                    </span>
                                </div>

                            </div>

                        </td>
                    </tr>
                `;

            }).join("");

        } catch (error) {

            console.error("Error al cargar historial:", error);

            tabla.innerHTML = `
                <tr>
                    <td colspan="8" class="text-center text-muted">
                        No fue posible cargar el historial.
                    </td>
                </tr>
            `;

            mostrarMensaje(mensaje, error.message);
        }
    }

    // ==========================================
    // EVENTOS DEL HISTORIAL
    // ==========================================

    btnActualizarHistorialCaja?.addEventListener("click", () => {
        cargarHistorialCaja();
    });

    const pestañaHistorial = document.getElementById("historial-caja-tab");

    pestañaHistorial?.addEventListener("shown.bs.tab", () => {
        cargarHistorialCaja();
    });

    // ==========================================
    // INICIALIZACIÓN
    // ==========================================

    const fechaActualCaja = document.getElementById("fechaActualCaja");

    if (fechaActualCaja) {
        fechaActualCaja.textContent = formatearFecha(obtenerFechaActual());
    }

    cargarCaja();

});
