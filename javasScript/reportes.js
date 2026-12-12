
// =====================================================
// REPORTES - EL CASTILLO
// Módulo de consulta y exportación
// =====================================================

const API_REPORTES = "http://localhost:3000/api/reportes";
const API_CONFIGURACION = "http://localhost:3000/api/configuracion";

// =====================================================
// VARIABLES GENERALES
// =====================================================

let datosVentas = [];
let datosGanancias = [];
let datosInventario = [];
let datosEconomia = [];
let datosCajas = [];
let datosMovimientosCaja = [];

let graficaVentas = null;
let graficaGanancias = null;
let graficaEconomia = null;

// =====================================================
// ELEMENTOS Y UTILIDADES
// =====================================================

const elemento = id => document.getElementById(id);

const obtenerToken = () => {
    if (window.Auth && typeof Auth.obtenerToken === "function") {
        return Auth.obtenerToken();
    }

    return localStorage.getItem("token");
};

function formatoMoneda(valor) {
    return new Intl.NumberFormat("es-CO", {
        style: "currency",
        currency: "COP",
        maximumFractionDigits: 0
    }).format(Number(valor) || 0);
}

function formatoNumero(valor) {
    return new Intl.NumberFormat("es-CO", {
        maximumFractionDigits: 2
    }).format(Number(valor) || 0);
}

