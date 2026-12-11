
document.addEventListener("DOMContentLoaded", async () => {

    // =====================================================
    // 1. CONFIGURACIÓN Y ELEMENTOS
    // =====================================================

    const API = {
        pedidos: "http://localhost:3000/api/pedidos",
        inventario: "http://localhost:3000/api/inventario",
        cobranza: "http://localhost:3000/api/cobranza",
        economia: "http://localhost:3000/api/economia"
    };

    const elementos = {
        pedidosHoy: document.getElementById("pedidosHoy"),
        ingresosMes: document.getElementById("ingresosMes"),
        clientesDeuda: document.getElementById("clientesDeuda"),
        gastosMes: document.getElementById("gastosMes"),

        alertaInventario: document.getElementById("alertaInventario"),
        cantidadInventario: document.getElementById("cantidadInventario"),
        textoInventario: document.getElementById("textoInventario"),

        alertaCobranza: document.getElementById("alertaCobranza"),
        cantidadFacturas: document.getElementById("cantidadFacturas"),
        textoFacturas: document.getElementById("textoFacturas")
    };


    // =====================================================
    // 2. FUNCIONES GENERALES
    // =====================================================

    function obtenerFechaLocal() {
        const hoy = new Date();

        const anio = hoy.getFullYear();
        const mes = String(hoy.getMonth() + 1).padStart(2, "0");
        const dia = String(hoy.getDate()).padStart(2, "0");

        return `${anio}-${mes}-${dia}`;
    }

    function obtenerMesActual() {
        return obtenerFechaLocal().slice(0, 7);
    }

    function obtenerFechaRegistro(valor) {
        if (!valor) return "";

        if (typeof valor === "string") {
            return valor.slice(0, 10);
        }

        if (valor instanceof Date && !Number.isNaN(valor.getTime())) {
            const anio = valor.getFullYear();
            const mes = String(valor.getMonth() + 1).padStart(2, "0");
            const dia = String(valor.getDate()).padStart(2, "0");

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
            !window.Auth ||
            typeof window.Auth.obtenerToken !== "function"
        ) {
            throw new Error("No se encontró el sistema de autenticación.");
        }

        const token = window.Auth.obtenerToken();

        if (!token) {
            throw new Error("No hay una sesión activa.");
        }

        return token;
    }

    async function consultarAPI(url) {
        const token = obtenerToken();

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
            throw new Error("El servidor devolvió una respuesta inválida.");
        }

        if (!respuesta.ok) {
            throw new Error(
                datos.mensaje || "No fue posible consultar la información."
            );
        }

        return datos;
    }

    function mostrarError(nombre, error) {
        console.error(`Error al cargar ${nombre}:`, error);
    }


    // =====================================================
    // 3. FUNCIONES DE RENDERIZADO
    // =====================================================

    function actualizarTextoAlerta(
        alerta,
        elementoCantidad,
        elementoTexto,
        cantidad,
        singular,
        plural,
        verbo
    ) {
        if (!alerta || !elementoCantidad || !elementoTexto) {
            return;
        }

        if (cantidad > 0) {
            elementoCantidad.textContent = cantidad;

            elementoTexto.textContent =
                ` ${cantidad === 1 ? singular : plural} ${verbo}`;

            alerta.classList.remove("d-none");
            alerta.classList.add("show");

        } else {
            alerta.classList.add("d-none");
            alerta.classList.remove("show");

            elementoCantidad.textContent = "";
            elementoTexto.textContent = "";
        }
    }


    // =====================================================
    // 4. PEDIDOS DEL DÍA
    // GET /api/pedidos
    // =====================================================

    async function cargarPedidosHoy() {
        try {
            const pedidos = await consultarAPI(API.pedidos);

            if (!Array.isArray(pedidos)) {
                throw new Error("La respuesta de pedidos no es válida.");
            }

            const hoy = obtenerFechaLocal();

            const cantidad = pedidos.filter(pedido =>
                obtenerFechaRegistro(pedido.date_ord) === hoy
            ).length;

            elementos.pedidosHoy.textContent = cantidad;

        } catch (error) {
            mostrarError("pedidos", error);
            elementos.pedidosHoy.textContent = "—";
        }
    }


    // =====================================================
    // 5. INGRESOS Y GASTOS DEL MES
    // GET /api/economia/movimientos?mes=YYYY-MM
    // =====================================================

    async function cargarMovimientosEconomia() {
        try {
            const mes = obtenerMesActual();

            const movimientos = await consultarAPI(
                `${API.economia}/movimientos?mes=${encodeURIComponent(mes)}`
            );

            if (!Array.isArray(movimientos)) {
                throw new Error("La respuesta de economía no es válida.");
            }

            let ingresos = 0;
            let gastos = 0;

            movimientos.forEach(movimiento => {
                const valor = Number(movimiento.amount) || 0;

                if (movimiento.type_concept === "IN") {
                    ingresos += valor;
                }

                if (movimiento.type_concept === "OUT") {
                    gastos += valor;
                }
            });

            elementos.ingresosMes.textContent =
                formatearMoneda(ingresos);

            elementos.gastosMes.textContent =
                formatearMoneda(gastos);

        } catch (error) {
            mostrarError("economía", error);

            elementos.ingresosMes.textContent = "—";
            elementos.gastosMes.textContent = "—";
        }
    }


    // =====================================================
    // 6. CLIENTES CON DEUDA Y FACTURAS PENDIENTES
    // GET /api/cobranza
    // =====================================================

    async function cargarCobranza() {
        try {
            const deudas = await consultarAPI(API.cobranza);

            if (!Array.isArray(deudas)) {
                throw new Error("La respuesta de cobranza no es válida.");
            }

            const facturasPendientes = deudas.filter(factura =>
                Number(factura.saldo) > 0
            );

            const clientesConDeuda = new Set(
                facturasPendientes.map(factura =>
                    Number(factura.id_cliente)
                )
            );

            elementos.clientesDeuda.textContent =
                clientesConDeuda.size;

            actualizarTextoAlerta(
                elementos.alertaCobranza,
                elementos.cantidadFacturas,
                elementos.textoFacturas,
                facturasPendientes.length,
                "factura",
                "facturas",
                "tienen saldos pendientes de pago."
            );

        } catch (error) {
            mostrarError("cobranza", error);

            elementos.clientesDeuda.textContent = "—";

            // No mostrar cero si no se pudo consultar la información.
            elementos.alertaCobranza?.classList.add("d-none");
        }
    }


    // =====================================================
    // 7. INVENTARIO BAJO
    // GET /api/inventario/productos
    // GET /api/inventario/movimientos
    // =====================================================

    async function cargarInventarioBajo() {
        try {
            const [productos, movimientos] = await Promise.all([
                consultarAPI(`${API.inventario}/productos`),
                consultarAPI(`${API.inventario}/movimientos`)
            ]);

            if (!Array.isArray(productos) || !Array.isArray(movimientos)) {
                throw new Error("La respuesta de inventario no es válida.");
            }

            // Calcular las existencias actuales de cada producto.
            const existencias = new Map();

            movimientos.forEach(movimiento => {
                const idProducto = Number(movimiento.id_prod);

                const entradas =
                    Number(movimiento.input_inv) || 0;

                const salidas =
                    Number(movimiento.output_inv) || 0;

                const stockActual = existencias.get(idProducto) || 0;

                existencias.set(
                    idProducto,
                    stockActual + entradas - salidas
                );
            });

            // Comparar existencia actual contra el mínimo establecido.
            const productosBajoMinimo = productos.filter(producto => {
                const idProducto = Number(producto.id_prod);

                const stockActual = existencias.get(idProducto) || 0;

                const stockMinimo = Number(producto.min_stock) || 0;

                return stockActual < stockMinimo;
            });

            actualizarTextoAlerta(
                elementos.alertaInventario,
                elementos.cantidadInventario,
                elementos.textoInventario,
                productosBajoMinimo.length,
                "materia prima",
                "materias primas",
                "tienen existencias por debajo del mínimo establecido."
            );

        } catch (error) {
            mostrarError("inventario", error);

            // No mostrar cero si no se pudo consultar la información.
            elementos.alertaInventario?.classList.add("d-none");
        }
    }


    // =====================================================
    // 8. INICIALIZAR DASHBOARD
    // =====================================================

    await Promise.all([
        cargarPedidosHoy(),
        cargarMovimientosEconomia(),
        cargarCobranza(),
        cargarInventarioBajo()
    ]);

});

