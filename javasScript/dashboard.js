
 // =====================================================
 // DASHBOARD - EL CASTILLO
 // =====================================================

// Rutas de la API
const API = {
    ventas: "http://localhost:3000/api/ventas",
    productos: "http://localhost:3000/api/inventario/productos",
    insumos: "http://localhost:3000/api/inventario/insumos",
    caja: "http://localhost:3000/api/caja"
};

// =====================================================
// ELEMENTOS DEL DOM
// =====================================================

const elementos = {
    fecha: document.getElementById("fechaDashboard"),

    ventasHoy: document.getElementById("ventasHoy"),
    ventasMes: document.getElementById("ventasMes"),
    productosActivos: document.getElementById("productosActivos"),
    gananciaMes: document.getElementById("gananciaMes"),

    tablaVentasZona: document.getElementById("tablaVentasZona"),
    tablaProductosMasVendidos: document.getElementById("tablaProductosMasVendidos"),

    alertaProductos: document.getElementById("alertaProductos"),
    cantidadProductosBajos: document.getElementById("cantidadProductosBajos"),
    textoProductosBajos: document.getElementById("textoProductosBajos"),

    alertaInsumos: document.getElementById("alertaInsumos"),
    cantidadInsumosBajos: document.getElementById("cantidadInsumosBajos"),
    textoInsumosBajos: document.getElementById("textoInsumosBajos"),

    inventarioSinAlertas: document.getElementById("inventarioSinAlertas"),

    estadoCaja: document.getElementById("estadoCajaDashboard"),
    efectivoCaja: document.getElementById("efectivoCajaDashboard")
};

// =====================================================
// FUNCIONES GENERALES
// =====================================================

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

function obtenerFechaRegistro(fecha) {
    if (!fecha) return "";

    if (typeof fecha === "string") {
        return fecha.substring(0, 10);
    }

    if (fecha instanceof Date) {
        const anio = fecha.getFullYear();
        const mes = String(fecha.getMonth() + 1).padStart(2, "0");
        const dia = String(fecha.getDate()).padStart(2, "0");

        return `${anio}-${mes}-${dia}`;
    }

    return "";
}

function formatearMoneda(valor) {
    return new Intl.NumberFormat("es-CO", {
        style: "currency",
        currency: "COP",
        maximumFractionDigits: 0
    }).format(Number(valor) || 0);
}

function obtenerToken() {
    if (
        window.Auth &&
        typeof Auth.obtenerToken === "function"
    ) {
        return Auth.obtenerToken();
    }

    return localStorage.getItem("token");
}

async function consultarAPI(url) {
    const token = obtenerToken();

    if (!token) {
        throw new Error("No se encontró el token de autenticación.");
    }

    const respuesta = await fetch(url, {
        method: "GET",
        headers: {
            "Authorization": `Bearer ${token}`,
            "Content-Type": "application/json"
        }
    });

    let datos;

    try {
        datos = await respuesta.json();
    } catch {
        datos = null;
    }

    if (!respuesta.ok) {
        throw new Error(
            datos?.mensaje ||
            datos?.error ||
            `Error al consultar la API (${respuesta.status}).`
        );
    }

    return datos;
}

function mostrarValor(elemento, valor) {
    if (elemento) {
        elemento.textContent = valor;
    }
}

function mostrarError(seccion, error) {
    console.error(`Error al cargar ${seccion}:`, error);
}

// =====================================================
// FECHA DEL DASHBOARD
// =====================================================

function cargarFechaDashboard() {
    if (!elementos.fecha) return;

    const fecha = new Date();

    elementos.fecha.textContent = fecha.toLocaleDateString("es-CO", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric"
    });
}

// =====================================================
// PRODUCTOS ACTIVOS
// =====================================================

function productoEstaActivo(producto) {
    const estado = producto.status_prod;

    // Si la API no devuelve el estado, se considera
    // que el registro recibido está disponible.
    if (estado === undefined || estado === null) {
        return true;
    }

    const estadoNormalizado = String(estado)
        .trim()
        .toUpperCase();

    return ["AC", "ACTIVO", "A", "1"].includes(estadoNormalizado);
}

