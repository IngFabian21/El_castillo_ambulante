
import pool from "../config/database.js";

// =====================================================
// OBTENER ID DEL USUARIO AUTENTICADO
// =====================================================

function obtenerIdUsuario(req) {
    return Number(
        req.usuario?.id ??
        req.user?.id ??
        req.id_user
    );
}

// =====================================================
// CONSULTAR ESTADO DE CAJA
// GET /api/caja
// =====================================================

export async function consultarCaja(req, res) {
    try {
        const [cajas] = await pool.query(`
            SELECT
                id_cash_register,
                cash_date,
                opening_cash,
                expected_cash,
                counted_cash,
                difference_cash,
                opened_at,
                closed_at,
                opened_by,
                closed_by,
                status_cash,
                notes
            FROM cash_registers
            WHERE status_cash = 'OP'
            ORDER BY opened_at DESC
            LIMIT 1
        `);

        if (!cajas.length) {
            return res.json({
                caja: null,
                movimientos: []
            });
        }

        const caja = cajas[0];

        const [movimientos] = await pool.query(`
            SELECT
                id_cash_movement,
                id_user,
                date_movement,
                movement_type,
                amount,
                description
            FROM cash_movements
            WHERE id_cash_register = ?
            ORDER BY date_movement DESC, id_cash_movement DESC
        `, [caja.id_cash_register]);

        return res.json({
            caja,
            movimientos
        });

    } catch (error) {
        console.error("Error al consultar caja:", error);

        return res.status(500).json({
            mensaje: "Error al consultar el estado de la caja."
        });
    }
}

// =====================================================
// ABRIR CAJA
// POST /api/caja/abrir
// =====================================================

export async function abrirCaja(req, res) {
    let conexion;
    let transaccionIniciada = false;

    try {
        conexion = await pool.getConnection();

        const idUsuario = obtenerIdUsuario(req);

        const efectivoInicial = Number(req.body.opening_cash);

        const notas = req.body.notes?.trim() || null;

        if (!idUsuario || !Number.isInteger(idUsuario)) {
            return res.status(401).json({
                mensaje: "No se pudo identificar al usuario."
            });
        }

        if (
            !Number.isFinite(efectivoInicial) ||
            efectivoInicial < 0
        ) {
            return res.status(400).json({
                mensaje: "El efectivo inicial debe ser un valor válido y no negativo."
            });
        }

        await conexion.beginTransaction();
        transaccionIniciada = true;

        // Verificar que no exista otra caja abierta.
        const [cajasAbiertas] = await conexion.query(`
            SELECT id_cash_register
            FROM cash_registers
            WHERE status_cash = 'OP'
            LIMIT 1
            FOR UPDATE
        `);

        if (cajasAbiertas.length) {
            await conexion.rollback();
            transaccionIniciada = false;

            return res.status(400).json({
                mensaje: "Ya existe una caja abierta. Debes cerrarla antes de abrir otra."
            });
        }

        // Una sola caja por fecha.
        const [cajasDelDia] = await conexion.query(`
            SELECT id_cash_register
            FROM cash_registers
            WHERE cash_date = CURDATE()
            LIMIT 1
            FOR UPDATE
        `);

        if (cajasDelDia.length) {
            await conexion.rollback();
            transaccionIniciada = false;

            return res.status(400).json({
                mensaje: "Ya existe una caja registrada para el día de hoy."
            });
        }

        const [resultado] = await conexion.query(`
            INSERT INTO cash_registers (
                cash_date,
                opening_cash,
                expected_cash,
                opened_by,
                status_cash,
                notes
            )
            VALUES (
                CURDATE(),
                ?,
                ?,
                ?,
                'OP',
                ?
            )
        `, [
            efectivoInicial,
            efectivoInicial,
            idUsuario,
            notas
        ]);

        await conexion.commit();
        transaccionIniciada = false;

        return res.status(201).json({
            mensaje: "Caja abierta correctamente.",
            id_cash_register: resultado.insertId,
            opening_cash: efectivoInicial,
            expected_cash: efectivoInicial
        });

    } catch (error) {
        if (conexion && transaccionIniciada) {
            await conexion.rollback();
        }

        console.error("Error al abrir caja:", error);

        return res.status(500).json({
            mensaje: "Error al abrir la caja."
        });

    } finally {
        if (conexion) conexion.release();
    }
}

// =====================================================
// REGISTRAR INGRESO O EGRESO MANUAL
// POST /api/caja/movimientos
// =====================================================

