
import pool from "../config/database.js";

// =====================================================
// ZONAS
// =====================================================

// GET /api/configuracion/zonas
export const listarZonas = async (req, res) => {
    try {
        const [zonas] = await pool.query(`
            SELECT id_zone, name_zone, description, status_zone
            FROM zones
            ORDER BY name_zone ASC
        `);

        res.json(zonas);
    } catch (error) {
        console.error("Error al consultar zonas:", error.message);
        res.status(500).json({
            mensaje: "No fue posible consultar las zonas."
        });
    }
};

// POST /api/configuracion/zonas
export const crearZona = async (req, res) => {
    try {
        const nombre = typeof req.body.name_zone === "string"
            ? req.body.name_zone.trim()
            : "";

        const descripcion = typeof req.body.description === "string"
            ? req.body.description.trim()
            : null;

        if (!nombre) {
            return res.status(400).json({
                mensaje: "El nombre de la zona es obligatorio."
            });
        }

        if (nombre.length > 100) {
            return res.status(400).json({
                mensaje: "El nombre no puede superar 100 caracteres."
            });
        }

        if (descripcion && descripcion.length > 255) {
            return res.status(400).json({
                mensaje: "La descripción no puede superar 255 caracteres."
            });
        }

        const [resultado] = await pool.query(
            `INSERT INTO zones
            (name_zone, description, status_zone)
            VALUES (?, ?, 'AC')`,
            [nombre, descripcion || null]
        );

        res.status(201).json({
            mensaje: "Zona creada correctamente.",
            id_zone: resultado.insertId
        });

    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                mensaje: "Ya existe una zona con ese nombre."
            });
        }

        console.error("Error al crear zona:", error.message);
        res.status(500).json({
            mensaje: "No fue posible crear la zona."
        });
    }
};

// PUT /api/configuracion/zonas/:id
export const actualizarZona = async (req, res) => {
    try {
        const id = Number(req.params.id);

        const nombre = typeof req.body.name_zone === "string"
            ? req.body.name_zone.trim()
            : "";

        const descripcion = typeof req.body.description === "string"
            ? req.body.description.trim()
            : null;

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                mensaje: "El identificador de la zona no es válido."
            });
        }

        if (!nombre) {
            return res.status(400).json({
                mensaje: "El nombre de la zona es obligatorio."
            });
        }

        if (nombre.length > 100 || (descripcion && descripcion.length > 255)) {
            return res.status(400).json({
                mensaje: "Revisa la longitud del nombre o la descripción."
            });
        }

        const [existentes] = await pool.query(
            `SELECT id_zone FROM zones WHERE id_zone = ?`,
            [id]
        );

        if (!existentes.length) {
            return res.status(404).json({
                mensaje: "La zona no existe."
            });
        }

        await pool.query(
            `UPDATE zones
            SET name_zone = ?, description = ?
            WHERE id_zone = ?`,
            [nombre, descripcion || null, id]
        );

        res.json({
            mensaje: "Zona actualizada correctamente."
        });

    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                mensaje: "Ya existe otra zona con ese nombre."
            });
        }

        console.error("Error al actualizar zona:", error.message);
        res.status(500).json({
            mensaje: "No fue posible actualizar la zona."
        });
    }
};

// PATCH /api/configuracion/zonas/:id/estado
export const cambiarEstadoZona = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const estado = req.body.status_zone;

        if (!Number.isInteger(id) || id <= 0 || !["AC", "IN"].includes(estado)) {
            return res.status(400).json({
                mensaje: "Los datos para cambiar el estado no son válidos."
            });
        }

        const [existentes] = await pool.query(
            `SELECT id_zone FROM zones WHERE id_zone = ?`,
            [id]
        );

        if (!existentes.length) {
            return res.status(404).json({
                mensaje: "La zona no existe."
            });
        }

        await pool.query(
            `UPDATE zones SET status_zone = ? WHERE id_zone = ?`,
            [estado, id]
        );

        res.json({
            mensaje: estado === "AC"
                ? "Zona activada correctamente."
                : "Zona desactivada correctamente."
        });

    } catch (error) {
        console.error("Error al cambiar estado de zona:", error.message);
        res.status(500).json({
            mensaje: "No fue posible cambiar el estado de la zona."
        });
    }
};


 // =====================================================
 // UNIDADES DE MEDIDA
 // =====================================================