async function cargarProductosActivos() {
    try {
        const productos = await consultarAPI(API.productos);

        if (!Array.isArray(productos)) {
            throw new Error("La API no devolvió una lista válida de productos.");
        }

        const activos = productos.filter(productoEstaActivo);

        mostrarValor(
            elementos.productosActivos,
            activos.length
        );

    } catch (error) {
        mostrarError("productos activos", error);
        mostrarValor(elementos.productosActivos, "—");
    }
}

// =====================================================
// VENTAS Y GANANCIA
// =====================================================

async function cargarVentas() {
    try {
        const ventas = await consultarAPI(API.ventas);

        if (!Array.isArray(ventas)) {
            throw new Error("La API de ventas no devolvió una lista válida.");
        }

        const fechaHoy = obtenerFechaLocal();
        const mesActual = obtenerMesActual();

        let totalVentasHoy = 0;
        let totalVentasMes = 0;
        let totalInversionMes = 0;

        ventas.forEach(venta => {
            const fechaVenta = obtenerFechaRegistro(venta.date_sale);

            // Total vendido durante el día
            if (fechaVenta === fechaHoy) {
                totalVentasHoy += Number(venta.total_sale) || 0;
            }

            // Ventas e inversión del mes actual
            if (fechaVenta.startsWith(mesActual)) {
                totalVentasMes += Number(venta.total_sale) || 0;

                if (Array.isArray(venta.detalles)) {
                    venta.detalles.forEach(detalle => {
                        const cantidad = Number(detalle.quantity) || 0;
                        const costoUnitario =
                            Number(detalle.unit_cost_snapshot) || 0;

                        totalInversionMes += cantidad * costoUnitario;
                    });
                }
            }
        });

        const gananciaMes = totalVentasMes - totalInversionMes;

        mostrarValor(
            elementos.ventasHoy,
            formatearMoneda(totalVentasHoy)
        );

        mostrarValor(
            elementos.ventasMes,
            formatearMoneda(totalVentasMes)
        );

        mostrarValor(
            elementos.gananciaMes,
            formatearMoneda(gananciaMes)
        );

        // Las estadísticas también utilizan las ventas
        // que pertenecen al mes actual.
        const ventasDelMes = ventas.filter(venta => {
            const fechaVenta = obtenerFechaRegistro(venta.date_sale);
            return fechaVenta.startsWith(mesActual);
        });

        cargarTablaVentasZona(ventasDelMes);
        cargarTablaProductosMasVendidos(ventasDelMes);

    } catch (error) {
        mostrarError("ventas", error);

        mostrarValor(elementos.ventasHoy, "—");
        mostrarValor(elementos.ventasMes, "—");
        mostrarValor(elementos.gananciaMes, "—");

        mostrarMensajeTabla(
            elementos.tablaVentasZona,
            3,
            "No fue posible cargar las ventas."
        );

        mostrarMensajeTabla(
            elementos.tablaProductosMasVendidos,
            3,
            "No fue posible cargar los productos vendidos."
        );
    }
}

// =====================================================
// TABLA: VENTAS POR ZONA
// =====================================================

