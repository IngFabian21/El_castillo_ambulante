import pool from "../config/database.js";

// GET /api/zonas - Lista todas las zonas, incluidas las inactivas.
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
        res.status(500).json({ mensaje: "No fue posible consultar las zonas." });
    }
};

// POST /api/zonas - Crea una zona.
export const crearZona = async (req, res) => {
    try {
        const nombre = typeof req.body.name_zone === "string" ? req.body.name_zone.trim() : "";
        const descripcion = typeof req.body.description === "string" ? req.body.description.trim() : null;

        if (!nombre) {
            return res.status(400).json({ mensaje: "El nombre de la zona es obligatorio." });
        }
        if (nombre.length > 100) {
            return res.status(400).json({ mensaje: "El nombre no puede superar 100 caracteres." });
        }
        if (descripcion && descripcion.length > 255) {
            return res.status(400).json({ mensaje: "La descripción no puede superar 255 caracteres." });
        }

        const [resultado] = await pool.query(
            `INSERT INTO zones (name_zone, description, status_zone) VALUES (?, ?, 'AC')`,
            [nombre, descripcion || null]
        );

        res.status(201).json({
            mensaje: "Zona creada correctamente.",
            id_zone: resultado.insertId
        });
    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ mensaje: "Ya existe una zona con ese nombre." });
        }
        console.error("Error al crear zona:", error.message);
        res.status(500).json({ mensaje: "No fue posible crear la zona." });
    }
};

// PUT /api/zonas/:id - Actualiza nombre y descripción.
export const actualizarZona = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const nombre = typeof req.body.name_zone === "string" ? req.body.name_zone.trim() : "";
        const descripcion = typeof req.body.description === "string" ? req.body.description.trim() : null;

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ mensaje: "El identificador de la zona no es válido." });
        }
        if (!nombre) {
            return res.status(400).json({ mensaje: "El nombre de la zona es obligatorio." });
        }
        if (nombre.length > 100 || (descripcion && descripcion.length > 255)) {
            return res.status(400).json({ mensaje: "Revisa la longitud del nombre o la descripción." });
        }

        const [existentes] = await pool.query(
            `SELECT id_zone FROM zones WHERE id_zone = ?`,
            [id]
        );
        if (!existentes.length) {
            return res.status(404).json({ mensaje: "La zona no existe." });
        }

        await pool.query(
            `UPDATE zones SET name_zone = ?, description = ? WHERE id_zone = ?`,
            [nombre, descripcion || null, id]
        );
        res.json({ mensaje: "Zona actualizada correctamente." });
    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ mensaje: "Ya existe otra zona con ese nombre." });
        }
        console.error("Error al actualizar zona:", error.message);
        res.status(500).json({ mensaje: "No fue posible actualizar la zona." });
    }
};

// PATCH /api/zonas/:id/estado - Activa o desactiva una zona.
export const cambiarEstadoZona = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const estado = req.body.status_zone;

        if (!Number.isInteger(id) || id <= 0 || !["AC", "IN"].includes(estado)) {
            return res.status(400).json({ mensaje: "Los datos para cambiar el estado no son válidos." });
        }

        const [existentes] = await pool.query(
            `SELECT id_zone FROM zones WHERE id_zone = ?`,
            [id]
        );
        if (!existentes.length) {
            return res.status(404).json({ mensaje: "La zona no existe." });
        }
        await pool.query(
            `UPDATE zones SET status_zone = ? WHERE id_zone = ?`,
            [estado, id]
        );
        res.json({ mensaje: estado === "AC" ? "Zona activada correctamente." : "Zona desactivada correctamente." });
    } catch (error) {
        console.error("Error al cambiar estado de zona:", error.message);
        res.status(500).json({ mensaje: "No fue posible cambiar el estado de la zona." });
    }
};
