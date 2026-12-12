
import pool from "../config/database.js";

// =====================================================
// FUNCIONES GENERALES
// =====================================================

const obtenerIdUsuario = req =>
    Number(req.usuario?.id ?? req.user?.id ?? req.id_user);

const numeroValido = valor =>
    valor !== undefined &&
    valor !== null &&
    valor !== "" &&
    Number.isFinite(Number(valor));

const cantidadValida = valor =>
    numeroValido(valor) &&
    Number(valor) > 0 &&
    Math.round(Number(valor) * 1000) / 1000 === Number(valor);

const redondear = valor =>
    Number(Number(valor).toFixed(2));

const obtenerFechaVenta = fecha =>
    `${fecha} 12:00:00`;

const fechaValida = fecha => {
    if (
        typeof fecha !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(fecha)
    ) {
        return false;
    }

    const date = new Date(`${fecha}T12:00:00`);

    return !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === fecha;
};

const responderError = (res, error, mensaje) => {
    console.error(mensaje, error.message);

    return res.status(500).json({ mensaje });
};

// =====================================================
// 1. CONSULTAR VENTAS Y SUS DETALLES
// GET /api/ventas
// =====================================================

export const listarVentas = async (req, res) => {
    try {
        const [filas] = await pool.query(`
            SELECT
                s.id_sale,
                s.id_cash_register,
                s.id_user,
                s.id_payment_method,
                s.payment_method_snapshot,
                s.date_sale,
                s.total_sale,
                s.status_sale,

                sd.id_sale_detail,
                sd.id_prod,
                sd.product_name_snapshot,
                sd.zone_name_snapshot,
                sd.quantity,
                sd.unit_sale_price,
                sd.unit_cost_snapshot,
                sd.subtotal

            FROM sales s

            LEFT JOIN sale_details sd
                ON sd.id_sale = s.id_sale

            ORDER BY
                s.date_sale DESC,
                s.id_sale DESC,
                sd.id_sale_detail ASC
        `);

        const ventas = new Map();

        for (const fila of filas) {
            if (!ventas.has(fila.id_sale)) {
                ventas.set(fila.id_sale, {
                    id_sale: fila.id_sale,
                    id_cash_register: fila.id_cash_register,
                    id_user: fila.id_user,
                    id_payment_method: fila.id_payment_method,
                    payment_method_snapshot: fila.payment_method_snapshot,
                    date_sale: fila.date_sale,
                    total_sale: fila.total_sale,
                    status_sale: fila.status_sale,
                    detalles: []
                });
            }

            if (fila.id_sale_detail !== null) {
                ventas.get(fila.id_sale).detalles.push({
                    id_sale_detail: fila.id_sale_detail,
                    id_prod: fila.id_prod,
                    product_name_snapshot: fila.product_name_snapshot,
                    zone_name_snapshot: fila.zone_name_snapshot,
                    quantity: fila.quantity,
                    unit_sale_price: fila.unit_sale_price,
                    unit_cost_snapshot: fila.unit_cost_snapshot,
                    subtotal: fila.subtotal
                });
            }
        }

        res.json(Array.from(ventas.values()));

    } catch (error) {
        responderError(
            res,
            error,
            "Error al consultar las ventas."
        );
    }
};

// =====================================================
// 2. REGISTRAR VENTA Y DESCONTAR INVENTARIO
// POST /api/ventas
// =====================================================

