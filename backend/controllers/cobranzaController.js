
import pool from "../config/database.js";

// =====================================================
// FUNCIONES AUXILIARES
// =====================================================

function obtenerEstadoCobro(total, abonado) {
    if (total > 0 && abonado >= total) return "PA";
    if (abonado > 0) return "AB";
    return "PE";
}

function aCentavos(valor) {
    return Math.round(Number(valor || 0) * 100);
}

function aPesos(centavos) {
    return (centavos / 100).toFixed(2);
}

// =====================================================
// 1. LISTAR DEUDAS Y ESTADO DE COBRO
// GET /api/cobranza
// =====================================================

export const listarDeudas = async (req, res) => {
    try {
        const [rows] = await pool.query(`
            SELECT
                o.id AS id_order,
                o.id_cliente,
                DATE_FORMAT(o.date_ord, '%Y-%m-%d') AS date_ord,

                c.id_collection,
                DATE_FORMAT(c.date_cllt, '%Y-%m-%d') AS date_cllt,

                cl.name_ctl,
                cl.phone,

                COALESCE(t.total, 0) AS sale_value,
                COALESCE(a.abonado, 0) AS collection_value,

                GREATEST(
                    COALESCE(t.total, 0) - COALESCE(a.abonado, 0),
                    0
                ) AS saldo,

                CASE
                    WHEN COALESCE(t.total, 0) > 0
                         AND COALESCE(a.abonado, 0) >= COALESCE(t.total, 0)
                        THEN 'PA'
                    WHEN COALESCE(a.abonado, 0) > 0
                        THEN 'AB'
                    ELSE 'PE'
                END AS status_cllt

            FROM t_orders o

            INNER JOIN clients cl
                ON cl.id = o.id_cliente

            LEFT JOIN collections c
                ON c.id_order = o.id

            LEFT JOIN (
                SELECT
                    id_order,
                    SUM(lot * unit_price) AS total
                FROM details
                GROUP BY id_order
            ) t ON t.id_order = o.id

            LEFT JOIN (
                SELECT
                    pa.id_collection,
                    SUM(pa.amount_allocated) AS abonado
                FROM payment_allocations pa
                GROUP BY pa.id_collection
            ) a ON a.id_collection = c.id_collection

            ORDER BY o.date_ord ASC, o.id ASC
        `);

        res.json(rows);

    } catch (error) {
        console.error("Error al listar deudas:", error);

        res.status(500).json({
            mensaje: "Error al consultar las deudas."
        });
    }
};

// =====================================================
// 2. LISTAR FACTURAS
// GET /api/cobranza/facturas
// =====================================================

export const listarFacturas = async (req, res) => {
    try {
        const [pedidos] = await pool.query(`
            SELECT
                o.id AS id_order,
                o.id_cliente,
                DATE_FORMAT(o.date_ord, '%Y-%m-%d') AS date_ord,
                cl.name_ctl,
                cl.phone,
                cl.address_ctl,
                COALESCE(t.total, 0) AS sale_value

            FROM t_orders o

            INNER JOIN clients cl
                ON cl.id = o.id_cliente

            LEFT JOIN (
                SELECT
                    id_order,
                    SUM(lot * unit_price) AS total
                FROM details
                GROUP BY id_order
            ) t ON t.id_order = o.id

            ORDER BY o.date_ord DESC, o.id DESC
        `);

        if (pedidos.length === 0) {
            return res.json([]);
        }

        const ids = pedidos.map(p => p.id_order);
        const placeholders = ids.map(() => "?").join(",");

        const [detalles] = await pool.query(`
            SELECT
                d.id_detail,
                d.id_order,
                d.id_reference,
                r.name_ref,
                d.lot,
                d.unit_price,
                (d.lot * d.unit_price) AS subtotal

            FROM details d

            INNER JOIN referencess r
                ON r.id = d.id_reference

            WHERE d.id_order IN (${placeholders})

            ORDER BY d.id_order, d.id_detail
        `, ids);

        const pedidosConDetalles = pedidos.map(pedido => ({
            ...pedido,
            detalles: detalles.filter(
                detalle => detalle.id_order === pedido.id_order
            )
        }));

        res.json(pedidosConDetalles);

    } catch (error) {
        console.error("Error al listar facturas:", error);

        res.status(500).json({
            mensaje: "Error al consultar las facturas."
        });
    }
};

// =====================================================
// 3. CONSULTAR HISTORIAL DE ABONOS DE UN CLIENTE
// GET /api/cobranza/abonos/:idCliente
// =====================================================

export const listarAbonosCliente = async (req, res) => {
    try {
        const { idCliente } = req.params;

        const [rows] = await pool.query(`
            SELECT
                p.id_payment,
                p.id_cliente,
                DATE_FORMAT(p.date_payment, '%Y-%m-%d') AS date_payment,
                p.amount_payment,

                pa.id_allocation,
                pa.amount_allocated,

                c.id_collection,
                c.id_order

            FROM collection_payments p

            LEFT JOIN payment_allocations pa
                ON pa.id_payment = p.id_payment

            LEFT JOIN collections c
                ON c.id_collection = pa.id_collection

            WHERE p.id_cliente = ?

            ORDER BY p.date_payment DESC, p.id_payment DESC
        `, [idCliente]);

        res.json(rows);

    } catch (error) {
        console.error("Error al consultar abonos:", error);

        res.status(500).json({
            mensaje: "Error al consultar el historial de abonos."
        });
    }
};

// =====================================================
// 4. REGISTRAR ABONO Y DISTRIBUIRLO ENTRE FACTURAS
// POST /api/cobranza/abonos
// =====================================================