// GET /api/configuracion/unidades
export const listarUnidades = async (req, res) => {
    try {
        const [unidades] = await pool.query(`
            SELECT id_unit, name_unit, descrip, status_unit
            FROM unit_types
            ORDER BY name_unit ASC
        `);

        res.json(unidades);

    } catch (error) {
        console.error("Error al consultar unidades:", error.message);
        res.status(500).json({
            mensaje: "No fue posible consultar las unidades."
        });
    }
};

// POST /api/configuracion/unidades
export const crearUnidad = async (req, res) => {
    try {
        const nombre = typeof req.body.name_unit === "string"
            ? req.body.name_unit.trim()
            : "";

        const descripcion = typeof req.body.descrip === "string"
            ? req.body.descrip.trim()
            : null;

        if (!nombre) {
            return res.status(400).json({
                mensaje: "El nombre de la unidad es obligatorio."
            });
        }

        if (nombre.length > 50) {
            return res.status(400).json({
                mensaje: "El nombre no puede superar 50 caracteres."
            });
        }

        if (descripcion && descripcion.length > 255) {
            return res.status(400).json({
                mensaje: "La descripción no puede superar 255 caracteres."
            });
        }

        const [resultado] = await pool.query(
            `INSERT INTO unit_types (name_unit, descrip, status_unit)
             VALUES (?, ?, 'AC')`,
            [nombre, descripcion || null]
        );

        res.status(201).json({
            mensaje: "Unidad creada correctamente.",
            id_unit: resultado.insertId
        });

    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                mensaje: "Ya existe una unidad con ese nombre."
            });
        }

        console.error("Error al crear unidad:", error.message);
        res.status(500).json({
            mensaje: "No fue posible crear la unidad."
        });
    }
};

// PUT /api/configuracion/unidades/:id
export const actualizarUnidad = async (req, res) => {
    try {
        const id = Number(req.params.id);

        const nombre = typeof req.body.name_unit === "string"
            ? req.body.name_unit.trim()
            : "";

        const descripcion = typeof req.body.descrip === "string"
            ? req.body.descrip.trim()
            : null;

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                mensaje: "El identificador de la unidad no es válido."
            });
        }

        if (!nombre) {
            return res.status(400).json({
                mensaje: "El nombre de la unidad es obligatorio."
            });
        }

        if (nombre.length > 50 || (descripcion && descripcion.length > 255)) {
            return res.status(400).json({
                mensaje: "Revisa la longitud del nombre o la descripción."
            });
        }

        const [existentes] = await pool.query(
            `SELECT id_unit FROM unit_types WHERE id_unit = ?`,
            [id]
        );

        if (!existentes.length) {
            return res.status(404).json({
                mensaje: "La unidad no existe."
            });
        }

        await pool.query(
            `UPDATE unit_types
             SET name_unit = ?, descrip = ?
             WHERE id_unit = ?`,
            [nombre, descripcion || null, id]
        );

        res.json({
            mensaje: "Unidad actualizada correctamente."
        });

    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                mensaje: "Ya existe otra unidad con ese nombre."
            });
        }

        console.error("Error al actualizar unidad:", error.message);
        res.status(500).json({
            mensaje: "No fue posible actualizar la unidad."
        });
    }
};

// PATCH /api/configuracion/unidades/:id/estado
export const cambiarEstadoUnidad = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const estado = req.body.status_unit;

        if (!Number.isInteger(id) || id <= 0 || !["AC", "IN"].includes(estado)) {
            return res.status(400).json({
                mensaje: "Los datos para cambiar el estado no son válidos."
            });
        }

        const [existentes] = await pool.query(
            `SELECT id_unit FROM unit_types WHERE id_unit = ?`,
            [id]
        );

        if (!existentes.length) {
            return res.status(404).json({
                mensaje: "La unidad no existe."
            });
        }

        await pool.query(
            `UPDATE unit_types
             SET status_unit = ?
             WHERE id_unit = ?`,
            [estado, id]
        );

        res.json({
            mensaje: estado === "AC"
                ? "Unidad activada correctamente."
                : "Unidad desactivada correctamente."
        });

    } catch (error) {
        console.error("Error al cambiar estado de unidad:", error.message);
        res.status(500).json({
            mensaje: "No fue posible cambiar el estado de la unidad."
        });
    }
};

 // =====================================================
 // MÉTODOS DE PAGO
 // =====================================================

