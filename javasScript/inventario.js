/* ==========================================================
   INVENTARIO - EL CASTILLO

   Productos: products / product_movements
   Insumos: supplies / supply_movements
   Configuración: zones / unit_types
   ========================================================== */

document.addEventListener("DOMContentLoaded", () => {
    "use strict";

    // =====================================================
    // 1. DATOS
    // =====================================================

    let PRODUCTS = [];
    let SUPPLIES = [];
    let UNIT_TYPES = [];
    let ZONES = [];
    let MOVEMENTS = [];

    let inventarioProductosMensual = [];
    let inventarioInsumosMensual = [];

    const $ = id => document.getElementById(id);

    // =====================================================
    // 2. ELEMENTOS HTML
    // =====================================================

    const requeridos = [
        "tablaProductos", "tablaInsumos", "tablaMovimientos",
        "formNuevoProducto", "formNuevoInsumo", "formNuevoMovimiento",

        "nombreProducto", "descripcionProducto", "zonaProducto",
        "unidadProducto", "costoProducto", "precioVentaProducto",
        "existenciaInicialProducto", "stockMinimoProducto",

        "nombreInsumo", "descripcionInsumo", "unidadInsumo",
        "costoInsumo", "existenciaInicialInsumo", "stockMinimoInsumo",

        "tipoInventarioMovimiento", "origenMovimiento",
        "elementoMovimiento", "fechaMovimiento",
        "cantidadMovimiento", "costoMovimiento",
        "notaMovimiento", "existenciaElemento",

        "filtroFecha", "filtroProducto", "filtroTipoInventario",
        "filtroTipoMovimiento", "btnBorrarFiltros",

        // Buscadores de productos
        "buscarProductos", "filtroZonaProductos",
        "filtroNivelProductos", "filtroEstadoProductos",
        "btnLimpiarBusquedaProductos", "contadorProductosBusqueda",

        // Buscadores de insumos
        "buscarInsumos", "filtroNivelInsumos",
        "filtroEstadoInsumos", "btnLimpiarBusquedaInsumos",
        "contadorInsumosBusqueda",

        // Inventario mensual
        "mesInventario", "tablaInventarioMensualProductos",
        "tablaInventarioMensualInsumos", "totalProductosMensual",
        "totalInsumosMensual", "totalInventarioMensual",
        "btnDescargarInventario"
    ];

    const faltantes = requeridos.filter(id => !$(id));

    if (faltantes.length) {
        console.error("Inventario: faltan elementos HTML:", faltantes);
        return;
    }

    const elementos = {
        tablaProductos: $("tablaProductos"),
        tablaInsumos: $("tablaInsumos"),
        tablaMovimientos: $("tablaMovimientos"),

        formularioProducto: $("formNuevoProducto"),
        formularioInsumo: $("formNuevoInsumo"),
        formularioMovimiento: $("formNuevoMovimiento"),

        nombreProducto: $("nombreProducto"),
        descripcionProducto: $("descripcionProducto"),
        zonaProducto: $("zonaProducto"),
        unidadProducto: $("unidadProducto"),
        costoProducto: $("costoProducto"),
        precioVentaProducto: $("precioVentaProducto"),
        existenciaInicialProducto: $("existenciaInicialProducto"),
        stockMinimoProducto: $("stockMinimoProducto"),

        nombreInsumo: $("nombreInsumo"),
        descripcionInsumo: $("descripcionInsumo"),
        unidadInsumo: $("unidadInsumo"),
        costoInsumo: $("costoInsumo"),
        existenciaInicialInsumo: $("existenciaInicialInsumo"),
        stockMinimoInsumo: $("stockMinimoInsumo"),

        tipoInventarioMovimiento: $("tipoInventarioMovimiento"),
        origenMovimiento: $("origenMovimiento"),
        elementoMovimiento: $("elementoMovimiento"),
        fechaMovimiento: $("fechaMovimiento"),
        cantidadMovimiento: $("cantidadMovimiento"),
        costoMovimiento: $("costoMovimiento"),
        notaMovimiento: $("notaMovimiento"),
        existenciaElemento: $("existenciaElemento"),

        filtroFecha: $("filtroFecha"),
        filtroProducto: $("filtroProducto"),
        filtroTipoInventario: $("filtroTipoInventario"),
        filtroTipoMovimiento: $("filtroTipoMovimiento"),
        btnBorrarFiltros: $("btnBorrarFiltros"),

        buscarProductos: $("buscarProductos"),
        filtroZonaProductos: $("filtroZonaProductos"),
        filtroNivelProductos: $("filtroNivelProductos"),
        filtroEstadoProductos: $("filtroEstadoProductos"),
        btnLimpiarBusquedaProductos: $("btnLimpiarBusquedaProductos"),
        contadorProductosBusqueda: $("contadorProductosBusqueda"),

        buscarInsumos: $("buscarInsumos"),
        filtroNivelInsumos: $("filtroNivelInsumos"),
        filtroEstadoInsumos: $("filtroEstadoInsumos"),
        btnLimpiarBusquedaInsumos: $("btnLimpiarBusquedaInsumos"),
        contadorInsumosBusqueda: $("contadorInsumosBusqueda"),

        mesInventario: $("mesInventario"),
        tablaInventarioMensualProductos: $("tablaInventarioMensualProductos"),
        tablaInventarioMensualInsumos: $("tablaInventarioMensualInsumos"),
        totalProductosMensual: $("totalProductosMensual"),
        totalInsumosMensual: $("totalInsumosMensual"),
        totalInventarioMensual: $("totalInventarioMensual"),
        btnDescargarInventario: $("btnDescargarInventario")
    };

    // =====================================================
    // 3. CONFIGURACIÓN DE API
    // =====================================================

    const API_INVENTARIO = "http://localhost:3000/api/inventario";
    const API_CONFIGURACION = "http://localhost:3000/api/configuracion";

    async function consultarAPI(base, ruta, opciones = {}) {
        const token = Auth.obtenerToken();

        if (!token) {
            throw new Error("No hay una sesión activa. Inicia sesión nuevamente.");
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

    const apiInventario = (ruta, opciones = {}) =>
        consultarAPI(API_INVENTARIO, ruta, opciones);

    const apiConfiguracion = (ruta, opciones = {}) =>
        consultarAPI(API_CONFIGURACION, ruta, opciones);

    // =====================================================
    // 4. FUNCIONES GENERALES
    // =====================================================

    const numero = valor => {
        const resultado = Number(valor);
        return Number.isFinite(resultado) ? resultado : 0;
    };

    const fechaLocal = () => {
        const hoy = new Date();
        return new Date(
            hoy.getTime() - hoy.getTimezoneOffset() * 60000
        ).toISOString().slice(0, 10);
    };

    const obtenerFecha = fecha => {
        if (!fecha) return "";
        if (fecha instanceof Date) return fecha.toISOString().slice(0, 10);
        return String(fecha).slice(0, 10);
    };

    function formatearFecha(fecha) {
        const texto = obtenerFecha(fecha);
        if (!texto) return "";

        const [anio, mes, dia] = texto.split("-");
        return `${dia}/${mes}/${anio}`;
    }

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

    function cerrarModal(id) {
        const modal = $(id);

        if (!modal || !window.bootstrap?.Modal) return;

        const instancia = bootstrap.Modal.getInstance(modal);
        if (instancia) instancia.hide();
    }

    function mostrarMensajeTabla(tabla, columnas, mensaje) {
        tabla.innerHTML = `
            <tr>
                <td colspan="${columnas}"
                    class="text-center textSecondary fw-semibold">
                    ${escapar(mensaje)}
                </td>
            </tr>
        `;
    }

    function obtenerUnidad(idUnidad) {
        return UNIT_TYPES.find(
            unidad => Number(unidad.id_unit) === Number(idUnidad)
        );
    }

    function obtenerZona(idZona) {
        return ZONES.find(
            zona => Number(zona.id_zone) === Number(idZona)
        );
    }

    function obtenerNombreUnidad(elemento) {
        return elemento.unit_name ||
            elemento.name_unit ||
            obtenerUnidad(elemento.id_unit_type)?.name_unit ||
            "Sin unidad";
    }

    function obtenerNombreZona(producto) {
        return producto.zone_name ||
            producto.name_zone ||
            obtenerZona(producto.id_zone)?.name_zone ||
            "Sin zona";
    }

    function obtenerEstado(elemento, campo) {
        return elemento[campo] || "AC";
    }

    function estaActivo(elemento, campo) {
        return obtenerEstado(elemento, campo) === "AC";
    }

    function obtenerNivel(existencia, minimo) {
        if (existencia <= minimo) return "Bajo";
        if (existencia <= minimo * 2) return "Medio";
        return "Alto";
    }

    function colorNivel(nivel) {
        if (nivel === "Bajo") return "text-danger";
        if (nivel === "Medio") return "text-warning";
        return "text-success";
    }

    // Normaliza texto para que las búsquedas ignoren mayúsculas
    // y tildes. Ejemplo: "camion" también encuentra "Camión".
    function normalizarTexto(valor) {
        return String(valor ?? "")
            .trim()
            .toLocaleLowerCase("es")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "");
    }

    // =====================================================
    // 5. CARGAR DATOS DESDE MYSQL
    // =====================================================

    async function cargarDatosDesdeBD() {
        const [
            productos,
            insumos,
            movimientos,
            unidades,
            zonas
        ] = await Promise.all([
            apiInventario("/productos"),
            apiInventario("/insumos"),
            apiInventario("/movimientos"),
            apiConfiguracion("/unidades"),
            apiConfiguracion("/zonas")
        ]);

        if (
            !Array.isArray(productos) ||
            !Array.isArray(insumos) ||
            !Array.isArray(movimientos) ||
            !Array.isArray(unidades) ||
            !Array.isArray(zonas)
        ) {
            throw new Error(
                "El servidor devolvió información con un formato incorrecto."
            );
        }

        PRODUCTS = productos;
        SUPPLIES = insumos;
        MOVEMENTS = movimientos;
        UNIT_TYPES = unidades;
        ZONES = zonas;
    }

    // =====================================================
    // 6. CARGAR LISTAS DE CONFIGURACIÓN
    // =====================================================

    function cargarUnidades() {
        const selects = [
            elementos.unidadProducto,
            elementos.unidadInsumo
        ];

        selects.forEach(select => {
            const valorAnterior = select.value;

            select.innerHTML = `
                <option value="">Seleccionar unidad</option>
            `;

            UNIT_TYPES
                .filter(unidad => estaActivo(unidad, "status_unit"))
                .forEach(unidad => {
                    const opcion = document.createElement("option");
                    opcion.value = unidad.id_unit;
                    opcion.textContent = unidad.name_unit;
                    select.appendChild(opcion);
                });

            if ([...select.options].some(
                opcion => opcion.value === valorAnterior
            )) {
                select.value = valorAnterior;
            }
        });
    }

    function cargarZonas() {
        const selects = [
            {
                elemento: elementos.zonaProducto,
                textoInicial: "Seleccionar zona"
            },
            {
                elemento: elementos.filtroZonaProductos,
                textoInicial: "Todas las zonas"
            }
        ];

        selects.forEach(({ elemento: select, textoInicial }) => {
            const valorAnterior = select.value;

            select.innerHTML = "";

            const opcionInicial = document.createElement("option");
            opcionInicial.value = "";
            opcionInicial.textContent = textoInicial;
            select.appendChild(opcionInicial);

            ZONES
                .filter(zona => estaActivo(zona, "status_zone"))
                .forEach(zona => {
                    const opcion = document.createElement("option");
                    opcion.value = zona.id_zone;
                    opcion.textContent = zona.name_zone;
                    select.appendChild(opcion);
                });

            if ([...select.options].some(
                opcion => opcion.value === valorAnterior
            )) {
                select.value = valorAnterior;
            }
        });
    }

    // =====================================================
    // 7. PRODUCTOS PARA LA VENTA
    // =====================================================

    function mostrarProductos(lista = PRODUCTS) {
        const tabla = elementos.tablaProductos;
        tabla.innerHTML = "";

        if (!lista.length) {
            const hayFiltros =
                elementos.buscarProductos.value.trim() ||
                elementos.filtroZonaProductos.value ||
                elementos.filtroNivelProductos.value ||
                elementos.filtroEstadoProductos.value;

            mostrarMensajeTabla(
                tabla,
                10,
                hayFiltros
                    ? "No se encontraron productos con esos criterios."
                    : "No hay productos registrados."
            );

            elementos.contadorProductosBusqueda.textContent =
                `0 de ${PRODUCTS.length} productos`;

            return;
        }

        lista.forEach(producto => {
            const existencia = numero(producto.stock_current);
            const minimo = numero(producto.min_stock);
            const nivel = obtenerNivel(existencia, minimo);
            const activo = estaActivo(producto, "status_prod");
            const fila = document.createElement("tr");

            fila.innerHTML = `
                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${escapar(producto.name_prod)}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${escapar(obtenerNombreZona(producto))}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${escapar(obtenerNombreUnidad(producto))}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${formatoCOP(producto.sale_price)}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${formatoCOP(producto.avg_purchase_cost)}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${existencia}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${minimo}
                    </h6>
                </td>

                <td>
                    <h6 class="${colorNivel(nivel)} fw-semibold">
                        ${nivel}
                    </h6>
                </td>

                <td>
                    <span class="badge ${activo ? "bg-success" : "bg-secondary"}">
                        ${activo ? "Activo" : "Inactivo"}
                    </span>
                </td>

                <td>
                    <span class="textSecondary">—</span>
                </td>
            `;

            tabla.appendChild(fila);
        });

        elementos.contadorProductosBusqueda.textContent =
            `Mostrando ${lista.length} de ${PRODUCTS.length} productos`;
    }

    // Aplica simultáneamente nombre, zona, nivel y estado.
    function filtrarProductos() {
        const texto = normalizarTexto(elementos.buscarProductos.value);
        const zona = elementos.filtroZonaProductos.value;
        const nivelSeleccionado = elementos.filtroNivelProductos.value;
        const estado = elementos.filtroEstadoProductos.value;

        const filtrados = PRODUCTS.filter(producto => {
            const coincideNombre =
                !texto ||
                normalizarTexto(producto.name_prod).includes(texto);

            const coincideZona =
                !zona ||
                Number(producto.id_zone) === Number(zona);

            const nivel = obtenerNivel(
                numero(producto.stock_current),
                numero(producto.min_stock)
            ).toUpperCase();

            const coincideNivel =
                !nivelSeleccionado || nivel === nivelSeleccionado;

            const coincideEstado =
                !estado ||
                obtenerEstado(producto, "status_prod") === estado;

            return (
                coincideNombre &&
                coincideZona &&
                coincideNivel &&
                coincideEstado
            );
        });

        mostrarProductos(filtrados);
    }

    elementos.buscarProductos.addEventListener("input", filtrarProductos);
    elementos.filtroZonaProductos.addEventListener("change", filtrarProductos);
    elementos.filtroNivelProductos.addEventListener("change", filtrarProductos);
    elementos.filtroEstadoProductos.addEventListener("change", filtrarProductos);

    elementos.btnLimpiarBusquedaProductos.addEventListener("click", () => {
        elementos.buscarProductos.value = "";
        elementos.filtroZonaProductos.value = "";
        elementos.filtroNivelProductos.value = "";
        elementos.filtroEstadoProductos.value = "";

        filtrarProductos();
    });

    // =====================================================
    // 8. REGISTRAR PRODUCTOS
    // =====================================================

    elementos.formularioProducto.addEventListener(
        "submit",
        async event => {
            event.preventDefault();

            const datos = {
                name_prod: elementos.nombreProducto.value.trim(),
                description: elementos.descripcionProducto.value.trim(),
                id_zone: Number(elementos.zonaProducto.value),
                id_unit_type: Number(elementos.unidadProducto.value),
                avg_purchase_cost: Number(elementos.costoProducto.value),
                sale_price: Number(elementos.precioVentaProducto.value),
                existenciaInicial: Number(
                    elementos.existenciaInicialProducto.value
                ),
                min_stock: Number(elementos.stockMinimoProducto.value)
            };

            if (
                !datos.name_prod ||
                !Number.isInteger(datos.id_zone) ||
                !Number.isInteger(datos.id_unit_type) ||
                !Number.isFinite(datos.avg_purchase_cost) ||
                datos.avg_purchase_cost < 0 ||
                !Number.isFinite(datos.sale_price) ||
                datos.sale_price < 0 ||
                !Number.isFinite(datos.existenciaInicial) ||
                datos.existenciaInicial < 0 ||
                !Number.isFinite(datos.min_stock) ||
                datos.min_stock < 0
            ) {
                alert("Verifica los datos del producto.");
                return;
            }

            if (PRODUCTS.some(producto =>
                producto.name_prod.trim().toLowerCase() ===
                datos.name_prod.toLowerCase()
            )) {
                alert("Ya existe un producto con ese nombre.");
                return;
            }

            try {
                await apiInventario("/productos", {
                    method: "POST",
                    body: JSON.stringify(datos)
                });

                await cargarDatosDesdeBD();

                cargarUnidades();
                cargarZonas();
                actualizarVistas();

                elementos.formularioProducto.reset();
                cerrarModal("modalProducto");

                alert("Producto registrado correctamente.");

            } catch (error) {
                console.error("Error al registrar producto:", error);
                alert(error.message);
            }
        }
    );

    // =====================================================
    // 9. INSUMOS
    // =====================================================

    function mostrarInsumos(lista = SUPPLIES) {
        const tabla = elementos.tablaInsumos;
        tabla.innerHTML = "";

        if (!lista.length) {
            const hayFiltros =
                elementos.buscarInsumos.value.trim() ||
                elementos.filtroNivelInsumos.value ||
                elementos.filtroEstadoInsumos.value;

            mostrarMensajeTabla(
                tabla,
                8,
                hayFiltros
                    ? "No se encontraron insumos con esos criterios."
                    : "No hay insumos registrados."
            );

            elementos.contadorInsumosBusqueda.textContent =
                `0 de ${SUPPLIES.length} insumos`;

            return;
        }

        lista.forEach(insumo => {
            const existencia = numero(insumo.stock_current);
            const minimo = numero(insumo.min_stock);
            const nivel = obtenerNivel(existencia, minimo);
            const activo = estaActivo(insumo, "status_supply");
            const fila = document.createElement("tr");

            fila.innerHTML = `
                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${escapar(insumo.name_supply)}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${escapar(obtenerNombreUnidad(insumo))}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${formatoCOP(insumo.avg_purchase_cost)}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${existencia}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${minimo}
                    </h6>
                </td>

                <td>
                    <h6 class="${colorNivel(nivel)} fw-semibold">
                        ${nivel}
                    </h6>
                </td>

                <td>
                    <span class="badge ${activo ? "bg-success" : "bg-secondary"}">
                        ${activo ? "Activo" : "Inactivo"}
                    </span>
                </td>

                <td>
                    <span class="textSecondary">—</span>
                </td>
            `;

            tabla.appendChild(fila);
        });

        elementos.contadorInsumosBusqueda.textContent =
            `Mostrando ${lista.length} de ${SUPPLIES.length} insumos`;
    }

    // Aplica simultáneamente nombre, nivel y estado.
    function filtrarInsumos() {
        const texto = normalizarTexto(elementos.buscarInsumos.value);
        const nivelSeleccionado = elementos.filtroNivelInsumos.value;
        const estado = elementos.filtroEstadoInsumos.value;

        const filtrados = SUPPLIES.filter(insumo => {
            const coincideNombre =
                !texto ||
                normalizarTexto(insumo.name_supply).includes(texto);

            const nivel = obtenerNivel(
                numero(insumo.stock_current),
                numero(insumo.min_stock)
            ).toUpperCase();

            const coincideNivel =
                !nivelSeleccionado || nivel === nivelSeleccionado;

            const coincideEstado =
                !estado ||
                obtenerEstado(insumo, "status_supply") === estado;

            return coincideNombre && coincideNivel && coincideEstado;
        });

        mostrarInsumos(filtrados);
    }

    elementos.buscarInsumos.addEventListener("input", filtrarInsumos);
    elementos.filtroNivelInsumos.addEventListener("change", filtrarInsumos);
    elementos.filtroEstadoInsumos.addEventListener("change", filtrarInsumos);

    elementos.btnLimpiarBusquedaInsumos.addEventListener("click", () => {
        elementos.buscarInsumos.value = "";
        elementos.filtroNivelInsumos.value = "";
        elementos.filtroEstadoInsumos.value = "";

        filtrarInsumos();
    });

    // =====================================================
    // 10. REGISTRAR INSUMOS
    // =====================================================

    elementos.formularioInsumo.addEventListener(
        "submit",
        async event => {
            event.preventDefault();

            const datos = {
                name_supply: elementos.nombreInsumo.value.trim(),
                description: elementos.descripcionInsumo.value.trim(),
                id_unit_type: Number(elementos.unidadInsumo.value),
                avg_purchase_cost: Number(elementos.costoInsumo.value),
                existenciaInicial: Number(
                    elementos.existenciaInicialInsumo.value
                ),
                min_stock: Number(elementos.stockMinimoInsumo.value)
            };

            if (
                !datos.name_supply ||
                !Number.isInteger(datos.id_unit_type) ||
                !Number.isFinite(datos.avg_purchase_cost) ||
                datos.avg_purchase_cost < 0 ||
                !Number.isFinite(datos.existenciaInicial) ||
                datos.existenciaInicial < 0 ||
                !Number.isFinite(datos.min_stock) ||
                datos.min_stock < 0
            ) {
                alert("Verifica los datos del insumo.");
                return;
            }

            if (SUPPLIES.some(insumo =>
                insumo.name_supply.trim().toLowerCase() ===
                datos.name_supply.toLowerCase()
            )) {
                alert("Ya existe un insumo con ese nombre.");
                return;
            }

            try {
                await apiInventario("/insumos", {
                    method: "POST",
                    body: JSON.stringify(datos)
                });

                await cargarDatosDesdeBD();

                cargarUnidades();
                actualizarVistas();

                elementos.formularioInsumo.reset();
                cerrarModal("modalInsumo");

                alert("Insumo registrado correctamente.");

            } catch (error) {
                console.error("Error al registrar insumo:", error);
                alert(error.message);
            }
        }
    );

    // =====================================================
    // 11. MOVIMIENTOS: SELECCIÓN DE INVENTARIO
    // =====================================================

    function obtenerElementosSeleccionados() {
        if (elementos.tipoInventarioMovimiento.value === "PRODUCTO") {
            return PRODUCTS;
        }

        if (elementos.tipoInventarioMovimiento.value === "INSUMO") {
            return SUPPLIES;
        }

        return [];
    }

    function obtenerNombreElemento(elemento, tipo) {
        return tipo === "PRODUCTO"
            ? elemento.name_prod
            : elemento.name_supply;
    }

    function obtenerIdElemento(elemento, tipo) {
        return tipo === "PRODUCTO"
            ? elemento.id_prod
            : elemento.id_supply;
    }

    function cargarElementosMovimiento() {
        const tipo = elementos.tipoInventarioMovimiento.value;
        const select = elementos.elementoMovimiento;
        const valorAnterior = select.value;

        select.innerHTML = "";

        if (!tipo) {
            select.innerHTML = `
                <option value="">
                    Primero selecciona el tipo de inventario
                </option>
            `;

            select.disabled = true;
            mostrarExistenciaMovimiento();
            return;
        }

        select.innerHTML = `
            <option value="">Seleccionar elemento</option>
        `;

        obtenerElementosSeleccionados()
            .filter(elemento => {
                return tipo === "PRODUCTO"
                    ? estaActivo(elemento, "status_prod")
                    : estaActivo(elemento, "status_supply");
            })
            .forEach(elemento => {
                const opcion = document.createElement("option");

                opcion.value = obtenerIdElemento(elemento, tipo);
                opcion.textContent = obtenerNombreElemento(elemento, tipo);

                select.appendChild(opcion);
            });

        select.disabled = false;

        if ([...select.options].some(
            opcion => opcion.value === valorAnterior
        )) {
            select.value = valorAnterior;
        }

        mostrarExistenciaMovimiento();
    }

    function obtenerElementoMovimiento() {
        const tipo = elementos.tipoInventarioMovimiento.value;
        const id = Number(elementos.elementoMovimiento.value);

        if (!tipo || !id) return null;

        return obtenerElementosSeleccionados().find(
            elemento =>
                Number(obtenerIdElemento(elemento, tipo)) === id
        ) || null;
    }

    function mostrarExistenciaMovimiento() {
        const elemento = obtenerElementoMovimiento();

        if (!elemento) {
            elementos.existenciaElemento.textContent =
                "Existencia actual: ---";
            return;
        }

        elementos.existenciaElemento.textContent =
            `Existencia actual: ${numero(elemento.stock_current)}`;
    }

    elementos.tipoInventarioMovimiento.addEventListener(
        "change",
        cargarElementosMovimiento
    );

    elementos.elementoMovimiento.addEventListener(
        "change",
        mostrarExistenciaMovimiento
    );

    // =====================================================
    // 12. ORIGEN DEL MOVIMIENTO
    // =====================================================

    function actualizarOrigenMovimiento() {
        const tipoMovimiento = document.querySelector(
            'input[name="tipoMovimiento"]:checked'
        )?.value;

        const origen = elementos.origenMovimiento;

        const opcionCompra = [...origen.options].find(
            opcion => opcion.value === "PURCHASE"
        );

        const opcionManual = [...origen.options].find(
            opcion => opcion.value === "MANUAL"
        );

        const opcionAjuste = [...origen.options].find(
            opcion => opcion.value === "ADJUST"
        );

        if (opcionCompra) {
            opcionCompra.disabled = tipoMovimiento !== "entrada";
        }

        if (opcionManual) {
            opcionManual.disabled = false;
        }

        if (opcionAjuste) {
            opcionAjuste.disabled = false;
        }

        if (
            origen.value === "PURCHASE" &&
            tipoMovimiento !== "entrada"
        ) {
            origen.value = "";
        }
    }

    document.querySelectorAll(
        'input[name="tipoMovimiento"]'
    ).forEach(radio => {
        radio.addEventListener("change", actualizarOrigenMovimiento);
    });

    // =====================================================
    // 13. REGISTRAR MOVIMIENTOS
    // =====================================================

    elementos.formularioMovimiento.addEventListener(
        "submit",
        async event => {
            event.preventDefault();

            const tipoInventario =
                elementos.tipoInventarioMovimiento.value;

            const tipoMovimiento = document.querySelector(
                'input[name="tipoMovimiento"]:checked'
            )?.value;

            const origen = elementos.origenMovimiento.value;
            const elemento = obtenerElementoMovimiento();
            const fecha = elementos.fechaMovimiento.value;

            const cantidad = Number(
                elementos.cantidadMovimiento.value
            );

            const costo = Number(
                elementos.costoMovimiento.value
            );

            const nota = elementos.notaMovimiento.value.trim();

            if (
                !tipoInventario ||
                !elemento ||
                !["entrada", "salida"].includes(tipoMovimiento) ||
                !["PURCHASE", "MANUAL", "ADJUST"].includes(origen) ||
                !fecha ||
                !Number.isFinite(cantidad) ||
                cantidad <= 0 ||
                !Number.isFinite(costo) ||
                costo < 0
            ) {
                alert("Verifica los datos del movimiento.");
                return;
            }

            if (
                tipoMovimiento === "salida" &&
                cantidad > numero(elemento.stock_current)
            ) {
                alert(
                    `Existencia insuficiente. Disponible: ${numero(elemento.stock_current)}`
                );
                return;
            }

            if (
                tipoMovimiento === "salida" &&
                origen === "PURCHASE"
            ) {
                alert("Una salida no puede tener origen de compra.");
                return;
            }

            if (
                tipoMovimiento === "entrada" &&
                origen === "PURCHASE" &&
                costo <= 0
            ) {
                alert(
                    "Para registrar una compra debes ingresar el costo unitario."
                );
                return;
            }

            const datos = {
                inventory_type: tipoInventario,
                id_item: Number(
                    obtenerIdElemento(elemento, tipoInventario)
                ),
                date_movement: fecha,
                tipo: tipoMovimiento,
                source_type: origen,
                cantidad,
                unit_cost: costo,
                note: nota || null
            };

            try {
                await apiInventario("/movimientos", {
                    method: "POST",
                    body: JSON.stringify(datos)
                });

                await cargarDatosDesdeBD();
                actualizarVistas();

                elementos.formularioMovimiento.reset();
                elementos.fechaMovimiento.value = fechaLocal();

                elementos.elementoMovimiento.innerHTML = `
                    <option value="">
                        Primero selecciona el tipo de inventario
                    </option>
                `;

                elementos.elementoMovimiento.disabled = true;

                elementos.existenciaElemento.textContent =
                    "Existencia actual: ---";

                actualizarOrigenMovimiento();
                cerrarModal("modalMovimiento");

                alert("Movimiento registrado correctamente.");

            } catch (error) {
                console.error("Error al registrar movimiento:", error);
                alert(error.message);
            }
        }
    );

    // =====================================================
    // 14. MOVIMIENTOS UNIFICADOS
    // =====================================================

    function obtenerNombreOrigen(origen) {
        const nombres = {
            INITIAL: "Inventario inicial",
            PURCHASE: "Compra",
            MANUAL: "Manual",
            SALE: "Venta",
            ADJUST: "Ajuste"
        };

        return nombres[origen] || origen || "—";
    }

    function mostrarMovimientos(lista = MOVEMENTS) {
        const tabla = elementos.tablaMovimientos;
        tabla.innerHTML = "";

        const ordenados = [...lista].sort((a, b) => {
            return obtenerFecha(b.date_movement)
                .localeCompare(obtenerFecha(a.date_movement)) ||
                numero(b.id_movement) - numero(a.id_movement);
        });

        if (!ordenados.length) {
            mostrarMensajeTabla(
                tabla,
                9,
                "No hay movimientos registrados."
            );
            return;
        }

        ordenados.forEach(movimiento => {
            const esProducto =
                movimiento.inventory_type === "PRODUCTO";

            const entrada =
                movimiento.movement_type === "ENT";

            const fila = document.createElement("tr");

            fila.innerHTML = `
                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${formatearFecha(movimiento.date_movement)}
                    </h6>
                </td>

                <td>
                    <span class="badge ${esProducto ? "bg-primary" : "bg-info text-dark"}">
                        ${esProducto ? "Producto" : "Insumo"}
                    </span>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${escapar(movimiento.item_name || "Sin nombre")}
                    </h6>
                </td>

                <td>
                    <span class="badge ${entrada ? "bg-success" : "bg-danger"}">
                        ${entrada ? "Entrada" : "Salida"}
                    </span>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${escapar(obtenerNombreOrigen(movimiento.source_type))}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${numero(movimiento.quantity)}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${formatoCOP(movimiento.unit_cost)}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${formatoCOP(movimiento.total_cost)}
                    </h6>
                </td>

                <td>
                    <small class="textSecondary">
                        ${escapar(movimiento.note || "—")}
                    </small>
                </td>
            `;

            tabla.appendChild(fila);
        });
    }

    // =====================================================
    // 15. FILTROS DE MOVIMIENTOS
    // =====================================================

    function filtrarMovimientos() {
        const fecha = elementos.filtroFecha.value;

        const nombre = normalizarTexto(
            elementos.filtroProducto.value
        );

        const tipoInventario =
            elementos.filtroTipoInventario.value;

        const tipoMovimiento =
            elementos.filtroTipoMovimiento.value;

        const filtrados = MOVEMENTS.filter(movimiento => {
            const coincideFecha =
                !fecha ||
                obtenerFecha(movimiento.date_movement) === fecha;

            const coincideNombre =
                !nombre ||
                normalizarTexto(movimiento.item_name).includes(nombre);

            const coincideInventario =
                !tipoInventario ||
                movimiento.inventory_type === tipoInventario;

            const coincideMovimiento =
                !tipoMovimiento ||
                movimiento.movement_type === tipoMovimiento;

            return (
                coincideFecha &&
                coincideNombre &&
                coincideInventario &&
                coincideMovimiento
            );
        });

        mostrarMovimientos(filtrados);
    }

    elementos.filtroFecha.addEventListener(
        "change",
        filtrarMovimientos
    );

    elementos.filtroProducto.addEventListener(
        "input",
        filtrarMovimientos
    );

    elementos.filtroTipoInventario.addEventListener(
        "change",
        filtrarMovimientos
    );

    elementos.filtroTipoMovimiento.addEventListener(
        "change",
        filtrarMovimientos
    );

    elementos.btnBorrarFiltros.addEventListener("click", () => {
        elementos.filtroFecha.value = "";
        elementos.filtroProducto.value = "";
        elementos.filtroTipoInventario.value = "";
        elementos.filtroTipoMovimiento.value = "";

        mostrarMovimientos();
    });

    // =====================================================
    // 16. INVENTARIO MENSUAL
    // =====================================================

    function obtenerMesesDisponibles() {
        const meses = new Set();

        MOVEMENTS.forEach(movimiento => {
            const fecha = obtenerFecha(movimiento.date_movement);

            if (fecha) meses.add(fecha.slice(0, 7));
        });

        meses.add(fechaLocal().slice(0, 7));

        return [...meses].sort().reverse();
    }

    function cargarMeses() {
        const valorAnterior = elementos.mesInventario.value;
        const meses = obtenerMesesDisponibles();

        elementos.mesInventario.innerHTML = `
            <option value="">Seleccionar mes</option>
        `;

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

            elementos.mesInventario.appendChild(opcion);
        });

        if (meses.includes(valorAnterior)) {
            elementos.mesInventario.value = valorAnterior;
        } else {
            elementos.mesInventario.value = meses[0] || "";
        }

        mostrarInventarioMensual();
    }

    function obtenerSaldoAlCorte(tipo, id, limite) {
        const movimientos = MOVEMENTS.filter(movimiento => {
            return (
                movimiento.inventory_type === tipo &&
                Number(movimiento.id_item) === Number(id) &&
                obtenerFecha(movimiento.date_movement) < limite
            );
        });

        return movimientos.reduce((saldo, movimiento) => {
            const cantidad = numero(movimiento.quantity);

            return movimiento.movement_type === "ENT"
                ? saldo + cantidad
                : saldo - cantidad;
        }, 0);
    }

    function calcularInventarioMensual(mes) {
        if (!mes) {
            return {
                productos: [],
                insumos: []
            };
        }

        const [anio, mesNumero] = mes.split("-");

        const fechaLimite = new Date(
            Number(anio),
            Number(mesNumero),
            1
        );

        const limite =
            `${fechaLimite.getFullYear()}-${String(
                fechaLimite.getMonth() + 1
            ).padStart(2, "0")}-01`;

        const productos = PRODUCTS.map(producto => {
            const cantidad = Math.max(
                0,
                obtenerSaldoAlCorte(
                    "PRODUCTO",
                    producto.id_prod,
                    limite
                )
            );

            const costo = numero(producto.avg_purchase_cost);

            return {
                nombre: producto.name_prod,
                zona: obtenerNombreZona(producto),
                unidad: obtenerNombreUnidad(producto),
                cantidad,
                costoUnitario: costo,
                valorTotal: cantidad * costo
            };
        }).filter(producto => producto.cantidad > 0);

        const insumos = SUPPLIES.map(insumo => {
            const cantidad = Math.max(
                0,
                obtenerSaldoAlCorte(
                    "INSUMO",
                    insumo.id_supply,
                    limite
                )
            );

            const costo = numero(insumo.avg_purchase_cost);

            return {
                nombre: insumo.name_supply,
                unidad: obtenerNombreUnidad(insumo),
                cantidad,
                costoUnitario: costo,
                valorTotal: cantidad * costo
            };
        }).filter(insumo => insumo.cantidad > 0);

        return {
            productos,
            insumos
        };
    }

    function mostrarInventarioMensual() {
        const mes = elementos.mesInventario.value;

        if (!mes) {
            inventarioProductosMensual = [];
            inventarioInsumosMensual = [];

            mostrarMensajeTabla(
                elementos.tablaInventarioMensualProductos,
                5,
                "Selecciona un periodo."
            );

            mostrarMensajeTabla(
                elementos.tablaInventarioMensualInsumos,
                4,
                "Selecciona un periodo."
            );

            elementos.totalProductosMensual.textContent = formatoCOP(0);
            elementos.totalInsumosMensual.textContent = formatoCOP(0);
            elementos.totalInventarioMensual.textContent = formatoCOP(0);

            return;
        }

        const inventario = calcularInventarioMensual(mes);

        inventarioProductosMensual = inventario.productos;
        inventarioInsumosMensual = inventario.insumos;

        // PRODUCTOS
        const tablaProductos =
            elementos.tablaInventarioMensualProductos;

        tablaProductos.innerHTML = "";

        let totalProductos = 0;

        inventarioProductosMensual
            .sort((a, b) =>
                a.zona.localeCompare(b.zona, "es") ||
                a.nombre.localeCompare(b.nombre, "es")
            )
            .forEach(producto => {
                totalProductos += producto.valorTotal;

                const fila = document.createElement("tr");

                fila.innerHTML = `
                    <td>
                        <h6 class="textSecondary fw-semibold">
                            ${escapar(producto.zona)}
                        </h6>
                    </td>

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
                    </td>
                `;

                tablaProductos.appendChild(fila);
            });

        if (!inventarioProductosMensual.length) {
            mostrarMensajeTabla(
                tablaProductos,
                5,
                "No hay productos con existencia en este periodo."
            );
        }

        // INSUMOS
        const tablaInsumos =
            elementos.tablaInventarioMensualInsumos;

        tablaInsumos.innerHTML = "";

        let totalInsumos = 0;

        inventarioInsumosMensual.forEach(insumo => {
            totalInsumos += insumo.valorTotal;

            const fila = document.createElement("tr");

            fila.innerHTML = `
                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${escapar(insumo.nombre)}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${insumo.cantidad} ${escapar(insumo.unidad)}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${formatoCOP(insumo.costoUnitario)}
                    </h6>
                </td>

                <td>
                    <h6 class="textSecondary fw-semibold">
                        ${formatoCOP(insumo.valorTotal)}
                    </h6>
                </td>
            `;

            tablaInsumos.appendChild(fila);
        });

        if (!inventarioInsumosMensual.length) {
            mostrarMensajeTabla(
                tablaInsumos,
                4,
                "No hay insumos con existencia en este periodo."
            );
        }

        // TOTALES
        elementos.totalProductosMensual.textContent =
            formatoCOP(totalProductos);

        elementos.totalInsumosMensual.textContent =
            formatoCOP(totalInsumos);

        elementos.totalInventarioMensual.textContent =
            formatoCOP(totalProductos + totalInsumos);
    }

    elementos.mesInventario.addEventListener(
        "change",
        mostrarInventarioMensual
    );

    // =====================================================
    // 17. DESCARGAR INVENTARIO MENSUAL PDF
    // =====================================================

    elementos.btnDescargarInventario.addEventListener(
        "click",
        () => {
            const mes = elementos.mesInventario.value;

            if (!mes) {
                alert("Selecciona un mes para descargar el inventario.");
                return;
            }

            if (!window.jspdf?.jsPDF) {
                alert("No se pudo cargar la librería jsPDF.");
                return;
            }

            const { jsPDF } = window.jspdf;
            const documento = new jsPDF();

            if (typeof documento.autoTable !== "function") {
                alert("No se pudo cargar jsPDF-AutoTable.");
                return;
            }

            const [anio, mesNumero] = mes.split("-");

            const nombreMes = new Date(
                Number(anio),
                Number(mesNumero) - 1,
                1
            ).toLocaleDateString("es-CO", {
                month: "long",
                year: "numeric"
            });

            const totalProductos =
                inventarioProductosMensual.reduce(
                    (total, producto) => total + producto.valorTotal,
                    0
                );

            const totalInsumos =
                inventarioInsumosMensual.reduce(
                    (total, insumo) => total + insumo.valorTotal,
                    0
                );

            documento.setFontSize(16);
            documento.text("EL CASTILLO", 14, 18);

            documento.setFontSize(13);
            documento.text("INVENTARIO MENSUAL", 14, 27);

            documento.setFontSize(10);
            documento.text(`Periodo: ${nombreMes}`, 14, 35);

            documento.text(
                `Fecha de consulta: ${formatearFecha(fechaLocal())}`,
                14,
                41
            );

            // PRODUCTOS
            documento.setFontSize(12);
            documento.text("PRODUCTOS PARA LA VENTA", 14, 51);

            documento.autoTable({
                startY: 55,

                head: [[
                    "Zona",
                    "Producto",
                    "Cantidad",
                    "Costo unitario",
                    "Valor total"
                ]],

                body: inventarioProductosMensual.map(producto => [
                    producto.zona,
                    producto.nombre,
                    `${producto.cantidad} ${producto.unidad}`,
                    formatoCOP(producto.costoUnitario),
                    formatoCOP(producto.valorTotal)
                ]),

                foot: [[
                    "",
                    "",
                    "",
                    "Total productos",
                    formatoCOP(totalProductos)
                ]],

                theme: "grid",

                styles: {
                    fontSize: 8,
                    cellPadding: 2
                },

                headStyles: {
                    fillColor: [70, 70, 70]
                },

                footStyles: {
                    fontStyle: "bold"
                }
            });

            // INSUMOS
            const posicionInsumos =
                documento.lastAutoTable.finalY + 12;

            documento.setFontSize(12);
            documento.text("INSUMOS", 14, posicionInsumos);

            documento.autoTable({
                startY: posicionInsumos + 4,

                head: [[
                    "Insumo",
                    "Cantidad",
                    "Costo unitario",
                    "Valor total"
                ]],

                body: inventarioInsumosMensual.map(insumo => [
                    insumo.nombre,
                    `${insumo.cantidad} ${insumo.unidad}`,
                    formatoCOP(insumo.costoUnitario),
                    formatoCOP(insumo.valorTotal)
                ]),

                foot: [[
                    "",
                    "",
                    "Total insumos",
                    formatoCOP(totalInsumos)
                ]],

                theme: "grid",

                styles: {
                    fontSize: 8,
                    cellPadding: 2
                },

                headStyles: {
                    fillColor: [70, 70, 70]
                },

                footStyles: {
                    fontStyle: "bold"
                }
            });

            // TOTAL GENERAL
            const posicionTotal =
                documento.lastAutoTable.finalY + 12;

            if (posicionTotal > 270) {
                documento.addPage();
            }

            documento.setFontSize(12);

            documento.text(
                `VALOR TOTAL DEL INVENTARIO: ${formatoCOP(totalProductos + totalInsumos)}`,
                14,
                posicionTotal > 270 ? 20 : posicionTotal
            );

            documento.save(`Inventario_El_Castillo_${mes}.pdf`);
        }
    );

    // =====================================================
    // 18. ACTUALIZAR VISTAS
    // =====================================================

    function actualizarVistas() {
        // Se conservan los filtros que el usuario tenga seleccionados.
        filtrarProductos();
        filtrarInsumos();

        mostrarMovimientos();
        cargarElementosMovimiento();
        cargarMeses();
    }

    // =====================================================
    // 19. INICIALIZACIÓN
    // =====================================================

    async function inicializarInventario() {
        try {
            await cargarDatosDesdeBD();

            cargarUnidades();
            cargarZonas();

            elementos.fechaMovimiento.value = fechaLocal();

            actualizarOrigenMovimiento();
            actualizarVistas();

            console.log(
                "Inventario de El Castillo cargado correctamente."
            );

        } catch (error) {
            console.error(
                "Error al inicializar inventario:",
                error
            );

            mostrarMensajeTabla(
                elementos.tablaProductos,
                10,
                "No fue posible cargar los productos."
            );

            mostrarMensajeTabla(
                elementos.tablaInsumos,
                8,
                "No fue posible cargar los insumos."
            );

            mostrarMensajeTabla(
                elementos.tablaMovimientos,
                9,
                "No fue posible cargar los movimientos."
            );

            alert(error.message);
        }
    }

    // Funciones globales para futuras integraciones.
    window.actualizarInventario = inicializarInventario;
    window.actualizarInventarioMensual = mostrarInventarioMensual;

    inicializarInventario();
});