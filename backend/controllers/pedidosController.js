
import pool from "../config/database.js";

// =====================================================
// LISTAR PEDIDOS CON SUS DETALLES
// =====================================================

export const listarPedidos = async (req, res) => {
    try {
        const [filas] = await pool.query(`
            SELECT
                o.id,
                o.id_cliente,
                o.id_user,
                DATE_FORMAT(o.date_ord, '%Y-%m-%d') AS date_ord,
                d.id_detail,
                d.id_reference,
                d.lot,
                d.unit_price,
                r.name_ref
            FROM t_orders o
            LEFT JOIN details d ON d.id_order = o.id
            LEFT JOIN referencess r ON r.id = d.id_reference
            ORDER BY o.date_ord DESC, o.id DESC
        `);

        const pedidos = [];

        filas.forEach(fila => {
            let pedido = pedidos.find(p => p.id === fila.id);

            if (!pedido) {
                pedido = {
                    id: fila.id,
                    id_cliente: fila.id_cliente,
                    id_user: fila.id_user,
                    date_ord: fila.date_ord,
                    detalles: []
                };

                pedidos.push(pedido);
            }

            if (fila.id_detail !== null) {
                pedido.detalles.push({
                    id_detail: fila.id_detail,
                    id_reference: fila.id_reference,
                    name_ref: fila.name_ref,
                    lot: Number(fila.lot),
                    unit_price: Number(fila.unit_price)
                });
            }
        });

        res.json(pedidos);

    } catch (error) {
        console.error("Error al listar pedidos:", error);
        res.status(500).json({
            mensaje: "Error al consultar los pedidos."
        });
    }
};

// =====================================================
// OBTENER UN PEDIDO
// =====================================================

export const obtenerPedido = async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                mensaje: "Identificador de pedido inválido."
            });
        }

        const [filas] = await pool.query(`
            SELECT
                o.id,
                o.id_cliente,
                o.id_user,
                DATE_FORMAT(o.date_ord, '%Y-%m-%d') AS date_ord,
                d.id_detail,
                d.id_reference,
                d.lot,
                d.unit_price,
                r.name_ref
            FROM t_orders o
            LEFT JOIN details d ON d.id_order = o.id
            LEFT JOIN referencess r ON r.id = d.id_reference
            WHERE o.id = ?
        `, [id]);

        if (filas.length === 0) {
            return res.status(404).json({
                mensaje: "El pedido no existe."
            });
        }

        const pedido = {
            id: filas[0].id,
            id_cliente: filas[0].id_cliente,
            id_user: filas[0].id_user,
            date_ord: filas[0].date_ord,
            detalles: []
        };

        filas.forEach(fila => {
            if (fila.id_detail !== null) {
                pedido.detalles.push({
                    id_detail: fila.id_detail,
                    id_reference: fila.id_reference,
                    name_ref: fila.name_ref,
                    lot: Number(fila.lot),
                    unit_price: Number(fila.unit_price)
                });
            }
        });

        res.json(pedido);

    } catch (error) {
        console.error("Error al obtener pedido:", error);
        res.status(500).json({
            mensaje: "Error al consultar el pedido."
        });
    }
};

// =====================================================
// VALIDAR DETALLES Y OBTENER PRECIOS
// =====================================================

async function validarDetalles(connection, detalles) {
    if (!Array.isArray(detalles) || detalles.length === 0) {
        throw new Error("El pedido debe contener al menos una referencia.");
    }

    const referenciasUsadas = new Set();
    const detallesValidados = [];

    for (const detalle of detalles) {
        const idReferencia = Number(detalle.id_reference);
        const cantidad = Number(detalle.lot);

        if (
            !Number.isInteger(idReferencia) ||
            idReferencia <= 0 ||
            !Number.isFinite(cantidad) ||
            cantidad <= 0
        ) {
            throw new Error("Hay referencias o cantidades inválidas.");
        }

        if (referenciasUsadas.has(idReferencia)) {
            throw new Error("No puedes agregar una misma referencia dos veces.");
        }

        referenciasUsadas.add(idReferencia);

        const [referencias] = await connection.query(`
            SELECT id, price, status_ref
            FROM referencess
            WHERE id = ?
        `, [idReferencia]);

        if (referencias.length === 0) {
            throw new Error(`La referencia ${idReferencia} no existe.`);
        }

        if (referencias[0].status_ref !== "AC") {
            throw new Error(`La referencia ${idReferencia} está inactiva.`);
        }

        detallesValidados.push({
            id_reference: idReferencia,
            lot: cantidad,
            unit_price: Number(referencias[0].price)
        });
    }

    return detallesValidados;
}

// =====================================================
// CREAR PEDIDO
// =====================================================

