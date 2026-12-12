
/* ==========================================================
   ECONOMÍA - EL CASTILLO
   Datos consultados y registrados mediante la API de MySQL.
   API: http://localhost:3000/api/economia
========================================================== */

document.addEventListener("DOMContentLoaded", async function () {

    // =====================================================
    // 1. CONFIGURACIÓN Y ELEMENTOS GENERALES
    // =====================================================

    const API_ECONOMIA = "http://localhost:3000/api/economia";

    let conceptosEconomia = [];
    let movimientosEconomia = [];
    let graficaEconomia = null;

    const obtenerToken = () => {

        if (!window.Auth || typeof Auth.obtenerToken !== "function") {
            throw new Error("No se encontró el sistema de autenticación.");
        }

        const token = Auth.obtenerToken();

        if (!token) {
            throw new Error("La sesión ha expirado. Inicia sesión nuevamente.");
        }

        return token;
    };

    async function consultarAPI(ruta, opciones = {}) {

        const token = obtenerToken();

        const configuracion = {
            ...opciones,
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${token}`,
                ...(opciones.headers || {})
            }
        };

        const respuesta = await fetch(`${API_ECONOMIA}${ruta}`, configuracion);

        let datos = {};

        try {
            datos = await respuesta.json();
        } catch {
            datos = {};
        }

        if (!respuesta.ok) {
            throw new Error(
                datos.mensaje || `Error en la solicitud (${respuesta.status}).`
            );
        }

        return datos;
    }

    function mostrarMensaje(mensaje, tipo = "success") {
        alert(mensaje);
    }

    function formatoCOPEconomia(valor) {

        return new Intl.NumberFormat("es-CO", {
            style: "currency",
            currency: "COP",
            maximumFractionDigits: 0
        }).format(Number(valor) || 0);
    }

    function formatoFechaEconomia(fecha) {

        if (!fecha) return "";

        const texto = String(fecha).substring(0, 10);
        const partes = texto.split("-");

        if (partes.length !== 3) return texto;

        return `${partes[2]}/${partes[1]}/${partes[0]}`;
    }

    function obtenerFechaLocal() {

        const fecha = new Date();

        const anio = fecha.getFullYear();
        const mes = String(fecha.getMonth() + 1).padStart(2, "0");
        const dia = String(fecha.getDate()).padStart(2, "0");

        return `${anio}-${mes}-${dia}`;
    }

    function obtenerMesActual() {
        return obtenerFechaLocal().substring(0, 7);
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

    function obtenerConceptoPorId(id) {

        return conceptosEconomia.find(
            concepto => Number(concepto.id_concept) === Number(id)
        );
    }

    function obtenerTipoTexto(tipo) {
        return tipo === "IN" ? "Ingreso" : "Egreso";
    }

    function obtenerColorTipo(tipo) {
        return tipo === "IN" ? "success" : "danger";
    }

    const nombresMeses = [
        "Enero", "Febrero", "Marzo", "Abril",
        "Mayo", "Junio", "Julio", "Agosto",
        "Septiembre", "Octubre", "Noviembre", "Diciembre"
    ];

    // =====================================================
    // 2. CONSULTAS GENERALES
    // =====================================================

    async function cargarConceptosDesdeAPI() {

        const datos = await consultarAPI("/conceptos");

        conceptosEconomia = Array.isArray(datos) ? datos : [];

        return conceptosEconomia;
    }

    async function cargarMovimientosDesdeAPI(mes) {

        if (!mes || !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) {
            throw new Error("El mes de consulta no es válido.");
        }

        const datos = await consultarAPI(
            `/movimientos?mes=${encodeURIComponent(mes)}`
        );

        return Array.isArray(datos) ? datos : [];
    }

    // =====================================================
    // 3. PANEL DE MOVIMIENTOS
    // =====================================================

    const mesMovimientos = document.getElementById(
        "mesMovimientosEconomia"
    );

    const btnBuscarMovimientos = document.getElementById(
        "btnBuscarMovimientosEconomia"
    );

    const tablaMovimientos = document.getElementById(
        "tablaMovimientosEconomia"
    );

    const totalIngresosMes = document.getElementById(
        "totalIngresosMes"
    );

    const totalGastosMes = document.getElementById(
        "totalGastosMes"
    );

    const balanceMes = document.getElementById(
        "balanceMes"
    );

    function actualizarResumenMensual(movimientos) {

        let ingresos = 0;
        let gastos = 0;

        movimientos.forEach(movimiento => {

            const valor = Number(movimiento.amount) || 0;

            if (movimiento.type_concept === "IN") {
                ingresos += valor;
            } else if (movimiento.type_concept === "OUT") {
                gastos += valor;
            }
        });

        if (totalIngresosMes) {
            totalIngresosMes.textContent =
                formatoCOPEconomia(ingresos);
        }

        if (totalGastosMes) {
            totalGastosMes.textContent =
                formatoCOPEconomia(gastos);
        }

        if (balanceMes) {
            balanceMes.textContent =
                formatoCOPEconomia(ingresos - gastos);
        }
    }

    function renderizarTablaMovimientos(movimientos) {

        if (!tablaMovimientos) return;

        if (!movimientos.length) {

            tablaMovimientos.innerHTML = `
                <tr>
                    <td colspan="5" class="text-center textSecondary">
                        No hay movimientos registrados para este mes.
                    </td>
                </tr>
            `;

            return;
        }

        tablaMovimientos.innerHTML = movimientos.map(movimiento => {

            const tipo = movimiento.type_concept;
            const color = obtenerColorTipo(tipo);

            return `
                <tr>

                    <td>
                        ${formatoFechaEconomia(movimiento.date_accounting)}
                    </td>

                    <td>
                        ${escaparHTML(movimiento.name_concept)}
                    </td>

                    <td>
                        ${escaparHTML(movimiento.description || "Sin descripción")}
                    </td>

                    <td>
                        <span class="badge bg-${color}">
                            ${obtenerTipoTexto(tipo)}
                        </span>
                    </td>

                    <td class="fw-semibold">
                        ${formatoCOPEconomia(movimiento.amount)}
                    </td>

                </tr>
            `;

        }).join("");
    }

    async function actualizarMovimientosEconomia(mes = null) {

        try {

            const mesSeleccionado =
                mes || mesMovimientos?.value || obtenerMesActual();

            if (mesMovimientos) {
                mesMovimientos.value = mesSeleccionado;
            }

            movimientosEconomia = await cargarMovimientosDesdeAPI(
                mesSeleccionado
            );

            actualizarResumenMensual(movimientosEconomia);

            renderizarTablaMovimientos(movimientosEconomia);

        } catch (error) {

            console.error("Error al consultar movimientos:", error);

            if (tablaMovimientos) {
                tablaMovimientos.innerHTML = `
                    <tr>
                        <td colspan="5" class="text-center text-danger">
                            ${escaparHTML(error.message)}
                        </td>
                    </tr>
                `;
            }

            mostrarMensaje(error.message, "danger");
        }
    }

    if (btnBuscarMovimientos) {

        btnBuscarMovimientos.addEventListener("click", () => {

            if (!mesMovimientos?.value) {
                mostrarMensaje("Selecciona un mes para consultar.");
                return;
            }

            actualizarMovimientosEconomia(mesMovimientos.value);
        });
    }

    window.actualizarMovimientosEconomia =
        actualizarMovimientosEconomia;

    // =====================================================
    // 4. REGISTRO DE MOVIMIENTOS
    // =====================================================

    const formNuevoMovimiento = document.getElementById(
        "formNuevoMovimientoEconomico"
    );

    const selectConceptoMovimiento = document.getElementById(
        "conceptoMovimientoEconomico"
    );

    const fechaMovimiento = document.getElementById(
        "fechaMovimientoEconomico"
    );

    const valorMovimiento = document.getElementById(
        "valorMovimientoEconomico"
    );

    const descripcionMovimiento = document.getElementById(
        "descripcionMovimientoEconomico"
    );

    const modalMovimiento = document.getElementById(
        "modalAddReMovEc"
    );

    function obtenerTipoMovimientoSeleccionado() {

        return document.querySelector(
            'input[name="tipoMovimientoEconomico"]:checked'
        )?.value || "IN";
    }

    function cargarConceptosMovimiento() {

        if (!selectConceptoMovimiento) return;

        const tipo = obtenerTipoMovimientoSeleccionado();

        const conceptosActivos = conceptosEconomia.filter(concepto =>
            concepto.status_concept === "AC" &&
            concepto.type_concept === tipo
        );

        selectConceptoMovimiento.innerHTML = `
            <option value="">Seleccionar concepto</option>

            ${conceptosActivos.map(concepto => `
                <option value="${concepto.id_concept}">
                    ${escaparHTML(concepto.name_concept)}
                </option>
            `).join("")}
        `;

        if (!conceptosActivos.length) {
            selectConceptoMovimiento.innerHTML = `
                <option value="">
                    No hay conceptos activos para este tipo
                </option>
            `;
        }
    }

    document.querySelectorAll(
        'input[name="tipoMovimientoEconomico"]'
    ).forEach(radio => {

        radio.addEventListener("change", cargarConceptosMovimiento);

    });

    if (fechaMovimiento) {
        fechaMovimiento.value = obtenerFechaLocal();
    }

    if (formNuevoMovimiento) {

        formNuevoMovimiento.addEventListener("submit", async function (evento) {

            evento.preventDefault();

            try {

                const idConcepto = Number(selectConceptoMovimiento?.value);
                const fecha = fechaMovimiento?.value;
                const monto = Number(valorMovimiento?.value);
                const descripcion =
                    descripcionMovimiento?.value.trim() || null;

                const concepto = obtenerConceptoPorId(idConcepto);

                if (!concepto || concepto.status_concept !== "AC") {
                    mostrarMensaje("Selecciona un concepto activo.");
                    return;
                }

                if (
                    concepto.type_concept !==
                    obtenerTipoMovimientoSeleccionado()
                ) {
                    mostrarMensaje(
                        "El concepto no corresponde al tipo de movimiento seleccionado."
                    );
                    return;
                }

                if (!fecha) {
                    mostrarMensaje("La fecha del movimiento es obligatoria.");
                    return;
                }

                if (!Number.isFinite(monto) || monto <= 0) {
                    mostrarMensaje("El valor debe ser mayor que cero.");
                    return;
                }

                if (descripcion && descripcion.length > 250) {
                    mostrarMensaje(
                        "La descripción no puede superar los 250 caracteres."
                    );
                    return;
                }

                const datosMovimiento = {
                    id_concept: idConcepto,
                    date_accounting: fecha,
                    amount: monto,
                    description: descripcion
                };

                const respuesta = await consultarAPI("/movimientos", {
                    method: "POST",
                    body: JSON.stringify(datosMovimiento)
                });

                mostrarMensaje(
                    respuesta.mensaje ||
                    "Movimiento registrado correctamente."
                );

                formNuevoMovimiento.reset();

                const entrada = document.getElementById("ReMovEntrada");

                if (entrada) {
                    entrada.checked = true;
                }

                if (fechaMovimiento) {
                    fechaMovimiento.value = obtenerFechaLocal();
                }

                cargarConceptosMovimiento();

                bootstrap.Modal.getInstance(modalMovimiento)?.hide();

                // Si el movimiento corresponde a otro mes,
                // se selecciona ese mes para mostrarlo.
                if (mesMovimientos) {
                    mesMovimientos.value = fecha.substring(0, 7);
                }

                await refrescarDatosEconomia();

            } catch (error) {

                console.error("Error al registrar movimiento:", error);

                mostrarMensaje(error.message, "danger");
            }

        });
    }

    // =====================================================
    // 5. ESTADÍSTICAS ANUALES
    // =====================================================

    const anioEstadisticas = document.getElementById(
        "anioEstadisticasEc"
    );

    const btnBuscarEstadisticas = document.getElementById(
        "btnBuscarEstadisticasEc"
    );

    const tablaEstadisticas = document.getElementById(
        "tablaEstadisticasEc"
    );

    const totalIngresosAnio = document.getElementById(
        "totalIngresosAnio"
    );

    const totalGastosAnio = document.getElementById(
        "totalGastosAnio"
    );

    const balanceAnio = document.getElementById(
        "balanceAnio"
    );

    function cargarAniosEstadisticas() {

        if (!anioEstadisticas) return;

        const anioActual = new Date().getFullYear();

        const anios = [];

        // Año actual y cinco años anteriores.
        for (let i = 0; i <= 5; i++) {
            anios.push(anioActual - i);
        }

        anioEstadisticas.innerHTML = anios.map(anio => `
            <option value="${anio}">${anio}</option>
        `).join("");

        anioEstadisticas.value = String(anioActual);
    }

    function completarMesesEstadisticas(meses) {

        const mesesCompletos = Array.from(
            { length: 12 },
            (_, indice) => ({
                mes: indice + 1,
                ingresos: 0,
                gastos: 0
            })
        );

        (Array.isArray(meses) ? meses : []).forEach(item => {

            const posicion = Number(item.mes) - 1;

            if (posicion >= 0 && posicion < 12) {

                mesesCompletos[posicion] = {
                    mes: Number(item.mes),
                    ingresos: Number(item.ingresos) || 0,
                    gastos: Number(item.gastos) || 0
                };
            }
        });

        return mesesCompletos;
    }

    function renderizarTablaEstadisticas(meses) {

        if (!tablaEstadisticas) return;

        const mesesCompletos = completarMesesEstadisticas(meses);

        tablaEstadisticas.innerHTML = mesesCompletos.map(item => {

            const ingresos = Number(item.ingresos) || 0;
            const gastos = Number(item.gastos) || 0;
            const balance = ingresos - gastos;

            return `
                <tr>

                    <td>
                        ${nombresMeses[item.mes - 1]}
                    </td>

                    <td class="fw-semibold">
                        ${formatoCOPEconomia(ingresos)}
                    </td>

                    <td class="fw-semibold">
                        ${formatoCOPEconomia(gastos)}
                    </td>

                    <td class="fw-semibold">
                        ${formatoCOPEconomia(balance)}
                    </td>

                </tr>
            `;

        }).join("");
    }

    function renderizarGraficaEconomia(meses) {

        const contenedor = document.querySelector("#estEco");

        if (!contenedor || typeof ApexCharts === "undefined") {
            return;
        }

        const mesesCompletos = completarMesesEstadisticas(meses);

        const ingresos = mesesCompletos.map(item =>
            Number(item.ingresos) || 0
        );

        const gastos = mesesCompletos.map(item =>
            Number(item.gastos) || 0
        );

        const opciones = {

            chart: {
                type: "bar",
                height: 350,
                toolbar: {
                    show: true
                }
            },

            series: [
                {
                    name: "Ingresos",
                    data: ingresos
                },
                {
                    name: "Gastos",
                    data: gastos
                }
            ],

            xaxis: {
                categories: nombresMeses
            },

            yaxis: {
                labels: {
                    formatter: valor => formatoCOPEconomia(valor)
                }
            },

            dataLabels: {
                enabled: false
            },

            tooltip: {
                y: {
                    formatter: valor => formatoCOPEconomia(valor)
                }
            },

            legend: {
                position: "top"
            },

            noData: {
                text: "No hay datos disponibles"
            }
        };

        if (graficaEconomia) {
            graficaEconomia.destroy();
        }

        contenedor.innerHTML = "";

        graficaEconomia = new ApexCharts(contenedor, opciones);

        graficaEconomia.render();
    }

    async function actualizarEstadisticasEconomia(anio = null) {

        if (!anioEstadisticas) return;

        try {

            const anioSeleccionado =
                anio || anioEstadisticas.value ||
                String(new Date().getFullYear());

            anioEstadisticas.value = anioSeleccionado;

            const datos = await consultarAPI(
                `/estadisticas?anio=${encodeURIComponent(anioSeleccionado)}`
            );

            const resumen = datos.resumen || {};

            const ingresos = Number(resumen.ingresos) || 0;
            const gastos = Number(resumen.gastos) || 0;
            const balance = Number(resumen.balance) || 0;

            if (totalIngresosAnio) {
                totalIngresosAnio.textContent =
                    formatoCOPEconomia(ingresos);
            }

            if (totalGastosAnio) {
                totalGastosAnio.textContent =
                    formatoCOPEconomia(gastos);
            }

            if (balanceAnio) {
                balanceAnio.textContent =
                    formatoCOPEconomia(balance);
            }

            const meses = completarMesesEstadisticas(datos.meses || []);

            renderizarTablaEstadisticas(meses);

            renderizarGraficaEconomia(meses);

        } catch (error) {

            console.error("Error al consultar estadísticas:", error);

            mostrarMensaje(error.message, "danger");
        }
    }

    if (btnBuscarEstadisticas) {

        btnBuscarEstadisticas.addEventListener("click", () => {

            if (!anioEstadisticas?.value) {
                mostrarMensaje("Selecciona un año.");
                return;
            }

            actualizarEstadisticasEconomia(anioEstadisticas.value);
        });
    }

    window.actualizarEstadisticasEconomia =
        actualizarEstadisticasEconomia;

    // =====================================================
    // 6. REGISTRO Y ADMINISTRACIÓN DE CONCEPTOS
    // =====================================================

    const tablaConceptos = document.getElementById("tablaConceptos");

    const buscarConcepto = document.getElementById("buscarConcepto");

    const formAddConcepto = document.getElementById("formAddConcepto");

    const formEditConcepto = document.getElementById("formEditConcepto");

    function renderizarTablaConceptos(filtro = "") {

        if (!tablaConceptos) return;

        const texto = filtro.trim().toLowerCase();

        const conceptosFiltrados = conceptosEconomia.filter(concepto => {

            return (
                String(concepto.name_concept || "").toLowerCase().includes(texto) ||
                String(concepto.description || "").toLowerCase().includes(texto) ||
                obtenerTipoTexto(concepto.type_concept).toLowerCase().includes(texto)
            );
        });

        if (!conceptosFiltrados.length) {

            tablaConceptos.innerHTML = `
                <tr>
                    <td colspan="5" class="text-center textSecondary">
                        No se encontraron conceptos.
                    </td>
                </tr>
            `;

            return;
        }

        tablaConceptos.innerHTML = conceptosFiltrados.map(concepto => {

            const estadoActivo = concepto.status_concept === "AC";

            return `
                <tr>

                    <td>
                        ${escaparHTML(concepto.name_concept)}
                    </td>

                    <td>
                        ${obtenerTipoTexto(concepto.type_concept)}
                    </td>

                    <td>
                        ${escaparHTML(concepto.description || "Sin descripción")}
                    </td>

                    <td>
                        <span class="badge ${estadoActivo ? "bg-success" : "bg-secondary"}">
                            ${estadoActivo ? "Activo" : "Inactivo"}
                        </span>
                    </td>

                    <td>

                        <button
                            type="button"
                            class="btn btn-sm btn-outline-primary"
                            data-editar-concepto="${concepto.id_concept}"
                            title="Editar concepto">

                            <i class="bi bi-pencil-square"></i>

                        </button>

                    </td>

                </tr>
            `;

        }).join("");
    }

    if (buscarConcepto) {

        buscarConcepto.addEventListener("input", () => {
            renderizarTablaConceptos(buscarConcepto.value);
        });
    }

    // -----------------------------------------------------
    // AGREGAR CONCEPTO
    // -----------------------------------------------------

    if (formAddConcepto) {

        formAddConcepto.addEventListener("submit", async function (evento) {

            evento.preventDefault();

            try {

                const nombre = document.getElementById(
                    "nombreNuevoConcepto"
                )?.value.trim();

                const tipo = document.getElementById(
                    "tipoNuevoConcepto"
                )?.value;

                const descripcion = document.getElementById(
                    "descripcionNuevoConcepto"
                )?.value.trim() || null;

                if (!nombre) {
                    mostrarMensaje("El nombre del concepto es obligatorio.");
                    return;
                }

                if (!tipo || !["IN", "OUT"].includes(tipo)) {
                    mostrarMensaje("Selecciona un tipo de concepto válido.");
                    return;
                }

                if (
                    nombre.length > 100 ||
                    (descripcion && descripcion.length > 250)
                ) {
                    mostrarMensaje(
                        "Revisa la longitud del nombre o la descripción."
                    );
                    return;
                }

                const respuesta = await consultarAPI("/conceptos", {
                    method: "POST",
                    body: JSON.stringify({
                        name_concept: nombre,
                        type_concept: tipo,
                        description: descripcion
                    })
                });

                mostrarMensaje(
                    respuesta.mensaje ||
                    "Concepto registrado correctamente."
                );

                formAddConcepto.reset();

                bootstrap.Modal.getInstance(
                    document.getElementById("modalAddConcepto")
                )?.hide();

                await cargarConceptosDesdeAPI();

                renderizarTablaConceptos(buscarConcepto?.value || "");

                cargarConceptosMovimiento();

            } catch (error) {

                console.error("Error al registrar concepto:", error);

                mostrarMensaje(error.message, "danger");
            }

        });
    }

    // -----------------------------------------------------
    // ABRIR MODAL DE EDICIÓN
    // -----------------------------------------------------

    if (tablaConceptos) {

        tablaConceptos.addEventListener("click", function (evento) {

            const boton = evento.target.closest(
                "[data-editar-concepto]"
            );

            if (!boton) return;

            const id = Number(boton.dataset.editarConcepto);

            const concepto = obtenerConceptoPorId(id);

            if (!concepto) {
                mostrarMensaje("No se encontró el concepto seleccionado.");
                return;
            }

            document.getElementById("idEditConcepto").value =
                concepto.id_concept;

            document.getElementById("nombreEditConcepto").value =
                concepto.name_concept;

            document.getElementById("tipoEditConcepto").value =
                concepto.type_concept;

            document.getElementById("descripcionEditConcepto").value =
                concepto.description || "";

            document.getElementById("estadoEditConcepto").value =
                concepto.status_concept;

            const modal = new bootstrap.Modal(
                document.getElementById("modalEditConcepto")
            );

            modal.show();
        });
    }

    // -----------------------------------------------------
    // ACTUALIZAR CONCEPTO
    // -----------------------------------------------------

    if (formEditConcepto) {

        formEditConcepto.addEventListener("submit", async function (evento) {

            evento.preventDefault();

            try {

                const id = Number(
                    document.getElementById("idEditConcepto").value
                );

                const nombre = document.getElementById(
                    "nombreEditConcepto"
                ).value.trim();

                const tipo = document.getElementById(
                    "tipoEditConcepto"
                ).value;

                const estado = document.getElementById(
                    "estadoEditConcepto"
                ).value;

                const descripcion = document.getElementById(
                    "descripcionEditConcepto"
                ).value.trim() || null;

                if (!id) {
                    mostrarMensaje("El identificador del concepto no es válido.");
                    return;
                }

                if (!nombre) {
                    mostrarMensaje("El nombre del concepto es obligatorio.");
                    return;
                }

                if (!["IN", "OUT"].includes(tipo)) {
                    mostrarMensaje("Selecciona un tipo válido.");
                    return;
                }

                if (!["AC", "IN"].includes(estado)) {
                    mostrarMensaje("Selecciona un estado válido.");
                    return;
                }

                if (
                    nombre.length > 100 ||
                    (descripcion && descripcion.length > 250)
                ) {
                    mostrarMensaje(
                        "Revisa la longitud del nombre o la descripción."
                    );
                    return;
                }

                const respuesta = await consultarAPI(
                    `/conceptos/${id}`,
                    {
                        method: "PUT",
                        body: JSON.stringify({
                            name_concept: nombre,
                            type_concept: tipo,
                            description: descripcion,
                            status_concept: estado
                        })
                    }
                );

                mostrarMensaje(
                    respuesta.mensaje ||
                    "Concepto actualizado correctamente."
                );

                bootstrap.Modal.getInstance(
                    document.getElementById("modalEditConcepto")
                )?.hide();

                await cargarConceptosDesdeAPI();

                renderizarTablaConceptos(buscarConcepto?.value || "");

                cargarConceptosMovimiento();

                // Los movimientos muestran el nombre y tipo actual del concepto.
                await actualizarMovimientosEconomia();

                await actualizarEstadisticasEconomia();

            } catch (error) {

                console.error("Error al actualizar concepto:", error);

                mostrarMensaje(error.message, "danger");
            }

        });
    }

    // =====================================================
    // 7. REFRESCAR INFORMACIÓN DESPUÉS DE REGISTROS
    // =====================================================

    async function refrescarDatosEconomia() {

        await cargarConceptosDesdeAPI();

        renderizarTablaConceptos(buscarConcepto?.value || "");

        cargarConceptosMovimiento();

        // Solo se consulta el mes seleccionado.
        const mesSeleccionado =
            mesMovimientos?.value || obtenerMesActual();

        await actualizarMovimientosEconomia(mesSeleccionado);

        // Las estadísticas se consultan para el año seleccionado.
        await actualizarEstadisticasEconomia(
            anioEstadisticas?.value
        );
    }

    // =====================================================
    // 8. INICIALIZACIÓN DEL MÓDULO
    // =====================================================

    try {

        // Cargar conceptos.
        await cargarConceptosDesdeAPI();

        renderizarTablaConceptos();

        cargarConceptosMovimiento();

        // Inicializar filtro con el mes actual.
        if (mesMovimientos) {
            mesMovimientos.value = obtenerMesActual();
        }

        // Inicializar selector de años.
        cargarAniosEstadisticas();

        // Consultar movimientos del mes actual.
        await actualizarMovimientosEconomia(
            obtenerMesActual()
        );

        // Consultar estadísticas del año actual.
        await actualizarEstadisticasEconomia(
            anioEstadisticas?.value
        );

        if (fechaMovimiento) {
            fechaMovimiento.value = obtenerFechaLocal();
        }

    } catch (error) {

        console.error("Error al inicializar Economía:", error);

        mostrarMensaje(
            `No fue posible cargar el módulo de Economía: ${error.message}`,
            "danger"
        );
    }

});