function cargarTablaVentasZona(ventas) {
    const tabla = elementos.tablaVentasZona;

    if (!tabla) return;

    const zonas = new Map();

    ventas.forEach(venta => {
        if (!Array.isArray(venta.detalles)) return;

        venta.detalles.forEach(detalle => {
            const nombreZona =
                detalle.zone_name_snapshot || "Sin zona";

            const totalDetalle = Number(detalle.subtotal) || 0;

            if (!zonas.has(nombreZona)) {
                zonas.set(nombreZona, {
                    nombre: nombreZona,
                    ventas: new Set(),
                    total: 0
                });
            }

            const zona = zonas.get(nombreZona);

            // Se cuenta una venta por zona, aunque tenga
            // varios productos pertenecientes a esa misma zona.
            zona.ventas.add(venta.id_sale);

            zona.total += totalDetalle;
        });
    });

    const resultado = Array.from(zonas.values())
        .sort((a, b) => b.total - a.total);

    tabla.innerHTML = "";

    if (resultado.length === 0) {
        mostrarMensajeTabla(
            tabla,
            3,
            "No hay ventas registradas este mes."
        );
        return;
    }

    resultado.forEach(zona => {
        const fila = document.createElement("tr");

        const celdaZona = document.createElement("td");
        celdaZona.textContent = zona.nombre;

        const celdaVentas = document.createElement("td");
        celdaVentas.className = "text-end";
        celdaVentas.textContent = zona.ventas.size;

        const celdaTotal = document.createElement("td");
        celdaTotal.className = "text-end fw-semibold";
        celdaTotal.textContent = formatearMoneda(zona.total);

        fila.append(
            celdaZona,
            celdaVentas,
            celdaTotal
        );

        tabla.appendChild(fila);
    });
}

// =====================================================
// TABLA: PRODUCTOS MÁS VENDIDOS
// =====================================================

function cargarTablaProductosMasVendidos(ventas) {
    const tabla = elementos.tablaProductosMasVendidos;

    if (!tabla) return;

    const productos = new Map();

    ventas.forEach(venta => {
        if (!Array.isArray(venta.detalles)) return;

        venta.detalles.forEach(detalle => {
            const nombreProducto =
                detalle.product_name_snapshot || "Producto sin nombre";

            const cantidad = Number(detalle.quantity) || 0;
            const subtotal = Number(detalle.subtotal) || 0;

            if (!productos.has(nombreProducto)) {
                productos.set(nombreProducto, {
                    nombre: nombreProducto,
                    cantidad: 0,
                    total: 0
                });
            }

            const producto = productos.get(nombreProducto);

            producto.cantidad += cantidad;
            producto.total += subtotal;
        });
    });

    const resultado = Array.from(productos.values())
        .sort((a, b) => b.cantidad - a.cantidad)
        .slice(0, 5);

    tabla.innerHTML = "";

    if (resultado.length === 0) {
        mostrarMensajeTabla(
            tabla,
            3,
            "No hay productos vendidos este mes."
        );
        return;
    }

    resultado.forEach(producto => {
        const fila = document.createElement("tr");

        const celdaProducto = document.createElement("td");
        celdaProducto.textContent = producto.nombre;

        const celdaCantidad = document.createElement("td");
        celdaCantidad.className = "text-end";
        celdaCantidad.textContent = producto.cantidad;

        const celdaTotal = document.createElement("td");
        celdaTotal.className = "text-end fw-semibold";
        celdaTotal.textContent = formatearMoneda(producto.total);

        fila.append(
            celdaProducto,
            celdaCantidad,
            celdaTotal
        );

        tabla.appendChild(fila);
    });
}

// =====================================================
// MENSAJES DE LAS TABLAS
// =====================================================

function mostrarMensajeTabla(tabla, columnas, mensaje) {
    if (!tabla) return;

    tabla.innerHTML = "";

    const fila = document.createElement("tr");
    const celda = document.createElement("td");

    celda.colSpan = columnas;
    celda.className = "text-center text-muted";
    celda.textContent = mensaje;

    fila.appendChild(celda);
    tabla.appendChild(fila);
}

// =====================================================
// ESTADO DE CAJA
// =====================================================

async function cargarCaja() {
    try {
        const datos = await consultarAPI(API.caja);

        const caja = datos?.caja;

        if (!caja) {
            mostrarValor(elementos.estadoCaja, "Cerrada");
            mostrarValor(elementos.efectivoCaja, formatearMoneda(0));

            if (elementos.estadoCaja) {
                elementos.estadoCaja.className = "badge bg-secondary";
            }

            return;
        }

        mostrarValor(elementos.estadoCaja, "Abierta");

        mostrarValor(
            elementos.efectivoCaja,
            formatearMoneda(caja.expected_cash)
        );

        if (elementos.estadoCaja) {
            elementos.estadoCaja.className = "badge bg-success";
        }

    } catch (error) {
        mostrarError("caja", error);

        mostrarValor(elementos.estadoCaja, "No disponible");
        mostrarValor(elementos.efectivoCaja, "—");

        if (elementos.estadoCaja) {
            elementos.estadoCaja.className = "badge bg-secondary";
        }
    }
}