export const crearPedido = async (req, res) => {
    const connection = await pool.getConnection();

    try {
        const { id_cliente, date_ord, detalles } = req.body;
        const idCliente = Number(id_cliente);
        const idUsuario = Number(req.usuario?.id);

        if (!Number.isInteger(idCliente) || idCliente <= 0) {
            return res.status(400).json({
                mensaje: "Debes seleccionar un cliente válido."
            });
        }

        if (!date_ord || !/^\d{4}-\d{2}-\d{2}$/.test(date_ord)) {
            return res.status(400).json({
                mensaje: "La fecha del pedido no es válida."
            });
        }

        if (!Number.isInteger(idUsuario) || idUsuario <= 0) {
            return res.status(401).json({
                mensaje: "No se pudo identificar al usuario de la sesión."
            });
        }

        await connection.beginTransaction();

        const [clientes] = await connection.query(
            "SELECT id FROM clients WHERE id = ?",
            [idCliente]
        );

        if (clientes.length === 0) {
            throw new Error("El cliente seleccionado no existe.");
        }

        const detallesValidados = await validarDetalles(
            connection,
            detalles
        );

        const [resultado] = await connection.query(`
            INSERT INTO t_orders (id_cliente, id_user, date_ord)
            VALUES (?, ?, ?)
        `, [idCliente, idUsuario, date_ord]);

        const idPedido = resultado.insertId;

        for (const detalle of detallesValidados) {
            await connection.query(`
                INSERT INTO details
                    (id_order, id_reference, lot, unit_price)
                VALUES (?, ?, ?, ?)
            `, [
                idPedido,
                detalle.id_reference,
                detalle.lot,
                detalle.unit_price
            ]);
        }

        await connection.commit();

        res.status(201).json({
            mensaje: "Pedido registrado correctamente.",
            id: idPedido
        });

    } catch (error) {
        await connection.rollback();

        console.error("Error al crear pedido:", error);

        res.status(400).json({
            mensaje: error.message || "No se pudo registrar el pedido."
        });

    } finally {
        connection.release();
    }
};

// =====================================================
// ACTUALIZAR PEDIDO
// =====================================================

export const actualizarPedido = async (req, res) => {
    const connection = await pool.getConnection();

    try {
        const id = Number(req.params.id);
        const { id_cliente, date_ord, detalles } = req.body;
        const idCliente = Number(id_cliente);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                mensaje: "Identificador de pedido inválido."
            });
        }

        if (!Number.isInteger(idCliente) || idCliente <= 0) {
            return res.status(400).json({
                mensaje: "Debes seleccionar un cliente válido."
            });
        }

        if (!date_ord || !/^\d{4}-\d{2}-\d{2}$/.test(date_ord)) {
            return res.status(400).json({
                mensaje: "La fecha del pedido no es válida."
            });
        }

        await connection.beginTransaction();

        const [pedidos] = await connection.query(
            "SELECT id FROM t_orders WHERE id = ? FOR UPDATE",
            [id]
        );

        if (pedidos.length === 0) {
            throw new Error("El pedido no existe.");
        }

        const [clientes] = await connection.query(
            "SELECT id FROM clients WHERE id = ?",
            [idCliente]
        );

        if (clientes.length === 0) {
            throw new Error("El cliente seleccionado no existe.");
        }

        const detallesValidados = await validarDetalles(
            connection,
            detalles
        );

        await connection.query(`
            UPDATE t_orders
            SET id_cliente = ?, date_ord = ?
            WHERE id = ?
        `, [idCliente, date_ord, id]);

        await connection.query(
            "DELETE FROM details WHERE id_order = ?",
            [id]
        );

        for (const detalle of detallesValidados) {
            await connection.query(`
                INSERT INTO details
                    (id_order, id_reference, lot, unit_price)
                VALUES (?, ?, ?, ?)
            `, [
                id,
                detalle.id_reference,
                detalle.lot,
                detalle.unit_price
            ]);
        }

        await connection.commit();

        res.json({
            mensaje: "Pedido actualizado correctamente."
        });

    } catch (error) {
        await connection.rollback();

        console.error("Error al actualizar pedido:", error);

        res.status(400).json({
            mensaje: error.message || "No se pudo actualizar el pedido."
        });

    } finally {
        connection.release();
    }
};

// =====================================================
// ELIMINAR PEDIDO
// =====================================================

export const eliminarPedido = async (req, res) => {
    const connection = await pool.getConnection();

    try {
        const id = Number(req.params.id);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                mensaje: "Identificador de pedido inválido."
            });
        }

        await connection.beginTransaction();

        // 1. Verificar que el pedido exista y bloquearlo.
        const [pedidos] = await connection.query(
            `SELECT id
             FROM t_orders
             WHERE id = ?
             FOR UPDATE`,
            [id]
        );

        if (pedidos.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                mensaje: "El pedido no existe."
            });
        }

        // 2. Verificar si el pedido tiene una cobranza asociada.
        const [cobranza] = await connection.query(
            `SELECT id_collection
             FROM collections
             WHERE id_order = ?
             LIMIT 1`,
            [id]
        );

        if (cobranza.length > 0) {
            await connection.rollback();

            return res.status(409).json({
                mensaje:
                    "No se puede eliminar este pedido porque ya tiene una cobranza asociada."
            });
        }

        // 3. Eliminar los detalles del pedido.
        await connection.query(
            `DELETE FROM details
             WHERE id_order = ?`,
            [id]
        );

        // 4. Eliminar el pedido.
        await connection.query(
            `DELETE FROM t_orders
             WHERE id = ?`,
            [id]
        );

        await connection.commit();

        return res.json({
            mensaje: "Pedido eliminado correctamente."
        });

    } catch (error) {
        await connection.rollback();

        console.error("Error al eliminar pedido:", error);

        return res.status(500).json({
            mensaje: "No se pudo eliminar el pedido."
        });

    } finally {
        connection.release();
    }
};