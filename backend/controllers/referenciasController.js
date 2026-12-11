
import pool from "../config/database.js";

/* =====================================================
   FUNCIONES AUXILIARES
===================================================== */

// Valida que el ID sea un entero positivo.
function obtenerIdValido(id) {
    const idNumero = Number(id);

    if (!Number.isInteger(idNumero) || idNumero <= 0) {
        return null;
    }

    return idNumero;
}

// Limpia textos.
function limpiarTexto(valor) {
    if (valor === undefined || valor === null) {
        return null;
    }

    const texto = String(valor).trim();

    return texto === "" ? null : texto;
}

// Valida nombre, precio y estado de una referencia.
function validarDatosReferencia(body, incluirEstado = false) {
    const nombre = limpiarTexto(body.name_ref);
    const precio = Number(body.price);

    if (!nombre) {
        return {
            error: "El nombre de la referencia es obligatorio."
        };
    }

    if (nombre.length > 120) {
        return {
            error: "El nombre no puede superar los 120 caracteres."
        };
    }

    if (
        body.price === undefined ||
        body.price === null ||
        String(body.price).trim() === "" ||
        !Number.isFinite(precio) ||
        precio <= 0
    ) {
        return {
            error: "El precio debe ser un número mayor que cero."
        };
    }

    // DECIMAL(14,2): máximo 12 enteros y 2 decimales.
    if (
        !/^\d{1,12}(\.\d{1,2})?$/.test(String(body.price).trim())
    ) {
        return {
            error: "El precio debe tener máximo 12 enteros y 2 decimales."
        };
    }

    const datos = {
        name_ref: nombre,
        price: precio
    };

    if (incluirEstado) {
        const estado = limpiarTexto(body.status_ref);

        if (!["AC", "IN"].includes(estado)) {
            return {
                error: "El estado debe ser AC o IN."
            };
        }

        datos.status_ref = estado;
    }

    return { datos };
}

// Comprueba si ya existe otra referencia con el mismo nombre.
async function nombreReferenciaExiste(nombre, idExcluir = null) {
    let consulta = `
        SELECT id
        FROM referencess
        WHERE LOWER(name_ref) = LOWER(?)
    `;

    const parametros = [nombre];

    if (idExcluir !== null) {
        consulta += " AND id <> ?";
        parametros.push(idExcluir);
    }

    consulta += " LIMIT 1";

    const [referencias] = await pool.query(
        consulta,
        parametros
    );

    return referencias.length > 0;
}

/* =====================================================
   LISTAR REFERENCIAS
   GET /api/referencias
===================================================== */

export async function listarReferencias(req, res) {
    try {
        const [referencias] = await pool.query(`
            SELECT id, name_ref, price, status_ref
            FROM referencess
            ORDER BY name_ref ASC
        `);

        return res.json(referencias);

    } catch (error) {
        console.error(
            "Error al listar referencias:",
            error.message
        );

        return res.status(500).json({
            mensaje: "Error al consultar las referencias."
        });
    }
}

/* =====================================================
   CONSULTAR UNA REFERENCIA
   GET /api/referencias/:id
===================================================== */

export async function obtenerReferencia(req, res) {
    try {
        const id = obtenerIdValido(req.params.id);

        if (!id) {
            return res.status(400).json({
                mensaje: "El ID de la referencia no es válido."
            });
        }

        const [referencias] = await pool.query(
            `SELECT id, name_ref, price, status_ref
             FROM referencess
             WHERE id = ?`,
            [id]
        );

        if (referencias.length === 0) {
            return res.status(404).json({
                mensaje: "No se encontró la referencia."
            });
        }

        return res.json(referencias[0]);

    } catch (error) {
        console.error(
            "Error al consultar referencia:",
            error.message
        );

        return res.status(500).json({
            mensaje: "Error al consultar la referencia."
        });
    }
}

/* =====================================================
   CREAR REFERENCIA
   POST /api/referencias
===================================================== */

export async function crearReferencia(req, res) {
    try {
        const validacion = validarDatosReferencia(req.body);

        if (validacion.error) {
            return res.status(400).json({
                mensaje: validacion.error
            });
        }

        const { name_ref, price } = validacion.datos;

        const existe = await nombreReferenciaExiste(name_ref);

        if (existe) {
            return res.status(409).json({
                mensaje: "Ya existe una referencia con ese nombre."
            });
        }

        const [resultado] = await pool.query(
            `INSERT INTO referencess
                (name_ref, price)
             VALUES (?, ?)`,
            [name_ref, price]
        );

        return res.status(201).json({
            mensaje: "Referencia registrada correctamente.",
            referencia: {
                id: resultado.insertId,
                name_ref,
                price,
                status_ref: "AC"
            }
        });

    } catch (error) {
        console.error(
            "Error al crear referencia:",
            error.message
        );

        return res.status(500).json({
            mensaje: "Error al registrar la referencia."
        });
    }
}

/* =====================================================
   ACTUALIZAR REFERENCIA
   PUT /api/referencias/:id
===================================================== */

export async function actualizarReferencia(req, res) {
    try {
        const id = obtenerIdValido(req.params.id);

        if (!id) {
            return res.status(400).json({
                mensaje: "El ID de la referencia no es válido."
            });
        }

        const validacion = validarDatosReferencia(
            req.body,
            true
        );

        if (validacion.error) {
            return res.status(400).json({
                mensaje: validacion.error
            });
        }

        const {
            name_ref,
            price,
            status_ref
        } = validacion.datos;

        const existe = await nombreReferenciaExiste(
            name_ref,
            id
        );

        if (existe) {
            return res.status(409).json({
                mensaje: "Ya existe otra referencia con ese nombre."
            });
        }

        const [resultado] = await pool.query(
            `UPDATE referencess
             SET name_ref = ?,
                 price = ?,
                 status_ref = ?
             WHERE id = ?`,
            [name_ref, price, status_ref, id]
        );

        // affectedRows puede ser 0 si los datos no cambiaron.
        if (resultado.affectedRows === 0) {
            const [referencias] = await pool.query(
                "SELECT id FROM referencess WHERE id = ?",
                [id]
            );

            if (referencias.length === 0) {
                return res.status(404).json({
                    mensaje: "No se encontró la referencia."
                });
            }
        }

        return res.json({
            mensaje: "Referencia actualizada correctamente."
        });

    } catch (error) {
        console.error(
            "Error al actualizar referencia:",
            error.message
        );

        return res.status(500).json({
            mensaje: "Error al actualizar la referencia."
        });
    }
}