function formatoFecha(fecha) {
    if (!fecha) return "-";

    const texto = String(fecha).substring(0, 10);
    const partes = texto.split("-");

    if (partes.length !== 3) return texto;

    return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

function formatoHora(fecha) {
    if (!fecha) return "-";

    const valor = new Date(fecha);

    if (Number.isNaN(valor.getTime())) return "-";

    return valor.toLocaleTimeString("es-CO", {
        hour: "2-digit",
        minute: "2-digit"
    });
}

function formatoCantidad(valor) {
    const numero = Number(valor || 0);

    return numero.toLocaleString("es-CO", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 3
    });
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

function mostrarMensaje(mensaje, tipo = "danger") {
    const contenedor = elemento("mensajeReportes");

    if (!contenedor) return;

    contenedor.innerHTML = `
        <div class="alert alert-${tipo} alert-dismissible fade show" role="alert">
            ${escaparHTML(mensaje)}
            <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
        </div>
    `;

    contenedor.scrollIntoView({
        behavior: "smooth",
        block: "nearest"
    });
}

function limpiarMensaje() {
    const contenedor = elemento("mensajeReportes");
    if (contenedor) contenedor.innerHTML = "";
}

function obtenerTabla(id) {
    const tabla = elemento(id);

    if (!tabla) return null;

    // En este HTML el identificador está directamente en el tbody.
    if (tabla.tagName === "TBODY") return tabla;

    return tabla.querySelector("tbody");
}

function mostrarCargando(id, columnas) {
    const tabla = obtenerTabla(id);
    if (!tabla) return;

    tabla.innerHTML = `
        <tr>
            <td colspan="${columnas}" class="text-center">
                Consultando información...
            </td>
        </tr>
    `;
}

function mostrarSinDatos(id, columnas, mensaje = "No hay información para los filtros seleccionados.") {
    const tabla = obtenerTabla(id);
    if (!tabla) return;

    tabla.innerHTML = `
        <tr>
            <td colspan="${columnas}" class="text-center text-muted">
                ${escaparHTML(mensaje)}
            </td>
        </tr>
    `;
}

function colocarTexto(id, valor) {
    const nodo = elemento(id);
    if (nodo) nodo.textContent = valor;
}

function construirParametros(filtros) {
    const parametros = new URLSearchParams();

    Object.entries(filtros).forEach(([clave, valor]) => {
        if (valor !== undefined && valor !== null && valor !== "") {
            parametros.append(clave, valor);
        }
    });

    return parametros.toString();
}

// =====================================================
// CONSULTAS A LA API
// =====================================================

async function consultarAPI(ruta, filtros = {}) {
    const token = obtenerToken();

    if (!token) {
        throw new Error("No se encontró una sesión activa. Inicia sesión nuevamente.");
    }

    const parametros = construirParametros(filtros);
    const url = `${API_REPORTES}${ruta}${parametros ? `?${parametros}` : ""}`;

    const respuesta = await fetch(url, {
        method: "GET",
        headers: {
            "Authorization": `Bearer ${token}`,
            "Content-Type": "application/json"
        }
    });

    let resultado;

    try {
        resultado = await respuesta.json();
    } catch {
        throw new Error("El servidor devolvió una respuesta que no es válida.");
    }

    if (!respuesta.ok) {
        throw new Error(resultado.mensaje || resultado.error || "No fue posible consultar el reporte.");
    }

    return resultado;
}

async function consultarConfiguracion(ruta) {
    const token = obtenerToken();

    const respuesta = await fetch(`${API_CONFIGURACION}${ruta}`, {
        method: "GET",
        headers: {
            "Authorization": `Bearer ${token}`,
            "Content-Type": "application/json"
        }
    });

    if (!respuesta.ok) {
        throw new Error("No fue posible consultar la configuración.");
    }

    return respuesta.json();
}

// =====================================================
// OPCIONES DE FILTROS
// =====================================================

function establecerOpciones(id, opciones, textoInicial, valorInicial = "") {
    const select = elemento(id);
    if (!select) return;

    const valorAnterior = select.value;

    select.innerHTML = `<option value="${escaparHTML(valorInicial)}">${escaparHTML(textoInicial)}</option>`;

    opciones.forEach(opcion => {
        const valor = typeof opcion === "string"
            ? opcion
            : opcion.valor;

        const texto = typeof opcion === "string"
            ? opcion
            : opcion.texto;

        if (valor === undefined || valor === null || valor === "") return;

        const option = document.createElement("option");
        option.value = valor;
        option.textContent = texto ?? valor;
        select.appendChild(option);
    });

    if ([...select.options].some(opcion => opcion.value === valorAnterior)) {
        select.value = valorAnterior;
    }
}

function obtenerNombreZona(zona) {
    if (typeof zona === "string") return zona;

    return zona?.name_zone ??
        zona?.nombre ??
        zona?.zone_name_snapshot ??
        zona?.zona ??
        "";
}

async function cargarZonasInventario() {
    try {
        const respuesta = await consultarConfiguracion("/zonas");

        const zonas = Array.isArray(respuesta)
            ? respuesta
            : respuesta.zonas || [];

        const opciones = zonas.map(zona => ({
            valor: zona.id_zone,
            texto: obtenerNombreZona(zona)
        }));

        establecerOpciones(
            "zonaInventarioReporte",
            opciones,
            "Todas las zonas"
        );
    } catch (error) {
        console.warn("No fue posible cargar las zonas:", error.message);
    }
}

function cargarOpcionesVentas(respuesta) {
  const zonas = respuesta.zonas || [];
  const medios = respuesta.mediosPago || [];

  establecerOpciones(
    "zonaVentasReporte",
    zonas.map((zona) => ({
      valor: obtenerNombreZona(zona),
      texto: obtenerNombreZona(zona),
    })),
    "Todas las zonas",
  );

  establecerOpciones(
    "medioPagoVentasReporte",
    medios
      .map((medio) => {
        const nombre =
          typeof medio === "string"
            ? medio
            : (medio.name_payment ??
              medio.payment_method_snapshot ??
              medio.name_payment_method ??
              medio.nombre);

        return {
          valor: nombre,
          texto: nombre,
        };
      })
      .filter((medio) => medio.valor),
    "Todos los medios",
  );

  establecerOpciones(
    "zonaGananciasReporte",
    zonas.map((zona) => ({
      valor: obtenerNombreZona(zona),
      texto: obtenerNombreZona(zona),
    })),
    "Todas las zonas",
  );
}

// =====================================================
// FILTROS
// =====================================================

function filtrosVentas() {
    return {
        fechaInicio: elemento("fechaInicioVentas")?.value,
        fechaFin: elemento("fechaFinVentas")?.value,
        zona: elemento("zonaVentasReporte")?.value,
        medioPago: elemento("medioPagoVentasReporte")?.value
    };
}

function filtrosGanancias() {
    return {
        fechaInicio: elemento("fechaInicioGanancias")?.value,
        fechaFin: elemento("fechaFinGanancias")?.value,
        zona: elemento("zonaGananciasReporte")?.value
    };
}

function filtrosInventario() {
    return {
        tipo: elemento("tipoInventarioReporte")?.value || "PRODUCTOS",
        zona: elemento("zonaInventarioReporte")?.value,
        estado: elemento("estadoInventarioReporte")?.value
    };
}

function filtrosEconomia() {
    return {
        fechaInicio: elemento("fechaInicioEconomiaReporte")?.value,
        fechaFin: elemento("fechaFinEconomiaReporte")?.value,
        tipo: elemento("tipoEconomiaReporte")?.value
    };
}

function filtrosCaja() {
    return {
        fechaInicio: elemento("fechaInicioCajaReporte")?.value,
        fechaFin: elemento("fechaFinCajaReporte")?.value
    };
}

// =====================================================
// GRÁFICAS
// =====================================================

function destruirGrafica(grafica) {
    if (grafica) grafica.destroy();
}

function crearGraficaBarras(contenedor, categorias, series, titulo = "") {
    const nodo = elemento(contenedor);
    if (!nodo || typeof ApexCharts === "undefined") return null;

    const opciones = {
        chart: {
            type: "bar",
            height: 320,
            toolbar: {
                show: true
            }
        },
        series,
        xaxis: {
            categories: categorias
        },
        dataLabels: {
            enabled: false
        },
        plotOptions: {
            bar: {
                borderRadius: 4,
                columnWidth: "50%"
            }
        },
        yaxis: {
            labels: {
                formatter: valor => formatoMoneda(valor)
            }
        },
        tooltip: {
            y: {
                formatter: valor => formatoMoneda(valor)
            }
        },
        noData: {
            text: "Sin información para graficar"
        },
        title: {
            text: titulo,
            align: "left"
        }
    };

    const grafica = new ApexCharts(nodo, opciones);
    grafica.render();

    return grafica;
}

// =====================================================
// REPORTE DE VENTAS
// =====================================================

async function cargarReporteVentas() {
    mostrarCargando("tablaVentasReporte", 5);

    try {
        const respuesta = await consultarAPI("/ventas", filtrosVentas());

        datosVentas = respuesta.ventas || [];

        cargarOpcionesVentas(respuesta);

        const resumen = respuesta.resumen || {};

        const total = Number(
            resumen.total_ventas ??
            resumen.total ??
            resumen.venta ??
            0
        );

        const cantidad = Number(
            resumen.cantidad_ventas ??
            resumen.cantidad ??
            datosVentas.length
        );

        const promedio = Number(
            resumen.promedio_venta ??
            resumen.promedio ??
            (cantidad ? total / cantidad : 0)
        );

        colocarTexto("totalVentasReporte", formatoMoneda(total));
        colocarTexto("cantidadVentasReporte", formatoNumero(cantidad));
        colocarTexto("promedioVentasReporte", formatoMoneda(promedio));

        const tabla = obtenerTabla("tablaVentasReporte");

        if (tabla) {
            if (!datosVentas.length) {
                mostrarSinDatos("tablaVentasReporte", 5);
            } else {
                tabla.innerHTML = datosVentas
                  .map(
                    (venta) => `
                    <tr>
                        <td>${formatoFecha(venta.date_sale)}</td>
                        <td>${escaparHTML(venta.id_sale)}</td>
                        <td>${escaparHTML(
                          venta.payment_method_snapshot ??
                            venta.medio_pago ??
                            "-",
                        )}</td>
                        <td>${formatoCantidad(
                          venta.productos ??
                            venta.products ??
                            venta.cantidad_productos ??
                            0,
                        )}</td>
                        <td>${formatoMoneda(venta.total_sale)}</td>
                    </tr>
                `,
                  )
                  .join("");
            }
        }

        destruirGrafica(graficaVentas);

        const zonas = respuesta.porZona || [];

        graficaVentas = crearGraficaBarras(
            "graficaVentasReporte",
            zonas.map(zona => zona.zone_name_snapshot ?? zona.zona ?? zona.nombre ?? "Sin zona"),
            [{
                name: "Ventas",
                data: zonas.map(zona => Number(zona.total_ventas ?? zona.total ?? zona.venta ?? 0))
            }]
        );

    } catch (error) {
        mostrarSinDatos("tablaVentasReporte", 5, "No fue posible cargar las ventas.");
        mostrarMensaje(error.message);
    }
}

// =====================================================
// REPORTE DE GANANCIAS
// =====================================================

async function cargarReporteGanancias() {
    mostrarCargando("tablaGananciasReporte", 6);

    try {
        const respuesta = await consultarAPI("/ganancias", filtrosGanancias());

        datosGanancias = respuesta.productos || [];

        const resumen = respuesta.resumen || {};

        const inversion = Number(resumen.inversion || 0);
        const venta = Number(resumen.venta || 0);
        const ganancia = Number(resumen.ganancia ?? (venta - inversion));

        colocarTexto("inversionGananciasReporte", formatoMoneda(inversion));
        colocarTexto("ventasGananciasReporte", formatoMoneda(venta));
        colocarTexto("gananciaGananciasReporte", formatoMoneda(ganancia));

        const tabla = obtenerTabla("tablaGananciasReporte");

        if (tabla) {
            if (!datosGanancias.length) {
                mostrarSinDatos("tablaGananciasReporte", 6);
            } else {
                tabla.innerHTML = datosGanancias.map(producto => {
                    const costo = Number(producto.inversion || 0);
                    const totalVenta = Number(producto.venta || 0);
                    const utilidad = Number(producto.ganancia ?? (totalVenta - costo));

                    return `
                        <tr>
                            <td>${escaparHTML(producto.product_name_snapshot ?? producto.producto ?? producto.nombre ?? "-")}</td>
                            <td>${escaparHTML(producto.zone_name_snapshot ?? producto.zona ?? "-")}</td>
                            <td>${formatoNumero(producto.cantidad ?? producto.quantity ?? 0)}</td>
                            <td>${formatoMoneda(costo)}</td>
                            <td>${formatoMoneda(totalVenta)}</td>
                            <td>${formatoMoneda(utilidad)}</td>
                        </tr>
                    `;
                }).join("");
            }
        }

        destruirGrafica(graficaGanancias);

        const zonas = respuesta.porZona || [];

        graficaGanancias = crearGraficaBarras(
            "graficaGananciasReporte",
            zonas.map(zona => zona.zone_name_snapshot ?? zona.zona ?? zona.nombre ?? "Sin zona"),
            [
                {
                    name: "Inversión",
                    data: zonas.map(zona => Number(zona.inversion || 0))
                },
                {
                    name: "Venta",
                    data: zonas.map(zona => Number(zona.venta || 0))
                },
                {
                    name: "Ganancia",
                    data: zonas.map(zona => Number(zona.ganancia || 0))
                }
            ]
        );

    } catch (error) {
        mostrarSinDatos("tablaGananciasReporte", 6, "No fue posible cargar las ganancias.");
        mostrarMensaje(error.message);
    }
}

// =====================================================
// REPORTE DE INVENTARIO
// =====================================================

async function cargarReporteInventario() {
    mostrarCargando("tablaInventarioReporte", 8);

    try {
        const respuesta = await consultarAPI("/inventario", filtrosInventario());

        datosInventario = respuesta.elementos || [];

        const resumen = respuesta.resumen || {};

        colocarTexto(
            "cantidadInventarioReporte",
            formatoNumero(resumen.cantidad || 0)
        );

        colocarTexto(
            "bajoStockInventarioReporte",
            formatoNumero(resumen.bajo_stock || 0)
        );

        colocarTexto(
            "valorInventarioReporte",
            formatoMoneda(resumen.valor_inventario || 0)
        );

        const tabla = obtenerTabla("tablaInventarioReporte");

        if (tabla) {
            if (!datosInventario.length) {
                mostrarSinDatos("tablaInventarioReporte", 8);
            } else {
                tabla.innerHTML = datosInventario.map(item => {
                    const existencia = Number(item.stock_current || 0);
                    const minimo = Number(item.min_stock || 0);
                    const bajo = existencia <= minimo;

                    return `
                        <tr>
                            <td>${escaparHTML(item.name_prod ?? item.name_supply ?? item.nombre ?? "-")}</td>
                            <td>${escaparHTML(respuesta.tipo === "INSUMOS" ? "Insumo" : "Producto")}</td>
                            <td>${escaparHTML(item.name_zone ?? item.zona ?? "-")}</td>
                            <td>${formatoNumero(existencia)}</td>
                            <td>${formatoNumero(minimo)}</td>
                            <td>${formatoMoneda(item.avg_purchase_cost)}</td>
                            <td>${formatoMoneda(
                                item.valor_inventario ??
                                existencia * Number(item.avg_purchase_cost || 0)
                            )}</td>
                            <td>
                                <span class="badge ${bajo ? "bg-danger" : "bg-success"}">
                                    ${bajo ? "Bajo" : "Normal"}
                                </span>
                            </td>
                        </tr>
                    `;
                }).join("");
            }
        }

    } catch (error) {
        mostrarSinDatos("tablaInventarioReporte", 8, "No fue posible cargar el inventario.");
        mostrarMensaje(error.message);
    }
}

// =====================================================
// REPORTE DE ECONOMÍA
// =====================================================

async function cargarReporteEconomia() {
    mostrarCargando("tablaEconomiaReporte", 5);

    try {
        const respuesta = await consultarAPI("/economia", filtrosEconomia());

        datosEconomia = respuesta.movimientos || [];

        const resumen = respuesta.resumen || {};

        colocarTexto(
            "ingresosEconomiaReporte",
            formatoMoneda(resumen.ingresos || 0)
        );

        colocarTexto(
            "gastosEconomiaReporte",
            formatoMoneda(resumen.gastos || 0)
        );

        colocarTexto(
            "balanceEconomiaReporte",
            formatoMoneda(resumen.balance || 0)
        );

        const tabla = obtenerTabla("tablaEconomiaReporte");

        if (tabla) {
            if (!datosEconomia.length) {
                mostrarSinDatos("tablaEconomiaReporte", 5);
            } else {
                tabla.innerHTML = datosEconomia.map(movimiento => `
                    <tr>
                        <td>${formatoFecha(movimiento.date_accounting)}</td>
                        <td>${escaparHTML(movimiento.name_concept ?? movimiento.concepto ?? "-")}</td>
                        <td>
                            ${movimiento.type_concept === "IN"
                                ? "Ingreso"
                                : movimiento.type_concept === "OUT"
                                    ? "Gasto"
                                    : escaparHTML(movimiento.tipo ?? "-")}
                        </td>
                        <td>${escaparHTML(movimiento.description ?? "-")}</td>
                        <td>${formatoMoneda(movimiento.amount)}</td>
                    </tr>
                `).join("");
            }
        }

        destruirGrafica(graficaEconomia);

        const conceptos = respuesta.porConcepto || [];

        graficaEconomia = crearGraficaBarras(
            "graficaEconomiaReporte",
            conceptos.map(concepto => concepto.name_concept ?? concepto.concepto ?? "Sin concepto"),
            [
                {
                    name: "Ingresos",
                    data: conceptos.map(concepto => Number(concepto.ingresos || 0))
                },
                {
                    name: "Gastos",
                    data: conceptos.map(concepto => Number(concepto.gastos || 0))
                }
            ]
        );

    } catch (error) {
        mostrarSinDatos("tablaEconomiaReporte", 5, "No fue posible cargar la información económica.");
        mostrarMensaje(error.message);
    }
}

// =====================================================
// REPORTE DE CAJA
// =====================================================

async function cargarReporteCaja() {
    mostrarCargando("tablaCajasReporte", 7);
    mostrarCargando("tablaMovimientosCajaReporte", 4);

    try {
        const respuesta = await consultarAPI("/caja", filtrosCaja());

        datosCajas = respuesta.cajas || [];

        const resumen = respuesta.resumen || {};

        colocarTexto(
            "cantidadCajasReporte",
            formatoNumero(resumen.cantidad_cajas || 0)
        );

        colocarTexto(
            "diferenciaCajaReporte",
            formatoMoneda(resumen.diferencia_total || 0)
        );

        colocarTexto(
            "efectivoCajaReporte",
            formatoMoneda(resumen.efectivo_esperado || 0)
        );

        const tabla = obtenerTabla("tablaCajasReporte");

        if (tabla) {
            if (!datosCajas.length) {
                mostrarSinDatos("tablaCajasReporte", 7);
            } else {
                tabla.innerHTML = datosCajas.map(caja => `
                    <tr>
                        <td>${formatoFecha(caja.cash_date)}</td>
                        <td>${formatoHora(caja.opened_at)}</td>
                        <td>${formatoMoneda(caja.opening_cash)}</td>
                        <td>${formatoMoneda(caja.expected_cash)}</td>
                        <td>${formatoMoneda(caja.counted_cash)}</td>
                        <td>${formatoMoneda(caja.difference_cash)}</td>
                        <td>${escaparHTML(caja.status_cash ?? "-")}</td>
                    </tr>
                `).join("");
            }
        }

        await cargarMovimientosCaja();

    } catch (error) {
        mostrarSinDatos("tablaCajasReporte", 7, "No fue posible cargar el historial de cajas.");
        mostrarSinDatos("tablaMovimientosCajaReporte", 4);
        mostrarMensaje(error.message);
    }
}

async function cargarMovimientosCaja() {
    const filtros = filtrosCaja();

    const respuesta = await consultarAPI("/movimientos-caja", filtros);

    datosMovimientosCaja = Array.isArray(respuesta)
        ? respuesta
        : respuesta.movimientos || [];

    const tabla = obtenerTabla("tablaMovimientosCajaReporte");

    if (!tabla) return;

    if (!datosMovimientosCaja.length) {
        mostrarSinDatos("tablaMovimientosCajaReporte", 4);
        return;
    }

    tabla.innerHTML = datosMovimientosCaja.map(movimiento => `
        <tr>
            <td>${formatoFecha(movimiento.date_movement)}</td>
            <td>${movimiento.movement_type === "ENT" ? "Entrada" : "Salida"}</td>
            <td>${escaparHTML(movimiento.description ?? "-")}</td>
            <td>${formatoMoneda(movimiento.amount)}</td>
        </tr>
    `).join("");
}

// =====================================================
// EXPORTACIÓN A EXCEL
// =====================================================

function exportarExcel(nombre, encabezados, filas) {
    if (!filas || filas.length === 0) {
        mostrarMensaje("No hay información para exportar.", "warning");
        return;
    }

    if (typeof XLSX === "undefined") {
        mostrarMensaje("No se encontró la librería de Excel. Verifica que esté cargada en el HTML.");
        return;
    }

    const datos = [
        encabezados,
        ...filas
    ];

    const hoja = XLSX.utils.aoa_to_sheet(datos);
    const libro = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(libro, hoja, "Reporte");
    XLSX.writeFile(libro, `${nombre}.xlsx`);
}

function exportarVentasExcel() {
    exportarExcel(
        "Reporte_Ventas",
        ["Fecha", "Número de venta", "Medio de pago", "Productos", "Total"],
        datosVentas.map(v => [
            formatoFecha(v.date_sale),
            v.id_sale,
            v.payment_method_snapshot ?? "",
            Number(v.productos ?? v.products ?? v.cantidad_productos ?? 0),
            Number(v.total_sale || 0)
        ])
    );
}

function exportarGananciasExcel() {
    exportarExcel(
        "Reporte_Ganancias",
        ["Producto", "Zona", "Cantidad", "Inversión", "Venta", "Ganancia"],
        datosGanancias.map(p => [
            p.product_name_snapshot ?? p.producto ?? p.nombre ?? "",
            p.zone_name_snapshot ?? p.zona ?? "",
            Number(p.cantidad ?? p.quantity ?? 0),
            Number(p.inversion || 0),
            Number(p.venta || 0),
            Number(p.ganancia ?? (Number(p.venta || 0) - Number(p.inversion || 0)))
        ])
    );
}

function exportarInventarioExcel() {
    exportarExcel(
        "Reporte_Inventario",
        ["Nombre", "Tipo", "Zona", "Existencia", "Stock mínimo", "Costo unitario", "Valor", "Estado"],
        datosInventario.map(item => {
            const existencia = Number(item.stock_current || 0);
            const minimo = Number(item.min_stock || 0);

            return [
                item.name_prod ?? item.name_supply ?? item.nombre ?? "",
                elemento("tipoInventarioReporte")?.value ?? "",
                item.name_zone ?? item.zona ?? "",
                existencia,
                minimo,
                Number(item.avg_purchase_cost || 0),
                Number(item.valor_inventario ?? existencia * Number(item.avg_purchase_cost || 0)),
                existencia <= minimo ? "Bajo" : "Normal"
            ];
        })
    );
}

function exportarEconomiaExcel() {
    exportarExcel(
        "Reporte_Economia",
        ["Fecha", "Concepto", "Tipo", "Descripción", "Valor"],
        datosEconomia.map(m => [
            formatoFecha(m.date_accounting),
            m.name_concept ?? m.concepto ?? "",
            m.type_concept === "IN" ? "Ingreso" : "Gasto",
            m.description ?? "",
            Number(m.amount || 0)
        ])
    );
}

function exportarCajaExcel() {
    exportarExcel(
        "Reporte_Caja",
        ["Fecha", "Apertura", "Efectivo inicial", "Efectivo esperado", "Efectivo contado", "Diferencia", "Estado"],
        datosCajas.map(c => [
            formatoFecha(c.cash_date),
            formatoHora(c.opened_at),
            Number(c.opening_cash || 0),
            Number(c.expected_cash || 0),
            Number(c.counted_cash || 0),
            Number(c.difference_cash || 0),
            c.status_cash ?? ""
        ])
    );
}

// =====================================================
// EXPORTACIÓN A PDF
// =====================================================

function exportarPDF(nombre, encabezados, filas) {
    if (!filas || filas.length === 0) {
        mostrarMensaje("No hay información para exportar.", "warning");
        return;
    }

    if (!window.jspdf || !window.jspdf.jsPDF) {
        mostrarMensaje("No se encontró la librería jsPDF.");
        return;
    }

    const { jsPDF } = window.jspdf;
    const documento = new jsPDF({
        orientation: "landscape"
    });

    documento.setFontSize(16);
    documento.text("El Castillo - " + nombre.replaceAll("_", " "), 14, 15);

    documento.setFontSize(9);
    documento.text(
        `Generado: ${new Date().toLocaleString("es-CO")}`,
        14,
        22
    );

    if (typeof documento.autoTable !== "function") {
        mostrarMensaje("No se encontró el complemento AutoTable de jsPDF.");
        return;
    }

    documento.autoTable({
        head: [encabezados],
        body: filas,
        startY: 28,
        styles: {
            fontSize: 8,
            cellPadding: 3
        },
        headStyles: {
            fontStyle: "bold"
        }
    });

    documento.save(`${nombre}.pdf`);
}

function exportarVentasPDF() {
    exportarPDF(
        "Reporte_Ventas",
        ["Fecha", "N.º venta", "Medio de pago", "Productos", "Total"],
        datosVentas.map(v => [
            formatoFecha(v.date_sale),
            v.id_sale,
            v.payment_method_snapshot ?? "-",
            formatoCantidad(v.productos ?? v.products ?? v.cantidad_productos ?? 0),
            formatoMoneda(v.total_sale)
        ])
    );
}

function exportarGananciasPDF() {
    exportarPDF(
        "Reporte_Ganancias",
        ["Producto", "Zona", "Cantidad", "Inversión", "Venta", "Ganancia"],
        datosGanancias.map(p => [
            p.product_name_snapshot ?? p.producto ?? p.nombre ?? "-",
            p.zone_name_snapshot ?? p.zona ?? "-",
            formatoNumero(p.cantidad ?? p.quantity),
            formatoMoneda(p.inversion),
            formatoMoneda(p.venta),
            formatoMoneda(p.ganancia)
        ])
    );
}

function exportarInventarioPDF() {
    exportarPDF(
        "Reporte_Inventario",
        ["Nombre", "Tipo", "Zona", "Existencia", "Mínimo", "Costo", "Valor", "Estado"],
        datosInventario.map(item => {
            const existencia = Number(item.stock_current || 0);
            const minimo = Number(item.min_stock || 0);

            return [
                item.name_prod ?? item.name_supply ?? item.nombre ?? "-",
                elemento("tipoInventarioReporte")?.value ?? "",
                item.name_zone ?? item.zona ?? "-",
                formatoNumero(existencia),
                formatoNumero(minimo),
                formatoMoneda(item.avg_purchase_cost),
                formatoMoneda(item.valor_inventario ?? existencia * Number(item.avg_purchase_cost || 0)),
                existencia <= minimo ? "Bajo" : "Normal"
            ];
        })
    );
}

function exportarEconomiaPDF() {
    exportarPDF(
        "Reporte_Economia",
        ["Fecha", "Concepto", "Tipo", "Descripción", "Valor"],
        datosEconomia.map(m => [
            formatoFecha(m.date_accounting),
            m.name_concept ?? m.concepto ?? "-",
            m.type_concept === "IN" ? "Ingreso" : "Gasto",
            m.description ?? "-",
            formatoMoneda(m.amount)
        ])
    );
}

function exportarCajaPDF() {
    exportarPDF(
        "Reporte_Caja",
        ["Fecha", "Apertura", "Efectivo inicial", "Esperado", "Contado", "Diferencia", "Estado"],
        datosCajas.map(c => [
            formatoFecha(c.cash_date),
            formatoHora(c.opened_at),
            formatoMoneda(c.opening_cash),
            formatoMoneda(c.expected_cash),
            formatoMoneda(c.counted_cash),
            formatoMoneda(c.difference_cash),
            c.status_cash ?? "-"
        ])
    );
}

// =====================================================
// IMPRESIÓN
// =====================================================

function imprimirReporte() {
    window.print();
}

// =====================================================
// LIMPIAR FILTROS
// =====================================================

function limpiarFiltros(ids) {
    ids.forEach(id => {
        const campo = elemento(id);
        if (!campo) return;

        if (campo.tagName === "SELECT") {
            campo.selectedIndex = 0;
        } else {
            campo.value = "";
        }
    });
}

// =====================================================
// EVENTOS
// =====================================================

function configurarEventos() {

    // Ventas
    elemento("btnBuscarVentasReporte")?.addEventListener("click", cargarReporteVentas);
    elemento("btnLimpiarVentasReporte")?.addEventListener("click", () => {
        limpiarFiltros([
            "fechaInicioVentas",
            "fechaFinVentas",
            "zonaVentasReporte",
            "medioPagoVentasReporte"
        ]);
        cargarReporteVentas();
    });

    elemento("btnExcelVentasReporte")?.addEventListener("click", exportarVentasExcel);
    elemento("btnPdfVentasReporte")?.addEventListener("click", exportarVentasPDF);
    elemento("btnImprimirVentasReporte")?.addEventListener("click", imprimirReporte);

    // Ganancias
    elemento("btnBuscarGananciasReporte")?.addEventListener("click", cargarReporteGanancias);
    elemento("btnLimpiarGananciasReporte")?.addEventListener("click", () => {
        limpiarFiltros([
            "fechaInicioGanancias",
            "fechaFinGanancias",
            "zonaGananciasReporte"
        ]);
        cargarReporteGanancias();
    });

    elemento("btnExcelGananciasReporte")?.addEventListener("click", exportarGananciasExcel);
    elemento("btnPdfGananciasReporte")?.addEventListener("click", exportarGananciasPDF);
    elemento("btnImprimirGananciasReporte")?.addEventListener("click", imprimirReporte);

    // Inventario
    elemento("btnBuscarInventarioReporte")?.addEventListener("click", cargarReporteInventario);
    elemento("btnLimpiarInventarioReporte")?.addEventListener("click", () => {
        limpiarFiltros([
            "tipoInventarioReporte",
            "zonaInventarioReporte",
            "estadoInventarioReporte"
        ]);
        cargarReporteInventario();
    });

    elemento("btnExcelInventarioReporte")?.addEventListener("click", exportarInventarioExcel);
    elemento("btnPdfInventarioReporte")?.addEventListener("click", exportarInventarioPDF);
    elemento("btnImprimirInventarioReporte")?.addEventListener("click", imprimirReporte);

    // Economía
    elemento("btnBuscarEconomiaReporte")?.addEventListener("click", cargarReporteEconomia);
    elemento("btnLimpiarEconomiaReporte")?.addEventListener("click", () => {
        limpiarFiltros([
            "fechaInicioEconomiaReporte",
            "fechaFinEconomiaReporte",
            "tipoEconomiaReporte"
        ]);
        cargarReporteEconomia();
    });

    elemento("btnExcelEconomiaReporte")?.addEventListener("click", exportarEconomiaExcel);
    elemento("btnPdfEconomiaReporte")?.addEventListener("click", exportarEconomiaPDF);
    elemento("btnImprimirEconomiaReporte")?.addEventListener("click", imprimirReporte);

    // Caja
    elemento("btnBuscarCajaReporte")?.addEventListener("click", cargarReporteCaja);
    elemento("btnLimpiarCajaReporte")?.addEventListener("click", () => {
        limpiarFiltros([
            "fechaInicioCajaReporte",
            "fechaFinCajaReporte"
        ]);
        cargarReporteCaja();
    });

    elemento("btnExcelCajaReporte")?.addEventListener("click", exportarCajaExcel);
    elemento("btnPdfCajaReporte")?.addEventListener("click", exportarCajaPDF);
    elemento("btnImprimirCajaReporte")?.addEventListener("click", imprimirReporte);

    // Recargar cada reporte al abrir su pestaña.
    document.querySelectorAll('[data-bs-toggle="tab"]').forEach(boton => {
        boton.addEventListener("shown.bs.tab", async evento => {
            const destino = evento.target.getAttribute("data-bs-target") || "";

            if (destino.toLowerCase().includes("ganancias")) {
                await cargarReporteGanancias();
            } else if (destino.toLowerCase().includes("inventario")) {
                await cargarReporteInventario();
            } else if (destino.toLowerCase().includes("economia")) {
                await cargarReporteEconomia();
            } else if (destino.toLowerCase().includes("caja")) {
                await cargarReporteCaja();
            }
        });
    });
}

// =====================================================
// INICIALIZACIÓN
// =====================================================

async function iniciarReportes() {
    configurarEventos();

    await cargarZonasInventario();

    // La pestaña de ventas es la primera que aparece activa.
    await cargarReporteVentas();
}

document.addEventListener("DOMContentLoaded", iniciarReportes);
