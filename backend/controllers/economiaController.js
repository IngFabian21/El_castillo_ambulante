
import pool from "../config/database.js";

/* =====================================================
   FUNCIONES AUXILIARES
===================================================== */

function obtenerIdValido(id) {
    const numero = Number(id);
    return Number.isInteger(numero) && numero > 0 ? numero : null;
}

function limpiarTexto(valor) {
    if (valor === undefined || valor === null) return null;

    const texto = String(valor).trim();
    return texto === "" ? null : texto;
}

function validarFecha(fecha) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha || "")) {
        return false;
    }

    const [anio, mes, dia] = fecha.split("-").map(Number);
    const comprobacion = new Date(Date.UTC(anio, mes - 1, dia));

    return comprobacion.getUTCFullYear() === anio &&
        comprobacion.getUTCMonth() === mes - 1 &&
        comprobacion.getUTCDate() === dia;
}

function validarConcepto(body) {
    const nombre = limpiarTexto(body.name_concept);
    const tipo = limpiarTexto(body.type_concept);
    const descripcion = limpiarTexto(body.description);

    if (!nombre) {
        return { error: "El nombre del concepto es obligatorio." };
    }

    if (nombre.length > 100) {
        return { error: "El nombre no puede superar los 100 caracteres." };
    }

    if (!["IN", "OUT"].includes(tipo)) {
        return { error: "El tipo debe ser IN o OUT." };
    }

    if (descripcion && descripcion.length > 250) {
        return { error: "La descripción no puede superar los 250 caracteres." };
    }

    return {
        datos: {
            name_concept: nombre,
            type_concept: tipo,
            description: descripcion
        }
    };
}

/* =====================================================
   LISTAR CONCEPTOS
   GET /api/economia/conceptos
===================================================== */

export async function listarConceptos(req, res) {
    try {
        const [conceptos] = await pool.query(`
            SELECT
                id_concept,
                name_concept,
                type_concept,
                description,
                status_concept
            FROM concept_details
            ORDER BY type_concept ASC, name_concept ASC
        `);

        return res.json(conceptos);

    } catch (error) {
        console.error("Error al listar conceptos:", error.message);

        return res.status(500).json({
            mensaje: "Error al consultar los conceptos."
        });
    }
}

/* =====================================================
   CREAR CONCEPTO
   POST /api/economia/conceptos
===================================================== */

export async function crearConcepto(req, res) {
    try {
        const validacion = validarConcepto(req.body);

        if (validacion.error) {
            return res.status(400).json({
                mensaje: validacion.error
            });
        }

        const { name_concept, type_concept, description } = validacion.datos;

        const [existentes] = await pool.query(
            `SELECT id_concept
             FROM concept_details
             WHERE LOWER(name_concept) = LOWER(?)
               AND type_concept = ?`,
            [name_concept, type_concept]
        );

        if (existentes.length > 0) {
            return res.status(409).json({
                mensaje: "Ya existe un concepto con ese nombre y tipo."
            });
        }

        const [resultado] = await pool.query(
            `INSERT INTO concept_details
                (name_concept, type_concept, description)
             VALUES (?, ?, ?)`,
            [name_concept, type_concept, description]
        );

        return res.status(201).json({
            mensaje: "Concepto registrado correctamente.",
            concepto: {
                id_concept: resultado.insertId,
                name_concept,
                type_concept,
                description,
                status_concept: "AC"
            }
        });

    } catch (error) {
        console.error("Error al crear concepto:", error.message);

        return res.status(500).json({
            mensaje: "Error al registrar el concepto."
        });
    }
}

/* =====================================================
   ACTUALIZAR CONCEPTO
   PUT /api/economia/conceptos/:id
===================================================== */

