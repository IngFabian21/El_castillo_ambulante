
/* ==========================================================
   INVENTARIO - Consultas, productos, movimientos e inventario
   Los datos se consultan desde MySQL mediante la API.
   PRODUCTS.price representa el costo de compra unitario.
   ========================================================== */

document.addEventListener("DOMContentLoaded", () => {

  // =====================================================
    // 1. DATOS DEL INVENTARIO CARGADOS DESDE MYSQL
    // =====================================================

    let PRODUCTS = [];
    let INVENTORYS = [];
    let UNIT_TYPES = [];

    // =====================================================
    // 1. ELEMENTOS Y VALIDACIÓN INICIAL
    // =====================================================

    const requeridos = [
        "tablaInventario", "formNuevoProducto", "unidadMedidad",
        "tablaMovimientos", "filtroFecha", "filtroProducto",
        "btnBorrarFiltros", "formNuevoMovimiento", "productoMovimiento",
        "fechaMovimiento", "cantidadMovimiento", "existenciaProducto",
        "mesInventario", "tablaInventarioMensual",
        "totalInventarioMensual", "btnDescargarInventario"
    ];

    const faltantes = requeridos.filter(
        id => !document.getElementById(id)
    );

    if (faltantes.length) {
        console.error("Inventario: faltan elementos HTML:", faltantes);
        return;
    }

    const $ = id => document.getElementById(id);

    function formatearFecha(fecha) {
    if (!fecha) return "";

    const fechaTexto = String(fecha).substring(0, 10);
    const [anio, mes, dia] = fechaTexto.split("-");

    return `${dia}/${mes}/${anio}`;
}

    const tablaInventario = $("tablaInventario");
    const formularioProducto = $("formNuevoProducto");
    const selectUnidad = $("unidadMedidad");
    const tablaMovimientos = $("tablaMovimientos");
    const filtroFecha = $("filtroFecha");
    const filtroProducto = $("filtroProducto");
    const formularioMovimiento = $("formNuevoMovimiento");
    const selectProducto = $("productoMovimiento");
    const inputFecha = $("fechaMovimiento");
    const inputCantidad = $("cantidadMovimiento");
    const existenciaProducto = $("existenciaProducto");
    const selectMes = $("mesInventario");
    const tablaMensual = $("tablaInventarioMensual");
    const totalMensual = $("totalInventarioMensual");
    const btnDescargar = $("btnDescargarInventario");

    let inventarioVista = [];
    let columnaOrden = "";
    let ordenAscendente = true;
    let inventarioMensualActual = [];
    let totalInventarioActual = 0;

    // =====================================================
    // 2. CONFIGURACIÓN DE API
    // =====================================================

    const API_INVENTARIO = "http://localhost:3000/api/inventario";

    async function consultarAPI(ruta, opciones = {}) {
        const token = Auth.obtenerToken();

        if (!token) {
            throw new Error("No hay una sesión activa. Inicia sesión nuevamente.");
        }

        const respuesta = await fetch(`${API_INVENTARIO}${ruta}`, {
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
                datos.mensaje || "Error al comunicarse con el servidor."
            );
        }

        return datos;
    }


    async function cargarDatosDesdeBD() {
        const [unidades, productos, movimientos] = await Promise.all([
            consultarAPI("/unidades"),
            consultarAPI("/productos"),
            consultarAPI("/movimientos")
        ]);

        if (
            !Array.isArray(unidades) ||
            !Array.isArray(productos) ||
            !Array.isArray(movimientos)
        ) {
            throw new Error(
                "El servidor devolvió información con un formato incorrecto."
            );
        }

        // Actualizar los arreglos que utiliza el resto del archivo.
        UNIT_TYPES.splice(0, UNIT_TYPES.length, ...unidades);
        PRODUCTS.splice(0, PRODUCTS.length, ...productos);
        INVENTORYS.splice(0, INVENTORYS.length, ...movimientos);
    }

    // =====================================================
    // 3. FUNCIONES GENERALES
    // =====================================================

    const numero = valor =>
        Number.isFinite(Number(valor)) ? Number(valor) : 0;

    const fechaLocal = () => {
        const hoy = new Date();

        return new Date(
            hoy.getTime() - hoy.getTimezoneOffset() * 60000
        ).toISOString().slice(0, 10);
    };

    const formatoCOP = valor =>
        new Intl.NumberFormat("es-CO", {
            style: "currency",
            currency: "COP",
            maximumFractionDigits: 0
        }).format(numero(valor));

    const escapar = valor =>
        String(valor ?? "").replace(/[&<>"']/g, caracter => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[caracter]);

    const compararMovimientos = (a, b) =>
        String(b.date_inv).localeCompare(String(a.date_inv)) ||
        numero(b.id_inventory) - numero(a.id_inventory);

    function cerrarModal(id) {
        const elemento = $(id);

        if (!elemento || !window.bootstrap?.Modal) return;

        const instancia = bootstrap.Modal.getInstance(elemento);

        if (instancia) instancia.hide();
    }

    // =====================================================
    // 4. EXISTENCIAS Y MOVIMIENTOS
    // =====================================================

    function obtenerMovimientosProducto(idProducto) {
        return INVENTORYS
            .filter(m => Number(m.id_prod) === Number(idProducto))
            .sort(compararMovimientos);
    }

    function obtenerUltimoMovimiento(idProducto) {
        return obtenerMovimientosProducto(idProducto)[0] || null;
    }

    function obtenerExistencia(idProducto) {
        const ultimo = obtenerUltimoMovimiento(idProducto);

        return ultimo ? numero(ultimo.lot_total) : 0;
    }

    function obtenerNivel(existencia, minimo) {
        if (existencia <= minimo) return "Bajo";
        if (existencia <= minimo * 2) return "Medio";

        return "Alto";
    }

    // =====================================================
    // 5. CONSULTAR Y MOSTRAR INVENTARIO
    // =====================================================

    function cargarInventario() {
        inventarioVista = PRODUCTS.map(producto => {

            const movimientos = obtenerMovimientosProducto(
                producto.id_prod
            );

            const ultimaEntrada = movimientos.find(
                m => numero(m.input_inv) > 0
            );

            const unidad = UNIT_TYPES.find(
                u => Number(u.id_unit) === Number(producto.id_unit_type)
            );

            // Si no tiene movimientos, su existencia es cero.
            const existencia = movimientos.length
                ? numero(movimientos[0].lot_total)
                : 0;

            return {
                id: producto.id_prod,
                producto: producto.name_prod,
                unidad: unidad ? unidad.name_unit : "Sin unidad",
                entrada: ultimaEntrada
                    ? numero(ultimaEntrada.input_inv)
                    : 0,
                existencia,
                nivel: obtenerNivel(
                    existencia,
                    numero(producto.min_stock)
                )
            };

        });

        mostrarInventario();
    }

    function mostrarInventario() {
        tablaInventario.innerHTML = "";

        if (!inventarioVista.length) {
            tablaInventario.innerHTML = `
                <tr>
                    <td colspan="5"
                        class="text-center textSecondary fw-semibold">
                        No hay productos registrados.
                    </td>
                </tr>`;

            return;
        }

        inventarioVista.forEach(item => {

            const color = item.nivel === "Bajo"
                ? "text-danger"
                : item.nivel === "Medio"
                    ? "text-warning"
                    : "text-success";

            const fila = document.createElement("tr");

            fila.innerHTML = `
                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${escapar(item.producto)}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${escapar(item.unidad)}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${item.entrada || "---"}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${item.existencia}
                    </h6>
                </td>

                <td>
                    <h6 class="${color} fw-semibold">
                        ${item.nivel}
                    </h6>
                </td>`;

            tablaInventario.appendChild(fila);
        });
    }

    window.ordenarInventario = columna => {

        if (columnaOrden === columna) {
            ordenAscendente = !ordenAscendente;
        } else {
            columnaOrden = columna;
            ordenAscendente = true;
        }

        const niveles = {
            Bajo: 1,
            Medio: 2,
            Alto: 3
        };

        inventarioVista.sort((a, b) => {

            let va = a[columna];
            let vb = b[columna];

            if (columna === "nivel") {
                va = niveles[va];
                vb = niveles[vb];
            }

            if (typeof va === "string") {
                return ordenAscendente
                    ? va.localeCompare(vb, "es")
                    : vb.localeCompare(va, "es");
            }

            return ordenAscendente ? va - vb : vb - va;
        });

        mostrarInventario();
    };

    window.actualizarTablaInventario = cargarInventario;

    // =====================================================
    // 6. REGISTRAR PRODUCTOS
    // =====================================================

    function cargarUnidades() {
        selectUnidad.innerHTML =
            '<option value="">Seleccionar unidad</option>';

        UNIT_TYPES.forEach(unidad => {

            const opcion = document.createElement("option");

            opcion.value = unidad.id_unit;
            opcion.textContent = unidad.name_unit;

            selectUnidad.appendChild(opcion);
        });
    }

    formularioProducto.addEventListener("submit", async event => {

        event.preventDefault();

        const nombre = $("nombreProducto").value.trim();
        const unidad = Number(selectUnidad.value);
        const costo = Number($("precioProducto").value);
        const existencia = Number($("existenciaInicial").value);
        const minimo = Number($("stockMinimo").value);

        // Validaciones del formulario.
        if (
            !nombre ||
            !Number.isInteger(unidad) ||
            !UNIT_TYPES.some(u => Number(u.id_unit) === unidad) ||
            !Number.isFinite(costo) ||
            costo < 0 ||
            !Number.isFinite(existencia) ||
            existencia < 0 ||
            !Number.isFinite(minimo) ||
            minimo < 0
        ) {
            alert("Por favor, verifica los datos ingresados.");
            return;
        }

        // Comprobación inicial de duplicados en los datos cargados.
        if (
            PRODUCTS.some(
                p => String(p.name_prod).trim().toLowerCase() ===
                    nombre.toLowerCase()
            )
        ) {
            alert("Este producto ya está registrado.");
            return;
        }

        try {

            await consultarAPI("/productos", {
                method: "POST",
                body: JSON.stringify({
                    name_prod: nombre,
                    price: costo,
                    id_unit_type: unidad,
                    min_stock: minimo,
                    existenciaInicial: existencia
                })
            });

            // Consultar nuevamente los datos guardados en MySQL.
            await cargarDatosDesdeBD();

            cargarUnidades();
            cargarProductos();
            actualizarTodo();

            formularioProducto.reset();

            cerrarModal("modalAddRef");

            alert("Producto registrado correctamente.");

        } catch (error) {

            console.error("Error al registrar producto:", error);

            alert(error.message);
        }
    });

    // =====================================================
    // 7. TABLA DE MOVIMIENTOS Y FILTROS
    // =====================================================

    function mostrarMovimientos(lista = INVENTORYS) {

        tablaMovimientos.innerHTML = "";

        [...lista].sort(compararMovimientos).forEach(movimiento => {

            const producto = PRODUCTS.find(
                p => Number(p.id_prod) === Number(movimiento.id_prod)
            );

            if (!producto) return;

            const fila = document.createElement("tr");

            fila.innerHTML = `
                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${escapar(
                            String(formatearFecha(movimiento.date_inv))
                                .split("-")
                                .reverse()
                                .join("/")
                        )}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${escapar(producto.name_prod)}
                    </h6>
                </td>

                <td>
                    <h6 class="text-success fw-semibold">
                        ${numero(movimiento.input_inv) > 0
                            ? numero(movimiento.input_inv)
                            : "---"}
                    </h6>
                </td>

                <td>
                    <h6 class="text-danger fw-semibold">
                        ${numero(movimiento.output_inv) > 0
                            ? numero(movimiento.output_inv)
                            : "---"}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${numero(movimiento.lot_total)}
                    </h6>
                </td>`;

            tablaMovimientos.appendChild(fila);
        });

        if (!tablaMovimientos.children.length) {
            tablaMovimientos.innerHTML = `
                <tr>
                    <td colspan="5"
                        class="text-center textSecondary fw-semibold">
                        No se encontraron movimientos.
                    </td>
                </tr>`;
        }
    }

    function filtrarMovimientos() {

        const fecha = filtroFecha.value;

        const nombre = filtroProducto.value
            .trim()
            .toLocaleLowerCase("es");

        const filtrados = INVENTORYS.filter(m => {

            const producto = PRODUCTS.find(
                p => Number(p.id_prod) === Number(m.id_prod)
            );

            return producto &&
                (!fecha || String(m.date_inv).slice(0, 10) === fecha) &&
                (
                    !nombre ||
                    producto.name_prod
                        .toLocaleLowerCase("es")
                        .includes(nombre)
                );
        });

        mostrarMovimientos(filtrados);
    }

    filtroFecha.addEventListener("change", filtrarMovimientos);
    filtroProducto.addEventListener("input", filtrarMovimientos);

    $("btnBorrarFiltros").addEventListener("click", () => {

        filtroFecha.value = "";
        filtroProducto.value = "";

        mostrarMovimientos();
    });

    window.actualizarTablaMovimientos = filtrarMovimientos;

    // =====================================================
    // 8. CARGAR PRODUCTOS EN EL FORMULARIO DE MOVIMIENTOS
    // =====================================================

    function cargarProductos() {

        const seleccionado = selectProducto.value;

        selectProducto.innerHTML =
            '<option value="">Seleccionar producto</option>';

        PRODUCTS.forEach(producto => {

            const opcion = document.createElement("option");

            opcion.value = producto.id_prod;
            opcion.textContent = producto.name_prod;

            selectProducto.appendChild(opcion);
        });

        if (
            PRODUCTS.some(p => String(p.id_prod) === seleccionado)
        ) {
            selectProducto.value = seleccionado;
        }

        mostrarExistencia();
    }

    function mostrarExistencia() {

        if (!selectProducto.value) {
            existenciaProducto.textContent = "Existencia actual: ---";
            return;
        }

        const id = Number(selectProducto.value);

        existenciaProducto.textContent =
            `Existencia actual: ${obtenerExistencia(id)}`;
    }

    selectProducto.addEventListener("change", mostrarExistencia);

    inputFecha.value = fechaLocal();

    // =====================================================
    // 9. REGISTRAR MOVIMIENTOS
    // =====================================================

    formularioMovimiento.addEventListener("submit", async event => {

        event.preventDefault();

        const tipoSeleccionado = document.querySelector(
            'input[name="tipoMovimiento"]:checked'
        );

        const tipo = tipoSeleccionado
            ? tipoSeleccionado.value
            : "";

        const idProducto = Number(selectProducto.value);
        const fecha = inputFecha.value;
        const cantidad = Number(inputCantidad.value);

        const producto = PRODUCTS.find(
            p => Number(p.id_prod) === idProducto
        );

        // Validaciones iniciales
        if (
            !producto ||
            !["entrada", "salida"].includes(tipo) ||
            !fecha ||
            !Number.isFinite(cantidad) ||
            cantidad <= 0
        ) {
            alert("Verifica los datos del movimiento.");
            return;
        }

        // Máximo tres decimales, según DECIMAL(12,3).
        if (
            Math.round(cantidad * 1000) / 1000 !== cantidad
        ) {
            alert("La cantidad admite máximo tres decimales.");
            return;
        }

        // Validación visual de fecha.
        const ultimo = obtenerUltimoMovimiento(idProducto);

        if (
            ultimo &&
            fecha < String(ultimo.date_inv).slice(0, 10)
        ) {
            alert(
                `La fecha no puede ser anterior al último movimiento registrado (${formatearFecha(ultimo.date_inv)}).`
            );

            return;
        }

        // Validación visual de existencia.
        // El backend volverá a validar el saldo antes de guardar.
        const existencia = obtenerExistencia(idProducto);

        if (tipo === "salida" && cantidad > existencia) {
            alert(
                `No hay suficiente existencia. Disponible: ${existencia}`
            );

            return;
        }

        try {

            const resultado = await consultarAPI("/movimientos", {
                method: "POST",
                body: JSON.stringify({
                    id_prod: idProducto,
                    date_inv: fecha,
                    tipo,
                    cantidad
                })
            });

            // Consultar nuevamente los datos reales de MySQL.
            await cargarDatosDesdeBD();

            // Actualizar todas las vistas.
            cargarInventario();
            mostrarMovimientos();
            cargarProductos();
            cargarMeses(false);

            // Limpiar formulario.
            formularioMovimiento.reset();

            inputFecha.value = fechaLocal();

            mostrarExistencia();

            // Cerrar modal.
            cerrarModal("modalAddReMov");

            alert(
                resultado.mensaje ||
                "Movimiento registrado correctamente."
            );

        } catch (error) {

            console.error(
                "Error al registrar movimiento:",
                error
            );

            alert(error.message);
        }
    });
    
    // =====================================================
    // 10. INVENTARIO MENSUAL
    // =====================================================

    function cargarMeses(seleccionarReciente = false) {

        const mesAnterior = selectMes.value;

        const meses = [
            ...new Set(
                INVENTORYS.map(m =>
                    String(m.date_inv).slice(0, 7)
                )
            )
        ].sort().reverse();

        selectMes.innerHTML =
            '<option value="">Seleccionar mes</option>';

        meses.forEach(mes => {

            const [anio, mesNumero] = mes.split("-");

            const fecha = new Date(
                Number(anio),
                Number(mesNumero) - 1,
                1
            );

            const nombre = fecha.toLocaleDateString("es-CO", {
                month: "long",
                year: "numeric"
            });

            const opcion = document.createElement("option");

            opcion.value = mes;

            opcion.textContent =
                nombre.charAt(0).toUpperCase() + nombre.slice(1);

            selectMes.appendChild(opcion);
        });

        if (mesAnterior && meses.includes(mesAnterior)) {
            selectMes.value = mesAnterior;
        } else if (seleccionarReciente && meses.length) {
            selectMes.value = meses[0];
        }

        mostrarInventarioMensual();
    }

    function calcularInventario(mes) {

        const fechaLimite = new Date(`${mes}-01T00:00:00`);

        fechaLimite.setMonth(fechaLimite.getMonth() + 1);

        const limite =
            `${fechaLimite.getFullYear()}-${String(
                fechaLimite.getMonth() + 1
            ).padStart(2, "0")}-01`;

        return PRODUCTS.map(producto => {

            const movimientos = INVENTORYS.filter(m =>
                Number(m.id_prod) === Number(producto.id_prod) &&
                String(m.date_inv).slice(0, 10) < limite
            );

            const entradas = movimientos.reduce(
                (s, m) => s + numero(m.input_inv),
                0
            );

            const salidas = movimientos.reduce(
                (s, m) => s + numero(m.output_inv),
                0
            );

            const cantidad = entradas - salidas;

            const unidad = UNIT_TYPES.find(
                u => Number(u.id_unit) === Number(producto.id_unit_type)
            );

            const costoUnitario = numero(producto.price);

            return {
                nombre: producto.name_prod,
                unidad: unidad ? unidad.name_unit : "",
                cantidad,
                costoUnitario,
                valorTotal: cantidad * costoUnitario
            };

        }).filter(p => p.cantidad > 0);
    }

    function mostrarInventarioMensual() {

        tablaMensual.innerHTML = "";

        if (!selectMes.value) {

            inventarioMensualActual = [];
            totalInventarioActual = 0;

            totalMensual.textContent = formatoCOP(0);

            return;
        }

        inventarioMensualActual = calcularInventario(
            selectMes.value
        );

        totalInventarioActual = inventarioMensualActual.reduce(
            (s, p) => s + p.valorTotal,
            0
        );

        inventarioMensualActual.forEach(producto => {

            const fila = document.createElement("tr");

            fila.innerHTML = `
                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${escapar(producto.nombre)}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${producto.cantidad} ${escapar(producto.unidad)}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${formatoCOP(producto.costoUnitario)}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${formatoCOP(producto.valorTotal)}
                    </h6>
                </td>`;

            tablaMensual.appendChild(fila);
        });

        if (!inventarioMensualActual.length) {

            tablaMensual.innerHTML = `
                <tr>
                    <td colspan="4"
                        class="text-center textSecondary fw-semibold">
                        No hay inventario registrado para este mes.
                    </td>
                </tr>`;
        }

        totalMensual.textContent = formatoCOP(
            totalInventarioActual
        );
    }

    selectMes.addEventListener(
        "change",
        mostrarInventarioMensual
    );

    // =====================================================
    // 11. EXPORTAR INVENTARIO A PDF
    // =====================================================

    btnDescargar.addEventListener("click", () => {

        const mes = selectMes.value;

        if (!mes) {
            alert("Selecciona un mes para descargar el inventario.");
            return;
        }

        if (!inventarioMensualActual.length) {
            alert("No hay productos para generar el PDF.");
            return;
        }

        if (!window.jspdf?.jsPDF) {
            alert(
                "No se pudo cargar jsPDF. Verifica tu conexión o la librería."
            );
            return;
        }

        const { jsPDF } = window.jspdf;

        const documento = new jsPDF();

        if (typeof documento.autoTable !== "function") {
            alert(
                "No se pudo cargar el complemento jsPDF-AutoTable."
            );
            return;
        }

        const [anio, mesNumero] = mes.split("-");

        const fechaLimite = new Date(
            Number(anio),
            Number(mesNumero),
            0
        );

        const diaFinal = String(
            fechaLimite.getDate()
        ).padStart(2, "0");

        const fechaCorte =
            `${diaFinal}/${mesNumero}/${anio}`;

        const nombreMes = new Date(
            Number(anio),
            Number(mesNumero) - 1,
            1
        ).toLocaleDateString("es-CO", {
            month: "long",
            year: "numeric"
        });

        documento.setFontSize(16);
        documento.text("INVENTARIO MENSUAL", 14, 20);

        documento.setFontSize(11);
        documento.text(`Periodo: ${nombreMes}`, 14, 30);
        documento.text(`Existencias al: ${fechaCorte}`, 14, 37);

        documento.text(
            "Valor calculado con costo de compra unitario",
            14,
            44
        );

        const filas = inventarioMensualActual.map(p => [
            p.nombre,
            `${p.cantidad} ${p.unidad}`,
            formatoCOP(p.costoUnitario),
            formatoCOP(p.valorTotal)
        ]);

        documento.autoTable({
            startY: 50,

            head: [[
                "Producto",
                "Cantidad",
                "Costo unitario",
                "Valor total"
            ]],

            body: filas,

            foot: [[
                "Valor total del inventario",
                "",
                "",
                formatoCOP(totalInventarioActual)
            ]],

            theme: "grid",

            styles: {
                fontSize: 9,
                cellPadding: 3
            },

            headStyles: {
                fillColor: [70, 70, 70]
            },

            footStyles: {
                fontStyle: "bold"
            }
        });

        documento.save(`Inventario_${mes}.pdf`);
    });

    // =====================================================
    // 12. ACTUALIZAR LOS APARTADOS
    // =====================================================

    function actualizarTodo() {
        cargarInventario();
        filtrarMovimientos();
        cargarMeses(false);
    }

    // =====================================================
    // 13. INICIALIZACIÓN DESDE MYSQL
    // =====================================================

    async function inicializarInventario() {

        try {

            await cargarDatosDesdeBD();

            cargarUnidades();
            cargarProductos();

            inputFecha.value = fechaLocal();

            cargarInventario();
            mostrarMovimientos();
            cargarMeses(true);

        } catch (error) {

            console.error(
                "Error al inicializar inventario:",
                error
            );

            tablaInventario.innerHTML = `
                <tr>
                    <td colspan="5"
                        class="text-center text-danger">
                        No fue posible cargar el inventario.
                    </td>
                </tr>`;

            tablaMovimientos.innerHTML = `
                <tr>
                    <td colspan="5"
                        class="text-center text-danger">
                        No fue posible cargar los movimientos.
                    </td>
                </tr>`;

            alert(error.message);
        }
    }

    window.actualizarInventarioMensual = () => cargarMeses(false);

    inicializarInventario();

});