export async function registrarMovimientoCaja(req, res) {
    let conexion;
    let transaccionIniciada = false;

    try {
        conexion = await pool.getConnection();

        const idUsuario = obtenerIdUsuario(req);

        const tipo = String(
            req.body.movement_type || ""
        ).toUpperCase();

        const monto = Number(req.body.amount);

        const descripcion = String(
            req.body.description || ""
        ).trim();

        if (!idUsuario || !Number.isInteger(idUsuario)) {
            return res.status(401).json({
                mensaje: "No se pudo identificar al usuario."
            });
        }

        // La base de datos permite ENT y SAL.
        if (!["ENT", "SAL"].includes(tipo)) {
            return res.status(400).json({
                mensaje: "El tipo de movimiento debe ser ENT o SAL."
            });
        }

        if (!Number.isFinite(monto) || monto <= 0) {
            return res.status(400).json({
                mensaje: "El monto debe ser mayor que cero."
            });
        }

        if (!descripcion || descripcion.length > 250) {
            return res.status(400).json({
                mensaje: "Ingresa una descripción válida de máximo 250 caracteres."
            });
        }

        await conexion.beginTransaction();
        transaccionIniciada = true;

        // Buscar y bloquear la caja abierta.
        const [cajas] = await conexion.query(`
            SELECT
                id_cash_register,
                expected_cash
            FROM cash_registers
            WHERE status_cash = 'OP'
            ORDER BY opened_at DESC
            LIMIT 1
            FOR UPDATE
        `);

        if (!cajas.length) {
            await conexion.rollback();
            transaccionIniciada = false;

            return res.status(400).json({
                mensaje: "No hay una caja abierta."
            });
        }

        const caja = cajas[0];

        const efectivoEsperado = Number(caja.expected_cash) || 0;

        // Un egreso no puede superar el efectivo disponible.
        if (tipo === "SAL" && monto > efectivoEsperado) {
            await conexion.rollback();
            transaccionIniciada = false;

            return res.status(400).json({
                mensaje: "El egreso supera el efectivo esperado disponible en caja."
            });
        }

        // Registrar movimiento.
        await conexion.query(`
            INSERT INTO cash_movements (
                id_cash_register,
                id_user,
                movement_type,
                amount,
                description
            )
            VALUES (?, ?, ?, ?, ?)
        `, [
            caja.id_cash_register,
            idUsuario,
            tipo,
            monto,
            descripcion
        ]);

        // Actualizar efectivo esperado.
        const nuevoEfectivo = tipo === "ENT"
            ? efectivoEsperado + monto
            : efectivoEsperado - monto;

        await conexion.query(`
            UPDATE cash_registers
            SET expected_cash = ?
            WHERE id_cash_register = ?
              AND status_cash = 'OP'
        `, [
            nuevoEfectivo,
            caja.id_cash_register
        ]);

        await conexion.commit();
        transaccionIniciada = false;

        return res.status(201).json({
            mensaje: "Movimiento de caja registrado correctamente.",
            id_cash_register: caja.id_cash_register,
            movement_type: tipo,
            amount: monto,
            expected_cash: nuevoEfectivo
        });

    } catch (error) {
        if (conexion && transaccionIniciada) {
            await conexion.rollback();
        }

        console.error("Error al registrar movimiento de caja:", error);

        return res.status(500).json({
            mensaje: "Error al registrar el movimiento de caja."
        });

    } finally {
        if (conexion) conexion.release();
    }
}

// =====================================================
// CERRAR CAJA
// POST /api/caja/cerrar
// =====================================================