export async function actualizarConcepto(req, res) {
    try {
        const id = obtenerIdValido(req.params.id);

        if (!id) {
            return res.status(400).json({
                mensaje: "El ID del concepto no es válido."
            });
        }

        const validacion = validarConcepto(req.body);

        if (validacion.error) {
            return res.status(400).json({
                mensaje: validacion.error
            });
        }

        const estado = limpiarTexto(req.body.status_concept);

        if (!["AC", "IN"].includes(estado)) {
            return res.status(400).json({
                mensaje: "El estado debe ser AC o IN."
            });
        }

        const {
            name_concept,
            type_concept,
            description
        } = validacion.datos;

        const [conceptos] = await pool.query(
            `SELECT id_concept
             FROM concept_details
             WHERE id_concept = ?`,
            [id]
        );

        if (conceptos.length === 0) {
            return res.status(404).json({
                mensaje: "No se encontró el concepto."
            });
        }

        const [duplicados] = await pool.query(
            `SELECT id_concept
             FROM concept_details
             WHERE LOWER(name_concept) = LOWER(?)
               AND type_concept = ?
               AND id_concept <> ?`,
            [name_concept, type_concept, id]
        );

        if (duplicados.length > 0) {
            return res.status(409).json({
                mensaje: "Ya existe otro concepto con ese nombre y tipo."
            });
        }

        // No se permite cambiar el tipo si el concepto ya tiene movimientos.
        const [movimientos] = await pool.query(
            `SELECT id_accounting
             FROM accountings
             WHERE id_concept = ?
             LIMIT 1`,
            [id]
        );

        if (
            movimientos.length > 0 &&
            req.body.type_concept !== undefined
        ) {
            const [actual] = await pool.query(
                `SELECT type_concept
                 FROM concept_details
                 WHERE id_concept = ?`,
                [id]
            );

            if (actual[0].type_concept !== type_concept) {
                return res.status(400).json({
                    mensaje: "No se puede cambiar el tipo de un concepto que ya tiene movimientos."
                });
            }
        }

        await pool.query(
            `UPDATE concept_details
             SET name_concept = ?,
                 type_concept = ?,
                 description = ?,
                 status_concept = ?
             WHERE id_concept = ?`,
            [name_concept, type_concept, description, estado, id]
        );

        return res.json({
            mensaje: "Concepto actualizado correctamente."
        });

    } catch (error) {
        console.error("Error al actualizar concepto:", error.message);

        return res.status(500).json({
            mensaje: "Error al actualizar el concepto."
        });
    }
}

/* =====================================================
   LISTAR MOVIMIENTOS
   GET /api/economia/movimientos?mes=YYYY-MM
===================================================== */

export async function listarMovimientos(req, res) {
    try {
        const mes = limpiarTexto(req.query.mes);

        let condicion = "";
        const parametros = [];

        if (mes) {
            if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) {
                return res.status(400).json({
                    mensaje: "El mes debe tener el formato YYYY-MM."
                });
            }

            condicion = "WHERE DATE_FORMAT(a.date_accounting, '%Y-%m') = ?";
            parametros.push(mes);
        }

        const [movimientos] = await pool.query(
            `SELECT
                a.id_accounting,
                a.id_concept,
                a.id_user,
                a.date_accounting,
                a.amount,
                a.description,
                c.name_concept,
                c.type_concept
             FROM accountings a
             INNER JOIN concept_details c
                ON c.id_concept = a.id_concept
             ${condicion}
             ORDER BY a.date_accounting DESC, a.id_accounting DESC`,
            parametros
        );

        return res.json(movimientos);

    } catch (error) {
        console.error("Error al listar movimientos:", error.message);

        return res.status(500).json({
            mensaje: "Error al consultar los movimientos."
        });
    }
}

/* =====================================================
   REGISTRAR MOVIMIENTO
   POST /api/economia/movimientos
===================================================== */