export const crearVenta = async (req, res) => {
    let conexion;
    let transaccionIniciada = false;

    try {
        const idUsuario = obtenerIdUsuario(req);

        const idMedioPago = Number(req.body.id_payment_method);

        const fecha = req.body.date_sale ?? req.body.fechaVenta;

        const detallesRecibidos =
            req.body.productos ?? req.body.detalles;

        // ---------------------------------------------
        // VALIDACIONES INICIALES
        // ---------------------------------------------

        if (
            !Number.isInteger(idUsuario) ||
            idUsuario <= 0
        ) {
            return res.status(401).json({
                mensaje: "No fue posible identificar al usuario de la sesión."
            });
        }

        if (
            !Number.isInteger(idMedioPago) ||
            idMedioPago <= 0
        ) {
            return res.status(400).json({
                mensaje: "Selecciona un medio de pago válido."
            });
        }

        if (!fechaValida(fecha)) {
            return res.status(400).json({
                mensaje: "La fecha de la venta no es válida."
            });
        }

        if (
            !Array.isArray(detallesRecibidos) ||
            detallesRecibidos.length === 0
        ) {
            return res.status(400).json({
                mensaje: "Agrega al menos un producto a la venta."
            });
        }

        const detalles = [];
        const productosRepetidos = new Set();

        for (const detalle of detallesRecibidos) {
            const idProducto = Number(detalle.id_prod);

            const cantidad = Number(
                detalle.quantity ?? detalle.cantidad
            );

            if (
                !Number.isInteger(idProducto) ||
                idProducto <= 0 ||
                !cantidadValida(cantidad)
            ) {
                return res.status(400).json({
                    mensaje: "Uno o más productos tienen datos inválidos."
                });
            }

            if (productosRepetidos.has(idProducto)) {
                return res.status(400).json({
                    mensaje: "No repitas un producto en la venta. Modifica su cantidad en una sola línea."
                });
            }

            productosRepetidos.add(idProducto);

            detalles.push({
                id_prod: idProducto,
                quantity: cantidad
            });
        }

        // ---------------------------------------------
        // INICIAR TRANSACCIÓN
        // ---------------------------------------------

        conexion = await pool.getConnection();

        await conexion.beginTransaction();
        transaccionIniciada = true;

        // ---------------------------------------------
        // 1. VALIDAR MEDIO DE PAGO ACTIVO
        // ---------------------------------------------

        const [mediosPago] = await conexion.query(
            `SELECT
                id_payment_method,
                name_payment
             FROM payment_methods
             WHERE id_payment_method = ?
               AND status_payment = 'AC'
             FOR UPDATE`,
            [idMedioPago]
        );

        if (!mediosPago.length) {
            await conexion.rollback();
            transaccionIniciada = false;

            return res.status(400).json({
                mensaje: "El medio de pago seleccionado no existe o está inactivo."
            });
        }

        const nombreMedioPago = mediosPago[0].name_payment;

        // Por ahora identificamos el efectivo mediante
        // el nombre configurado en payment_methods.
        const esEfectivo =
            String(nombreMedioPago).trim().toLowerCase() === "efectivo";

        // ---------------------------------------------
        // 2. OBTENER Y BLOQUEAR LA CAJA ABIERTA
        // ---------------------------------------------

        const [cajas] = await conexion.query(`
            SELECT
                id_cash_register,
                cash_date,
                opening_cash,
                expected_cash
            FROM cash_registers
            WHERE status_cash = 'OP'
            ORDER BY opened_at DESC, id_cash_register DESC
            LIMIT 1
            FOR UPDATE
        `);

        if (!cajas.length) {
            await conexion.rollback();
            transaccionIniciada = false;

            return res.status(400).json({
                mensaje: "No hay una caja abierta. Abre la caja antes de registrar ventas."
            });
        }

        const caja = cajas[0];
        const idCaja = caja.id_cash_register;

        // ---------------------------------------------
        // 3. CONSULTAR Y BLOQUEAR PRODUCTOS
        // ---------------------------------------------

        const detallesOrdenados = [...detalles].sort(
            (a, b) => a.id_prod - b.id_prod
        );

        const productosVenta = [];

        for (const detalle of detallesOrdenados) {
            const [productos] = await conexion.query(
                `SELECT
                    p.id_prod,
                    p.name_prod,
                    p.id_zone,
                    z.name_zone,
                    p.sale_price,
                    p.avg_purchase_cost,
                    p.stock_current,
                    p.status_prod

                 FROM products p

                 INNER JOIN zones z
                    ON z.id_zone = p.id_zone

                 WHERE p.id_prod = ?

                 FOR UPDATE`,
                [detalle.id_prod]
            );

            if (!productos.length) {
                await conexion.rollback();
                transaccionIniciada = false;

                return res.status(404).json({
                    mensaje: `El producto con ID ${detalle.id_prod} no existe.`
                });
            }

            const producto = productos[0];

            if (producto.status_prod !== "AC") {
                await conexion.rollback();
                transaccionIniciada = false;

                return res.status(400).json({
                    mensaje: `El producto "${producto.name_prod}" está inactivo.`
                });
            }

            const existencia = Number(producto.stock_current);

            if (detalle.quantity > existencia) {
                await conexion.rollback();
                transaccionIniciada = false;

                return res.status(400).json({
                    mensaje: `Existencia insuficiente para "${producto.name_prod}". Disponible: ${existencia}. Solicitado: ${detalle.quantity}.`
                });
            }

            const precioVenta = Number(producto.sale_price);
            const costoUnitario = Number(producto.avg_purchase_cost);

            if (
                !Number.isFinite(precioVenta) ||
                precioVenta < 0 ||
                !Number.isFinite(costoUnitario) ||
                costoUnitario < 0
            ) {
                throw new Error(
                    `El producto "${producto.name_prod}" tiene precios o costos inválidos.`
                );
            }

            const subtotal = redondear(
                detalle.quantity * precioVenta
            );

            productosVenta.push({
                id_prod: producto.id_prod,
                name_prod: producto.name_prod,
                name_zone: producto.name_zone,
                quantity: detalle.quantity,
                unit_sale_price: precioVenta,
                unit_cost_snapshot: costoUnitario,
                subtotal,
                stock_actual: existencia
            });
        }

        // ---------------------------------------------
        // 4. CALCULAR TOTAL DE LA VENTA
        // ---------------------------------------------

        const totalVenta = redondear(
            productosVenta.reduce(
                (total, producto) => total + producto.subtotal,
                0
            )
        );

        if (totalVenta <= 0) {
            throw new Error("El total de la venta debe ser mayor que cero.");
        }

        // ---------------------------------------------
        // 5. INSERTAR ENCABEZADO DE VENTA
        // ---------------------------------------------

        const [resultadoVenta] = await conexion.query(
            `INSERT INTO sales (
                id_cash_register,
                id_user,
                id_payment_method,
                payment_method_snapshot,
                date_sale,
                total_sale
            )
            VALUES (?, ?, ?, ?, ?, ?)`,
            [
                idCaja,
                idUsuario,
                idMedioPago,
                nombreMedioPago,
                obtenerFechaVenta(fecha),
                totalVenta
            ]
        );

        const idVenta = resultadoVenta.insertId;

        // ---------------------------------------------
        // 6. INSERTAR DETALLES Y DESCONTAR INVENTARIO
        // ---------------------------------------------

        const detallesGuardados = [];

        for (const producto of productosVenta) {
            const [resultadoDetalle] = await conexion.query(
                `INSERT INTO sale_details (
                    id_sale,
                    id_prod,
                    product_name_snapshot,
                    zone_name_snapshot,
                    quantity,
                    unit_sale_price,
                    unit_cost_snapshot,
                    subtotal
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    idVenta,
                    producto.id_prod,
                    producto.name_prod,
                    producto.name_zone,
                    producto.quantity,
                    producto.unit_sale_price,
                    producto.unit_cost_snapshot,
                    producto.subtotal
                ]
            );

            const idDetalle = resultadoDetalle.insertId;

            // Descontar existencias.
            const [actualizacion] = await conexion.query(
                `UPDATE products
                 SET stock_current = stock_current - ?
                 WHERE id_prod = ?
                   AND status_prod = 'AC'
                   AND stock_current >= ?`,
                [
                    producto.quantity,
                    producto.id_prod,
                    producto.quantity
                ]
            );

            if (actualizacion.affectedRows !== 1) {
                throw new Error(
                    `No fue posible descontar las existencias de "${producto.name_prod}".`
                );
            }

            // Registrar salida automática de inventario.
            await conexion.query(
                `INSERT INTO product_movements (
                    id_prod,
                    id_user,
                    id_sale_detail,
                    date_movement,
                    movement_type,
                    source_type,
                    quantity,
                    unit_cost,
                    total_cost,
                    note
                )
                VALUES (?, ?, ?, ?, 'SAL', 'SALE', ?, ?, ?, ?)`,
                [
                    producto.id_prod,
                    idUsuario,
                    idDetalle,
                    obtenerFechaVenta(fecha),
                    producto.quantity,
                    producto.unit_cost_snapshot,
                    redondear(
                        producto.quantity * producto.unit_cost_snapshot
                    ),
                    `Salida automática por venta #${idVenta}.`
                ]
            );

            detallesGuardados.push({
                id_sale_detail: idDetalle,
                id_prod: producto.id_prod,
                product_name_snapshot: producto.name_prod,
                zone_name_snapshot: producto.name_zone,
                quantity: producto.quantity,
                unit_sale_price: producto.unit_sale_price,
                unit_cost_snapshot: producto.unit_cost_snapshot,
                subtotal: producto.subtotal
            });
        }

        // ---------------------------------------------
        // 7. ACTUALIZAR CAJA SI EL PAGO ES EN EFECTIVO
        // ---------------------------------------------

        let efectivoEsperadoActualizado = Number(caja.expected_cash);

        if (esEfectivo) {

            // Registrar el ingreso correspondiente a la venta.
            await conexion.query(
                `INSERT INTO cash_movements (
                    id_cash_register,
                    id_user,
                    date_movement,
                    movement_type,
                    amount,
                    description
                )
                VALUES (?, ?, ?, 'ENT', ?, ?)`,
                [
                    idCaja,
                    idUsuario,
                    obtenerFechaVenta(fecha),
                    totalVenta,
                    `Venta #${idVenta} pagada en efectivo.`
                ]
            );

            // Aumentar el efectivo esperado.
            efectivoEsperadoActualizado = redondear(
                efectivoEsperadoActualizado + totalVenta
            );

            await conexion.query(
                `UPDATE cash_registers
                 SET expected_cash = ?
                 WHERE id_cash_register = ?
                   AND status_cash = 'OP'`,
                [
                    efectivoEsperadoActualizado,
                    idCaja
                ]
            );
        }

        // ---------------------------------------------
        // 8. CONFIRMAR TRANSACCIÓN
        // ---------------------------------------------

        await conexion.commit();
        transaccionIniciada = false;

        return res.status(201).json({
            mensaje: "Venta registrada correctamente.",
            venta: {
                id_sale: idVenta,
                id_cash_register: idCaja,
                id_user: idUsuario,
                id_payment_method: idMedioPago,
                payment_method_snapshot: nombreMedioPago,
                date_sale: obtenerFechaVenta(fecha),
                total_sale: totalVenta,
                detalles: detallesGuardados
            },
            caja: {
                efectivo: esEfectivo,
                expected_cash: efectivoEsperadoActualizado
            }
        });

    } catch (error) {
        if (conexion && transaccionIniciada) {
            try {
                await conexion.rollback();
            } catch (errorRollback) {
                console.error(
                    "Error al revertir la venta:",
                    errorRollback.message
                );
            }
        }

        responderError(
            res,
            error,
            "No fue posible registrar la venta. No se guardaron cambios."
        );

    } finally {
        if (conexion) {
            conexion.release();
        }
    }
};