export async function cerrarCaja(req, res) {
    let conexion;
    let transaccionIniciada = false;

    try {
        conexion = await pool.getConnection();

        const idUsuario = obtenerIdUsuario(req);

        const efectivoContado = Number(req.body.counted_cash);

        if (!idUsuario || !Number.isInteger(idUsuario)) {
            return res.status(401).json({
                mensaje: "No se pudo identificar al usuario."
            });
        }

        if (
            !Number.isFinite(efectivoContado) ||
            efectivoContado < 0
        ) {
            return res.status(400).json({
                mensaje: "El efectivo contado debe ser un valor válido y no negativo."
            });
        }

        await conexion.beginTransaction();
        transaccionIniciada = true;

        // Buscar y bloquear caja abierta.
        const [cajas] = await conexion.query(`
            SELECT
                id_cash_register,
                opening_cash
            FROM cash_registers
            WHERE status_cash = 'OP'
            ORDER BY opened_at DESC
            LIMIT 1
            FOR UPDATE
        `);

        if (!cajas.length) {
            await conexion.rollback();
            transaccionIniciada = false;

            return res.status(400).json({
                mensaje: "No hay una caja abierta para cerrar."
            });
        }

        const caja = cajas[0];

        // Calcular ingresos y egresos.
        const [resumen] = await conexion.query(`
            SELECT
                COALESCE(
                    SUM(
                        CASE
                            WHEN movement_type = 'ENT' THEN amount
                            WHEN movement_type = 'SAL' THEN -amount
                            ELSE 0
                        END
                    ),
                    0
                ) AS total_movimientos
            FROM cash_movements
            WHERE id_cash_register = ?
        `, [caja.id_cash_register]);

        const efectivoEsperado =
            Number(caja.opening_cash) +
            Number(resumen[0].total_movimientos);

        const diferencia =
            efectivoContado - efectivoEsperado;

        // Guardar cierre.
        await conexion.query(`
            UPDATE cash_registers
            SET
                expected_cash = ?,
                counted_cash = ?,
                difference_cash = ?,
                closed_at = NOW(),
                closed_by = ?,
                status_cash = 'CL'
            WHERE id_cash_register = ?
        `, [
            efectivoEsperado,
            efectivoContado,
            diferencia,
            idUsuario,
            caja.id_cash_register
        ]);

        await conexion.commit();
        transaccionIniciada = false;

        return res.json({
            mensaje: "Caja cerrada correctamente.",
            opening_cash: Number(caja.opening_cash),
            expected_cash: efectivoEsperado,
            counted_cash: efectivoContado,
            difference_cash: diferencia
        });

    } catch (error) {
        if (conexion && transaccionIniciada) {
            await conexion.rollback();
        }

        console.error("Error al cerrar caja:", error);

        return res.status(500).json({
            mensaje: "Error al cerrar la caja."
        });

    } finally {
        if (conexion) conexion.release();
    }
}
 // =====================================================
 // CONSULTAR HISTORIAL DE CAJAS
 // GET /api/caja/historial
 // =====================================================

export async function listarHistorialCaja(req, res) {
    try {
        // Consultar todas las cajas y sus movimientos manuales.
        const [cajas] = await pool.query(`
            SELECT
                c.id_cash_register,
                c.cash_date,
                c.opening_cash,
                c.expected_cash,
                c.counted_cash,
                c.difference_cash,
                c.opened_at,
                c.closed_at,
                c.opened_by,
                c.closed_by,
                c.status_cash,
                c.notes,

                COALESCE(m.total_entradas, 0) AS total_entradas,
                COALESCE(m.total_salidas, 0) AS total_salidas

            FROM cash_registers c

            LEFT JOIN (
                SELECT
                    id_cash_register,
                    SUM(
                        CASE
                            WHEN movement_type = 'ENT'
                            THEN amount ELSE 0
                        END
                    ) AS total_entradas,
                    SUM(
                        CASE
                            WHEN movement_type = 'SAL'
                            THEN amount ELSE 0
                        END
                    ) AS total_salidas
                FROM cash_movements
                GROUP BY id_cash_register
            ) m ON m.id_cash_register = c.id_cash_register

            ORDER BY c.cash_date DESC, c.id_cash_register DESC
        `);

        // Consultar las ventas agrupadas por caja y medio de pago.
        const [ventas] = await pool.query(`
            SELECT
                id_cash_register,
                COALESCE(
                    NULLIF(payment_method_snapshot, ''),
                    'Sin identificar'
                ) AS medio_pago,
                COUNT(*) AS cantidad_ventas,
                SUM(total_sale) AS total_vendido

            FROM sales

            GROUP BY
                id_cash_register,
                COALESCE(
                    NULLIF(payment_method_snapshot, ''),
                    'Sin identificar'
                )

            ORDER BY id_cash_register DESC
        `);

        // Asociar las ventas por medio de pago a cada caja.
        const historial = cajas.map(caja => {
            const ventasCaja = ventas
                .filter(venta =>
                    Number(venta.id_cash_register) ===
                    Number(caja.id_cash_register)
                )
                .map(venta => ({
                    medio_pago: venta.medio_pago,
                    cantidad_ventas: Number(venta.cantidad_ventas),
                    total_vendido: Number(venta.total_vendido)
                }));

            const totalVentas = ventasCaja.reduce(
                (total, venta) => total + venta.total_vendido,
                0
            );

            return {
                ...caja,

                opening_cash: Number(caja.opening_cash),
                expected_cash: Number(caja.expected_cash),
                counted_cash: caja.counted_cash === null
                    ? null
                    : Number(caja.counted_cash),

                difference_cash: caja.difference_cash === null
                    ? null
                    : Number(caja.difference_cash),

                total_entradas: Number(caja.total_entradas),
                total_salidas: Number(caja.total_salidas),

                total_ventas: totalVentas,
                ventas_por_medio: ventasCaja
            };
        });

        return res.json({
            historial
        });

    } catch (error) {
        console.error("Error al consultar historial de caja:", error);

        return res.status(500).json({
            mensaje: "Error al consultar el historial de cajas."
        });
    }
}