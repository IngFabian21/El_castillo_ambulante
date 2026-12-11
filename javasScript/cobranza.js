
/* ==========================================================
   MÓDULO DE COBRANZA
   Deudas, abonos y facturación
   Los datos se consultan desde MySQL mediante la API.
========================================================== */

document.addEventListener("DOMContentLoaded", function () {

    /* =====================================================
       1. ELEMENTOS HTML
    ===================================================== */

    const tablaDeudasAbonos = document.getElementById("tablaDeudasAbonos");
    const filtroEstadoCobro = document.getElementById("filtroEstadoCobro");

    const formRegistrarAbono = document.getElementById("formRegistrarAbono");
    const modalAbonarCliente = document.getElementById("modalAbonarCliente");

    const filtroFechaFactura = document.getElementById("filtroFechaFactura");
    const filtroClienteFactura = document.getElementById("filtroClienteFactura");
    const btnBuscarFacturas = document.getElementById("btnBuscarFacturas");

    const tablaFacturas = document.getElementById("tablaFacturas");
    const modalFactura = document.getElementById("modalFactura");
    const btnDescargarFactura = document.getElementById("btnDescargarFactura");


    /* =====================================================
       2. VALIDAR ELEMENTOS
    ===================================================== */

    if (
        !tablaDeudasAbonos ||
        !filtroEstadoCobro ||
        !formRegistrarAbono ||
        !modalAbonarCliente ||
        !filtroFechaFactura ||
        !filtroClienteFactura ||
        !btnBuscarFacturas ||
        !tablaFacturas ||
        !modalFactura ||
        !btnDescargarFactura
    ) {
        console.error("No se encontraron todos los elementos HTML de Cobranza.");
        return;
    }


    /* =====================================================
       3. VARIABLES
    ===================================================== */

    const API_COBRANZA = "http://localhost:3000/api/cobranza";

    let deudas = [];
    let facturas = [];

    let facturaSeleccionada = null;


    /* =====================================================
       4. CONSULTAS A LA API
    ===================================================== */

    async function consultarAPI(url, opciones = {}) {

        const token = Auth.obtenerToken();

        if (!token) {
            throw new Error("No se encontró el token de autenticación.");
        }

        const respuesta = await fetch(url, {
            ...opciones,
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${token}`,
                ...(opciones.headers || {})
            }
        });

        const datos = await respuesta.json();

        if (!respuesta.ok) {
            throw new Error(datos.mensaje || datos.error || "Error al consultar la información.");
        }

        return datos;
    }


    function obtenerLista(datos) {

        if (Array.isArray(datos)) return datos;

        if (Array.isArray(datos.datos)) return datos.datos;

        if (Array.isArray(datos.resultado)) return datos.resultado;

        return [];
    }


    /* =====================================================
       5. FORMATO DE MONEDA
    ===================================================== */

    function formatoCOP(valor) {

        return new Intl.NumberFormat("es-CO", {
            style: "currency",
            currency: "COP",
            maximumFractionDigits: 0
        }).format(Number(valor) || 0);

    }


    /* =====================================================
       6. FORMATO DE FECHA
    ===================================================== */

    function formatoFecha(fecha) {

        if (!fecha) return "";

        const [anio, mes, dia] = String(fecha).split("-");

        return `${dia}-${mes}-${anio}`;

    }


    function obtenerFechaActual() {

        const hoy = new Date();

        return new Date(
            hoy.getTime() - hoy.getTimezoneOffset() * 60000
        ).toISOString().split("T")[0];

    }


    /* =====================================================
       7. CARGAR INFORMACIÓN DESDE MYSQL
    ===================================================== */

    async function cargarDatosDesdeBD() {

        try {

            const [respuestaDeudas, respuestaFacturas] = await Promise.all([

                consultarAPI(API_COBRANZA),

                consultarAPI(`${API_COBRANZA}/facturas`)

            ]);

            deudas = obtenerLista(respuestaDeudas).map(registro => ({

                ...registro,

                id_order: Number(registro.id_order),

                id_cliente: Number(registro.id_cliente),

                sale_value: Number(registro.sale_value) || 0,

                collection_value: Number(registro.collection_value) || 0,

                saldo: Number(registro.saldo) || 0

            }));


            facturas = obtenerLista(respuestaFacturas).map(factura => ({

                ...factura,

                id_order: Number(factura.id_order),

                id_cliente: Number(factura.id_cliente),

                sale_value: Number(factura.sale_value) || 0,

                detalles: Array.isArray(factura.detalles)
                    ? factura.detalles
                    : []

            }));


            cargarClientesFactura();

            mostrarDeudasAbonos();

            mostrarFacturas();

        } catch (error) {

            console.error("Error cargando información de cobranza:", error);

            alert(`No se pudo cargar la información de cobranza: ${error.message}`);

        }

    }


    /* =====================================================
       8. OBTENER NOMBRE DEL CLIENTE
    ===================================================== */

    function obtenerNombreCliente(idCliente) {

        const factura = facturas.find(registro =>
            Number(registro.id_cliente) === Number(idCliente)
        );

        if (factura) return factura.name_ctl;

        const deuda = deudas.find(registro =>
            Number(registro.id_cliente) === Number(idCliente)
        );

        return deuda ? deuda.name_ctl : "Cliente no encontrado";

    }


    /* =====================================================
       9. RESUMEN GENERAL DE DEUDAS POR CLIENTE
    ===================================================== */

    function obtenerResumenCliente(idCliente) {

        const registros = deudas.filter(registro =>
            Number(registro.id_cliente) === Number(idCliente)
        );

        return {

            totalFacturado: registros.reduce(
                (total, registro) => total + registro.sale_value,
                0
            ),

            totalAbonado: registros.reduce(
                (total, registro) => total + registro.collection_value,
                0
            ),

            deudaPendiente: registros.reduce(
                (total, registro) => total + registro.saldo,
                0
            ),

            facturasPendientes: registros.filter(registro =>
                registro.saldo > 0
            ).length

        };

    }


    /* =====================================================
       10. MOSTRAR TABLA DE DEUDAS Y ABONOS
    ===================================================== */

    function mostrarDeudasAbonos() {

        const filtro = filtroEstadoCobro.value;

        let registros = [...deudas];

        if (filtro !== "TODOS") {

            registros = registros.filter(registro =>
                registro.status_cllt === filtro
            );

        }

        registros.sort((a, b) =>
            String(b.date_ord).localeCompare(String(a.date_ord))
        );

        tablaDeudasAbonos.innerHTML = "";

        if (registros.length === 0) {

            tablaDeudasAbonos.innerHTML = `
                <tr>
                    <td colspan="7" class="text-center textSecondary fw-semibold">
                        No se encontraron registros.
                    </td>
                </tr>
            `;

            return;

        }


        registros.forEach(factura => {

            const nombre = obtenerNombreCliente(factura.id_cliente);

            let estadoTexto = "";
            let claseEstado = "";

            switch (factura.status_cllt) {

                case "PA":
                    estadoTexto = "Pagado";
                    claseEstado = "text-success";
                    break;

                case "AB":
                    estadoTexto = "Abono parcial";
                    claseEstado = "text-warning";
                    break;

                case "PE":
                    estadoTexto = "Debe";
                    claseEstado = "text-danger";
                    break;

                default:
                    estadoTexto = "Sin estado";
                    claseEstado = "textSecondary";

            }


            const botonAbono = factura.saldo > 0
                ? `
                    <button type="button"
                        class="btn btn-link btnAbrirAbono"
                        data-id="${factura.id_cliente}"
                        data-order="${factura.id_order}"
                        title="Agregar abono al cliente">

                        <i class="bi bi-receipt"></i>

                    </button>
                `
                : `<span class="textSecondary">---</span>`;


            tablaDeudasAbonos.innerHTML += `

                <tr>

                    <td>
                        <h6 class="textSecondary fw-semibold">
                            ${factura.id_order}
                        </h6>
                    </td>

                    <td>
                        <h6 class="textSecondary fw-semibold">
                            ${nombre}
                        </h6>
                    </td>

                    <td>
                        <h6 class="textSecondary fw-semibold">
                            ${formatoCOP(factura.sale_value)}
                        </h6>
                    </td>

                    <td>
                        <h6 class="textSecondary fw-semibold">
                            ${formatoCOP(factura.collection_value)}
                        </h6>
                    </td>

                    <td>
                        <h6 class="${factura.saldo > 0 ? "text-danger" : "textSecondary"} fw-semibold">
                            ${formatoCOP(factura.saldo)}
                        </h6>
                    </td>

                    <td>
                        <h6 class="${claseEstado} fw-semibold">
                            ${estadoTexto}
                        </h6>
                    </td>

                    <td>
                        ${botonAbono}
                    </td>

                </tr>

            `;

        });

    }


    /* =====================================================
       11. FILTRAR DEUDAS POR ESTADO
    ===================================================== */

    filtroEstadoCobro.addEventListener("change", mostrarDeudasAbonos);


    /* =====================================================
       12. ABRIR MODAL DE ABONO GENERAL DEL CLIENTE
    ===================================================== */

    tablaDeudasAbonos.addEventListener("click", function (e) {

        const boton = e.target.closest(".btnAbrirAbono");

        if (!boton) return;

        const idCliente = Number(boton.dataset.id);

        const resumen = obtenerResumenCliente(idCliente);

        if (resumen.deudaPendiente <= 0) {

            alert("Este cliente no tiene deudas pendientes.");

            return;

        }

        facturaSeleccionada = idCliente;


        // Identificador del cliente
        document.getElementById("idClienteAbono").value = idCliente;

        // Se conserva el campo oculto por compatibilidad con el HTML.
        // El abono ya no se limita a una factura específica.
        document.getElementById("idOrderAbono").value = "";


        // Información del cliente
        document.getElementById("nombreClienteAbono").textContent =
            obtenerNombreCliente(idCliente);


        // Cantidad de facturas pendientes
        document.getElementById("numeroFacturaAbono").textContent =
            resumen.facturasPendientes;


        // Valores generales del cliente
        document.getElementById("ventaClienteAbono").textContent =
            formatoCOP(resumen.totalFacturado);

        document.getElementById("abonadoClienteAbono").textContent =
            formatoCOP(resumen.totalAbonado);

        document.getElementById("saldoClienteAbono").textContent =
            formatoCOP(resumen.deudaPendiente);


        // Fecha actual
        document.getElementById("fechaAbono").value =
            obtenerFechaActual();


        // Limpiar valor anterior
        const inputAbono = document.getElementById("valorNuevoAbono");

        inputAbono.value = "";
        inputAbono.max = resumen.deudaPendiente;


        // Mostrar modal
        bootstrap.Modal.getOrCreateInstance(
            modalAbonarCliente
        ).show();

    });


    /* =====================================================
       13. REGISTRAR ABONO GENERAL DEL CLIENTE
    ===================================================== */

    formRegistrarAbono.addEventListener("submit", async function (e) {

        e.preventDefault();

        const idCliente = Number(
            document.getElementById("idClienteAbono").value
        );

        const fecha = document.getElementById("fechaAbono").value;

        const valorAbono = Number(
            document.getElementById("valorNuevoAbono").value
        );


        // Validaciones básicas
        if (
            !idCliente ||
            !fecha ||
            !Number.isFinite(valorAbono) ||
            valorAbono <= 0
        ) {

            alert("Verifica la fecha y el valor del abono.");

            return;

        }


        if (fecha > obtenerFechaActual()) {

            alert("La fecha del abono no puede ser futura.");

            return;

        }


        // Consultar deuda total actual del cliente
        const resumen = obtenerResumenCliente(idCliente);

        if (resumen.deudaPendiente <= 0) {

            alert("Este cliente no tiene deudas pendientes.");

            return;

        }


        if (valorAbono > resumen.deudaPendiente) {

            alert(
                `El abono no puede superar la deuda pendiente de ${formatoCOP(resumen.deudaPendiente)}.`
            );

            return;

        }


        const botonGuardar = formRegistrarAbono.querySelector(
            'button[type="submit"]'
        );

        if (botonGuardar) botonGuardar.disabled = true;


        try {

            const respuesta = await consultarAPI(`${API_COBRANZA}/abonos`, {

                method: "POST",

                body: JSON.stringify({

                    id_cliente: idCliente,

                    date_payment: fecha,

                    amount_payment: valorAbono

                })

            });


            // Actualizar información desde MySQL
            await cargarDatosDesdeBD();


            // Cerrar modal
            formRegistrarAbono.reset();

            facturaSeleccionada = null;

            bootstrap.Modal.getOrCreateInstance(
                modalAbonarCliente
            ).hide();


            alert(
                respuesta.mensaje || "Abono registrado correctamente."
            );


        } catch (error) {

            console.error("Error registrando abono:", error);

            alert(`No se pudo registrar el abono: ${error.message}`);

        } finally {

            if (botonGuardar) botonGuardar.disabled = false;

        }

    });


    /* =====================================================
       14. CARGAR CLIENTES EN FILTRO DE FACTURAS
    ===================================================== */

    function cargarClientesFactura() {

        const seleccionActual = filtroClienteFactura.value;

        filtroClienteFactura.innerHTML = `
            <option value="">Todos los clientes</option>
        `;

        const clientes = new Map();

        facturas.forEach(factura => {

            clientes.set(
                Number(factura.id_cliente),
                factura.name_ctl
            );

        });

        clientes.forEach((nombre, id) => {

            filtroClienteFactura.innerHTML += `

                <option value="${id}">
                    ${nombre}
                </option>

            `;

        });

        filtroClienteFactura.value = seleccionActual;

    }


    /* =====================================================
       15. MOSTRAR FACTURAS
    ===================================================== */

    function mostrarFacturas(listaFacturas = facturas) {

        tablaFacturas.innerHTML = "";

        if (listaFacturas.length === 0) {

            tablaFacturas.innerHTML = `

                <tr>
                    <td colspan="4"
                        class="text-center textSecondary fw-semibold">
                        No se encontraron facturas.
                    </td>
                </tr>

            `;

            return;

        }


        listaFacturas.forEach(factura => {

            tablaFacturas.innerHTML += `

                <tr>

                    <td>
                        <h6 class="textSecondary fw-semibold">
                            ${formatoFecha(factura.date_ord)}
                        </h6>
                    </td>

                    <td>
                        <h6 class="textSecondary fw-semibold">
                            ${factura.name_ctl}
                        </h6>
                    </td>

                    <td>
                        <h6 class="textSecondary fw-semibold">
                            ${formatoCOP(factura.sale_value)}
                        </h6>
                    </td>

                    <td>

                        <button type="button"
                            class="btn btn-link btnVerFactura"
                            data-id="${factura.id_order}"
                            title="Ver factura">

                            <i class="bi bi-eye"></i>

                        </button>

                    </td>

                </tr>

            `;

        });

    }


    /* =====================================================
       16. FILTRAR FACTURAS
    ===================================================== */

    function filtrarFacturas() {

        const fecha = filtroFechaFactura.value;

        const idCliente = filtroClienteFactura.value;

        let facturasFiltradas = [...facturas];


        // Filtro por fecha
        if (fecha !== "") {

            facturasFiltradas = facturasFiltradas.filter(factura =>
                factura.date_ord === fecha
            );

        }


        // Filtro por cliente
        if (idCliente !== "") {

            facturasFiltradas = facturasFiltradas.filter(factura =>
                Number(factura.id_cliente) === Number(idCliente)
            );

        }


        // Ordenar por fecha descendente
        facturasFiltradas.sort((a, b) =>
            String(b.date_ord).localeCompare(String(a.date_ord))
        );


        mostrarFacturas(facturasFiltradas);

    }


    btnBuscarFacturas.addEventListener("click", filtrarFacturas);


    /* =====================================================
       17. OBTENER INFORMACIÓN DE UNA FACTURA
    ===================================================== */

    function obtenerDatosFactura(idPedido) {

        return facturas.find(factura =>
            Number(factura.id_order) === Number(idPedido)
        ) || null;

    }


    /* =====================================================
       18. ABRIR MODAL DE FACTURA
    ===================================================== */

    tablaFacturas.addEventListener("click", function (e) {

        const boton = e.target.closest(".btnVerFactura");

        if (!boton) return;

        const idPedido = Number(boton.dataset.id);

        const datos = obtenerDatosFactura(idPedido);

        if (!datos) return;

        facturaSeleccionada = datos;


        // Encabezado
        document.getElementById("numeroFactura").textContent =
            datos.id_order;

        document.getElementById("fechaFactura").textContent =
            formatoFecha(datos.date_ord);


        // Cliente
        document.getElementById("nombreClienteFactura").textContent =
            datos.name_ctl || "Cliente no encontrado";

        document.getElementById("direccionClienteFactura").textContent =
            datos.address_ctl || "";


        // Título del modal
        document.getElementById("tituloModalFactura").textContent =
            `Factura #${datos.id_order}`;


        // Detalles
        const tablaDetalle = document.getElementById("detalleFactura");

        tablaDetalle.innerHTML = "";

        datos.detalles.forEach(detalle => {

            const cantidad = Number(detalle.lot) || 0;

            const precio = Number(detalle.unit_price) || 0;

            const subtotal = detalle.subtotal !== undefined
                ? Number(detalle.subtotal)
                : cantidad * precio;


            tablaDetalle.innerHTML += `

                <tr>

                    <td class="textSecondary fw-semibold">
                        ${detalle.name_ref || "Referencia no encontrada"}
                    </td>

                    <td class="textSecondary fw-semibold">
                        ${cantidad}
                    </td>

                    <td class="textSecondary fw-semibold">
                        ${formatoCOP(subtotal)}
                    </td>

                </tr>

            `;

        });


        // Total oficial
        document.getElementById("totalFactura").textContent =
            formatoCOP(datos.sale_value);


        // Mostrar modal
        bootstrap.Modal.getOrCreateInstance(
            modalFactura
        ).show();

    });


    /* =====================================================
       19. DESCARGAR FACTURA PDF
    ===================================================== */

    btnDescargarFactura.addEventListener("click", function () {

        if (!facturaSeleccionada || typeof facturaSeleccionada !== "object") return;


        // Comprobar jsPDF
        if (!window.jspdf || !window.jspdf.jsPDF) {

            alert("No se pudo cargar jsPDF. Verifica la ruta de la librería.");

            return;

        }


        const { jsPDF } = window.jspdf;

        const doc = new jsPDF();

        const factura = facturaSeleccionada;


        /* ================================================
           ENCABEZADO
        ================================================ */

        doc.setFontSize(18);

        doc.text("La fabrica de la empanada", 14, 20);

        doc.setFontSize(11);

        doc.text("NIT#", 14, 28);


        doc.setFontSize(15);

        doc.text(
            `Factura #${factura.id_order}`,
            196,
            20,
            { align: "right" }
        );


        doc.setFontSize(11);

        doc.text(
            `Fecha: ${formatoFecha(factura.date_ord)}`,
            196,
            28,
            { align: "right" }
        );


        /* ================================================
           CLIENTE
        ================================================ */

        doc.setFontSize(13);

        doc.text("Cliente", 14, 45);

        doc.setFontSize(11);

        doc.text(
            factura.name_ctl || "Cliente no encontrado",
            14,
            53
        );

        doc.text(
            factura.address_ctl || "",
            14,
            60
        );


        /* ================================================
           DETALLES DE PRODUCTOS
        ================================================ */

        const filas = factura.detalles.map(detalle => {

            const cantidad = Number(detalle.lot) || 0;

            const precio = Number(detalle.unit_price) || 0;

            const subtotal = detalle.subtotal !== undefined
                ? Number(detalle.subtotal)
                : cantidad * precio;

            return [

                detalle.name_ref || "Referencia no encontrada",

                cantidad,

                formatoCOP(subtotal)

            ];

        });


        /* ================================================
           TABLA PDF
        ================================================ */

        if (typeof doc.autoTable !== "function") {

            alert("No se pudo cargar el complemento AutoTable.");

            return;

        }


        doc.autoTable({

            startY: 70,

            head: [
                ["Referencia", "Cantidad", "Valor"]
            ],

            body: filas,

            theme: "grid",

            styles: {
                fontSize: 10,
                cellPadding: 4
            },

            headStyles: {
                fontStyle: "bold"
            }

        });


        /* ================================================
           TOTAL
        ================================================ */

        const posicionTotal = doc.lastAutoTable.finalY + 12;

        doc.setFontSize(12);

        doc.setFont(undefined, "bold");

        doc.text(
            `Valor total: ${formatoCOP(factura.sale_value)}`,
            196,
            posicionTotal,
            { align: "right" }
        );


        /* ================================================
           DESCARGAR
        ================================================ */

        doc.save(
            `Factura_${factura.id_order}.pdf`
        );

    });


    /* =====================================================
       20. INICIALIZAR MÓDULO
    ===================================================== */

    cargarDatosDesdeBD();


    /* =====================================================
       21. FUNCIONES GLOBALES
    ===================================================== */

    window.actualizarTablaDeudasAbonos = cargarDatosDesdeBD;

    window.actualizarTablaFacturas = cargarDatosDesdeBD;

});