// GET /api/configuracion/metodos-pago
export const listarMetodosPago = async (req, res) => {
    try {
        const [metodos] = await pool.query(`
            SELECT id_payment_method, name_payment, status_payment
            FROM payment_methods
            ORDER BY name_payment ASC
        `);

        res.json(metodos);

    } catch (error) {
        console.error("Error al consultar métodos de pago:", error.message);
        res.status(500).json({
            mensaje: "No fue posible consultar los métodos de pago."
        });
    }
};

// POST /api/configuracion/metodos-pago
export const crearMetodoPago = async (req, res) => {
    try {
        const nombre = typeof req.body.name_payment === "string"
            ? req.body.name_payment.trim()
            : "";

        if (!nombre) {
            return res.status(400).json({
                mensaje: "El nombre del método de pago es obligatorio."
            });
        }

        if (nombre.length > 60) {
            return res.status(400).json({
                mensaje: "El nombre no puede superar 60 caracteres."
            });
        }

        const [resultado] = await pool.query(
            `INSERT INTO payment_methods (name_payment, status_payment)
             VALUES (?, 'AC')`,
            [nombre]
        );

        res.status(201).json({
            mensaje: "Método de pago creado correctamente.",
            id_payment_method: resultado.insertId
        });

    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                mensaje: "Ya existe un método de pago con ese nombre."
            });
        }

        console.error("Error al crear método de pago:", error.message);
        res.status(500).json({
            mensaje: "No fue posible crear el método de pago."
        });
    }
};

// PUT /api/configuracion/metodos-pago/:id
export const actualizarMetodoPago = async (req, res) => {
    try {
        const id = Number(req.params.id);

        const nombre = typeof req.body.name_payment === "string"
            ? req.body.name_payment.trim()
            : "";

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                mensaje: "El identificador del método de pago no es válido."
            });
        }

        if (!nombre) {
            return res.status(400).json({
                mensaje: "El nombre del método de pago es obligatorio."
            });
        }

        if (nombre.length > 60) {
            return res.status(400).json({
                mensaje: "El nombre no puede superar 60 caracteres."
            });
        }

        const [existentes] = await pool.query(
            `SELECT id_payment_method
             FROM payment_methods
             WHERE id_payment_method = ?`,
            [id]
        );

        if (!existentes.length) {
            return res.status(404).json({
                mensaje: "El método de pago no existe."
            });
        }

        await pool.query(
            `UPDATE payment_methods
             SET name_payment = ?
             WHERE id_payment_method = ?`,
            [nombre, id]
        );

        res.json({
            mensaje: "Método de pago actualizado correctamente."
        });

    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                mensaje: "Ya existe otro método de pago con ese nombre."
            });
        }

        console.error("Error al actualizar método de pago:", error.message);
        res.status(500).json({
            mensaje: "No fue posible actualizar el método de pago."
        });
    }
};

// PATCH /api/configuracion/metodos-pago/:id/estado
export const cambiarEstadoMetodoPago = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const estado = req.body.status_payment;

        if (!Number.isInteger(id) || id <= 0 || !["AC", "IN"].includes(estado)) {
            return res.status(400).json({
                mensaje: "Los datos para cambiar el estado no son válidos."
            });
        }

        const [existentes] = await pool.query(
            `SELECT id_payment_method
             FROM payment_methods
             WHERE id_payment_method = ?`,
            [id]
        );

        if (!existentes.length) {
            return res.status(404).json({
                mensaje: "El método de pago no existe."
            });
        }

        await pool.query(
            `UPDATE payment_methods
             SET status_payment = ?
             WHERE id_payment_method = ?`,
            [estado, id]
        );

        res.json({
            mensaje: estado === "AC"
                ? "Método de pago activado correctamente."
                : "Método de pago desactivado correctamente."
        });

    } catch (error) {
        console.error("Error al cambiar estado del método de pago:", error.message);
        res.status(500).json({
            mensaje: "No fue posible cambiar el estado del método de pago."
        });
    }
};