// =====================================================
// ALERTAS DE INVENTARIO
// =====================================================

function contarRegistrosBajoStock(registros) {
    if (!Array.isArray(registros)) {
        throw new Error("La API no devolvió una lista válida.");
    }

    return registros.filter(registro => {
        const existencia = Number(registro.stock_current) || 0;
        const minimo = Number(registro.min_stock) || 0;

        return minimo > 0 && existencia <= minimo;
    });
}

function actualizarAlerta(
    cantidad,
    elementoAlerta,
    elementoCantidad,
    elementoTexto,
    nombreSingular,
    nombrePlural
) {
    if (!elementoAlerta) return;

    mostrarValor(elementoCantidad, cantidad);

    if (cantidad === 1) {
        mostrarValor(
            elementoTexto,
            `${nombreSingular} requiere revisión.`
        );
    } else {
        mostrarValor(
            elementoTexto,
            `${nombrePlural} requieren revisión.`
        );
    }

    elementoAlerta.classList.toggle("d-none", cantidad === 0);
}

// =====================================================
// PRODUCTOS CON BAJO STOCK
// =====================================================

async function cargarProductosBajoStock() {
    try {
        const productos = await consultarAPI(API.productos);

        const productosBajos = contarRegistrosBajoStock(productos);

        actualizarAlerta(
            productosBajos.length,
            elementos.alertaProductos,
            elementos.cantidadProductosBajos,
            elementos.textoProductosBajos,
            "producto",
            "productos"
        );

        return true;

    } catch (error) {
        mostrarError("alertas de productos", error);

        mostrarValor(elementos.cantidadProductosBajos, "—");
        mostrarValor(
            elementos.textoProductosBajos,
            "No fue posible consultar los productos."
        );

        if (elementos.alertaProductos) {
            elementos.alertaProductos.classList.remove("d-none");
        }

        return false;
    }
}

// =====================================================
// INSUMOS CON BAJO STOCK
// =====================================================

async function cargarInsumosBajoStock() {
    try {
        const insumos = await consultarAPI(API.insumos);

        const insumosBajos = contarRegistrosBajoStock(insumos);

        actualizarAlerta(
            insumosBajos.length,
            elementos.alertaInsumos,
            elementos.cantidadInsumosBajos,
            elementos.textoInsumosBajos,
            "insumo",
            "insumos"
        );

        return true;

    } catch (error) {
        mostrarError("alertas de insumos", error);

        mostrarValor(elementos.cantidadInsumosBajos, "—");
        mostrarValor(
            elementos.textoInsumosBajos,
            "No fue posible consultar los insumos."
        );

        if (elementos.alertaInsumos) {
            elementos.alertaInsumos.classList.remove("d-none");
        }

        return false;
    }
}

// =====================================================
// INVENTARIO: MENSAJE SIN ALERTAS
// =====================================================

async function cargarAlertasInventario() {
    const resultados = await Promise.all([
        cargarProductosBajoStock(),
        cargarInsumosBajoStock()
    ]);

    const consultasCorrectas = resultados.every(resultado => resultado);

    if (!elementos.inventarioSinAlertas) return;

    const hayAlertas =
        !elementos.alertaProductos?.classList.contains("d-none") ||
        !elementos.alertaInsumos?.classList.contains("d-none");

    elementos.inventarioSinAlertas.classList.toggle(
        "d-none",
        !consultasCorrectas || hayAlertas
    );
}

// =====================================================
// INICIALIZACIÓN DEL DASHBOARD
// =====================================================

async function cargarDashboard() {
    cargarFechaDashboard();

    await Promise.all([
        cargarVentas(),
        cargarProductosActivos(),
        cargarCaja(),
        cargarAlertasInventario()
    ]);
}

document.addEventListener("DOMContentLoaded", () => {
    cargarDashboard();
});