export const registrarAbono = async (req, res) => {
    const connection = await pool.getConnection();

    try {
        const {
            id_cliente,
            date_payment,
            amount_payment
        } = req.body;

        const idCliente = Number(id_cliente);
        const montoCentavos = aCentavos(amount_payment);

        if (!Number.isInteger(idCliente) || idCliente <= 0) {
            return res.status(400).json({
                mensaje: "El cliente seleccionado no es válido."
            });
        }

        if (!date_payment || !/^\d{4}-\d{2}-\d{2}$/.test(date_payment)) {
            return res.status(400).json({
                mensaje: "La fecha del abono no es válida."
            });
        }

        const fecha = new Date(`${date_payment}T00:00:00`);
        if (
            Number.isNaN(fecha.getTime()) ||
            fecha.toISOString().slice(0, 10) !== date_payment
        ) {
            return res.status(400).json({
                mensaje: "La fecha del abono no es válida."
            });
        }

        if (montoCentavos <= 0) {
            return res.status(400).json({
                mensaje: "El valor del abono debe ser mayor que cero."
            });
        }

        await connection.beginTransaction();

        // Verificar que el cliente exista.
        const [clientes] = await connection.query(
            "SELECT id FROM clients WHERE id = ?",
            [idCliente]
        );

        if (clientes.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                mensaje: "El cliente no existe."
            });
        }

        // Bloquear los pedidos del cliente mientras se distribuye el abono.
        const [pedidos] = await connection.query(`
            SELECT
                id,
                DATE_FORMAT(date_ord, '%Y-%m-%d') AS date_ord
            FROM t_orders
            WHERE id_cliente = ?
            ORDER BY date_ord ASC, id ASC
            FOR UPDATE
        `, [idCliente]);

        const facturasPendientes = [];
        let deudaTotalCentavos = 0;

        for (const pedido of pedidos) {
            const [totales] = await connection.query(`
                SELECT COALESCE(SUM(lot * unit_price), 0) AS total
                FROM details
                WHERE id_order = ?
            `, [pedido.id]);

            const totalCentavos = aCentavos(totales[0].total);

            if (totalCentavos <= 0) continue;

            // Crear el registro de cobranza si el pedido todavía no lo tiene.
            let [cobros] = await connection.query(`
                SELECT id_collection
                FROM collections
                WHERE id_order = ?
                FOR UPDATE
            `, [pedido.id]);

            let idCollection;

            if (cobros.length === 0) {
                const [insertado] = await connection.query(`
                    INSERT INTO collections
                        (id_order, date_cllt, status_cllt)
                    VALUES (?, ?, 'PE')
                `, [pedido.id, pedido.date_ord]);

                idCollection = insertado.insertId;
            } else {
                idCollection = cobros[0].id_collection;
            }

            const [abonos] = await connection.query(`
                SELECT COALESCE(SUM(amount_allocated), 0) AS abonado
                FROM payment_allocations
                WHERE id_collection = ?
            `, [idCollection]);

            const abonadoCentavos = aCentavos(abonos[0].abonado);
            const saldoCentavos = Math.max(
                totalCentavos - abonadoCentavos,
                0
            );

            if (saldoCentavos > 0) {
                facturasPendientes.push({
                    id_order: pedido.id,
                    id_collection: idCollection,
                    totalCentavos,
                    abonadoCentavos,
                    saldoCentavos
                });

                deudaTotalCentavos += saldoCentavos;
            }
        }

        if (deudaTotalCentavos === 0) {
            await connection.rollback();

            return res.status(400).json({
                mensaje: "Este cliente no tiene facturas pendientes."
            });
        }

        if (montoCentavos > deudaTotalCentavos) {
            await connection.rollback();

            return res.status(400).json({
                mensaje: "El abono no puede superar la deuda pendiente del cliente.",
                deudaPendiente: aPesos(deudaTotalCentavos)
            });
        }

        // Registrar un único pago del cliente.
        const [pago] = await connection.query(`
            INSERT INTO collection_payments
                (id_cliente, date_payment, amount_payment)
            VALUES (?, ?, ?)
        `, [
            idCliente,
            date_payment,
            aPesos(montoCentavos)
        ]);

        const idPayment = pago.insertId;
        let restanteCentavos = montoCentavos;

        // Distribuir el pago desde la factura más antigua.
        for (const factura of facturasPendientes) {
            if (restanteCentavos <= 0) break;

            const asignarCentavos = Math.min(
                restanteCentavos,
                factura.saldoCentavos
            );

            await connection.query(`
                INSERT INTO payment_allocations
                    (id_payment, id_collection, amount_allocated)
                VALUES (?, ?, ?)
            `, [
                idPayment,
                factura.id_collection,
                aPesos(asignarCentavos)
            ]);

            const nuevoAbonado =
                factura.abonadoCentavos + asignarCentavos;

            const nuevoEstado = obtenerEstadoCobro(
                factura.totalCentavos,
                nuevoAbonado
            );

            await connection.query(`
                UPDATE collections
                SET status_cllt = ?
                WHERE id_collection = ?
            `, [
                nuevoEstado,
                factura.id_collection
            ]);

            restanteCentavos -= asignarCentavos;
        }

        await connection.commit();

        res.status(201).json({
            mensaje: "Abono registrado correctamente.",
            id_payment: idPayment,
            id_cliente: idCliente,
            amount_payment: aPesos(montoCentavos)
        });

    } catch (error) {
        await connection.rollback();

        console.error("Error al registrar abono:", error);

        res.status(500).json({
            mensaje: "Error al registrar el abono."
        });

    } finally {
        connection.release();
    }
};