export async function crearMovimiento(req, res) {
    try {
        const idConcepto = obtenerIdValido(req.body.id_concept);
        const fecha = limpiarTexto(req.body.date_accounting);
        const descripcion = limpiarTexto(req.body.description);
        const monto = Number(req.body.amount);

        if (!idConcepto) {
            return res.status(400).json({
                mensaje: "El concepto seleccionado no es válido."
            });
        }

        if (!validarFecha(fecha)) {
            return res.status(400).json({
                mensaje: "La fecha del movimiento no es válida."
            });
        }

        if (!Number.isFinite(monto) || monto <= 0 || monto > 999999999999.99) {
            return res.status(400).json({
                mensaje: "El valor debe ser mayor que cero y válido para la base de datos."
            });
        }

        if (descripcion && descripcion.length > 250) {
            return res.status(400).json({
                mensaje: "La descripción no puede superar los 250 caracteres."
            });
        }

        const idUsuario = obtenerIdValido(req.usuario?.id);

        if (!idUsuario) {
            return res.status(401).json({
                mensaje: "No se pudo identificar al usuario autenticado."
            });
        }

        const [conceptos] = await pool.query(
            `SELECT id_concept
             FROM concept_details
             WHERE id_concept = ?
               AND status_concept = 'AC'`,
            [idConcepto]
        );

        if (conceptos.length === 0) {
            return res.status(400).json({
                mensaje: "El concepto no existe o está inactivo."
            });
        }

        const [resultado] = await pool.query(
            `INSERT INTO accountings
                (id_concept, id_user, date_accounting, amount, description)
             VALUES (?, ?, ?, ?, ?)`,
            [idConcepto, idUsuario, fecha, monto, descripcion]
        );

        return res.status(201).json({
            mensaje: "Movimiento registrado correctamente.",
            movimiento: {
                id_accounting: resultado.insertId,
                id_concept: idConcepto,
                id_user: idUsuario,
                date_accounting: fecha,
                amount: monto,
                description: descripcion
            }
        });

    } catch (error) {
        console.error("Error al registrar movimiento:", error.message);

        return res.status(500).json({
            mensaje: "Error al registrar el movimiento."
        });
    }
}

/* =====================================================
   ESTADÍSTICAS ANUALES
   GET /api/economia/estadisticas?anio=YYYY
===================================================== */

export async function obtenerEstadisticas(req, res) {
    try {
        const anio = limpiarTexto(req.query.anio) ||
            String(new Date().getFullYear());

        if (!/^\d{4}$/.test(anio)) {
            return res.status(400).json({
                mensaje: "El año debe tener cuatro dígitos."
            });
        }

        const [resumen] = await pool.query(
            `SELECT
                COALESCE(SUM(CASE WHEN c.type_concept = 'IN' THEN a.amount ELSE 0 END), 0) AS ingresos,
                COALESCE(SUM(CASE WHEN c.type_concept = 'OUT' THEN a.amount ELSE 0 END), 0) AS gastos
             FROM accountings a
             INNER JOIN concept_details c
                ON c.id_concept = a.id_concept
             WHERE YEAR(a.date_accounting) = ?`,
            [anio]
        );

        const [porConcepto] = await pool.query(
            `SELECT
                c.id_concept,
                c.name_concept,
                c.type_concept,
                COALESCE(SUM(a.amount), 0) AS total
             FROM concept_details c
             INNER JOIN accountings a
                ON a.id_concept = c.id_concept
             WHERE YEAR(a.date_accounting) = ?
             GROUP BY c.id_concept, c.name_concept, c.type_concept
             ORDER BY c.type_concept, c.name_concept`,
            [anio]
        );

        const [porMes] = await pool.query(
            `SELECT
                MONTH(a.date_accounting) AS mes,
                COALESCE(SUM(CASE WHEN c.type_concept = 'IN' THEN a.amount ELSE 0 END), 0) AS ingresos,
                COALESCE(SUM(CASE WHEN c.type_concept = 'OUT' THEN a.amount ELSE 0 END), 0) AS gastos
             FROM accountings a
             INNER JOIN concept_details c
                ON c.id_concept = a.id_concept
             WHERE YEAR(a.date_accounting) = ?
             GROUP BY MONTH(a.date_accounting)
             ORDER BY mes`,
            [anio]
        );

        const ingresos = Number(resumen[0].ingresos);
        const gastos = Number(resumen[0].gastos);

        return res.json({
            anio: Number(anio),
            resumen: {
                ingresos,
                gastos,
                balance: ingresos - gastos
            },
            conceptos: porConcepto.map(item => ({
                ...item,
                total: Number(item.total)
            })),
            meses: porMes.map(item => ({
                mes: Number(item.mes),
                ingresos: Number(item.ingresos),
                gastos: Number(item.gastos)
            }))
        });

    } catch (error) {
        console.error("Error al consultar estadísticas:", error.message);

        return res.status(500).json({
            mensaje: "Error al consultar las estadísticas."
        });
    }
}
