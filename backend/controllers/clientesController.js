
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

// Limpia textos y convierte los valores vacíos en null.
function limpiarTexto(valor) {
    if (valor === undefined || valor === null) {
        return null;
    }

    const texto = String(valor).trim();

    return texto === "" ? null : texto;
}

// Valida los datos recibidos para crear o actualizar un cliente.
function validarDatosCliente(body, incluirEstado = false) {
    const nombre = limpiarTexto(body.name_ctl);
    const celular = limpiarTexto(body.phone);
    const direccion = limpiarTexto(body.address_ctl);

    if (!nombre) {
        return {
            error: "El nombre del cliente es obligatorio."
        };
    }

    if (nombre.length > 120) {
        return {
            error: "El nombre no puede superar los 120 caracteres."
        };
    }

    if (celular && celular.length > 20) {
        return {
            error: "El celular no puede superar los 20 caracteres."
        };
    }

    if (direccion && direccion.length > 200) {
        return {
            error: "La dirección no puede superar los 200 caracteres."
        };
    }

    const datos = {
        name_ctl: nombre,
        phone: celular,
        address_ctl: direccion
    };

    if (incluirEstado) {
        const estado = limpiarTexto(body.status_ctl);

        if (!["AC", "IN"].includes(estado)) {
            return {
                error: "El estado debe ser AC o IN."
            };
        }

        datos.status_ctl = estado;
    }

    return { datos };
}

/* =====================================================
   LISTAR CLIENTES
   GET /api/clientes
===================================================== */

export async function listarClientes(req, res) {
    try {
        const [clientes] = await pool.query(`
            SELECT id, name_ctl, phone, address_ctl, status_ctl
            FROM clients
            ORDER BY name_ctl ASC
        `);

        return res.json(clientes);

    } catch (error) {
        console.error("Error al listar clientes:", error.message);

        return res.status(500).json({
            mensaje: "Error al consultar los clientes."
        });
    }
}

/* =====================================================
   CONSULTAR UN CLIENTE
   GET /api/clientes/:id
===================================================== */

export async function obtenerCliente(req, res) {
    try {
        const id = obtenerIdValido(req.params.id);

        if (!id) {
            return res.status(400).json({
                mensaje: "El ID del cliente no es válido."
            });
        }

        const [clientes] = await pool.query(
            `SELECT id, name_ctl, phone, address_ctl, status_ctl
             FROM clients
             WHERE id = ?`,
            [id]
        );

        if (clientes.length === 0) {
            return res.status(404).json({
                mensaje: "No se encontró el cliente."
            });
        }

        return res.json(clientes[0]);

    } catch (error) {
        console.error("Error al consultar cliente:", error.message);

        return res.status(500).json({
            mensaje: "Error al consultar el cliente."
        });
    }
}

/* =====================================================
   REGISTRAR CLIENTE
   POST /api/clientes
===================================================== */

export async function crearCliente(req, res) {
    try {
        const validacion = validarDatosCliente(req.body);

        if (validacion.error) {
            return res.status(400).json({
                mensaje: validacion.error
            });
        }

        const { name_ctl, phone, address_ctl } = validacion.datos;

        const [resultado] = await pool.query(
            `INSERT INTO clients (name_ctl, phone, address_ctl)
             VALUES (?, ?, ?)`,
            [name_ctl, phone, address_ctl]
        );

        return res.status(201).json({
            mensaje: "Cliente registrado correctamente.",
            cliente: {
                id: resultado.insertId,
                name_ctl,
                phone,
                address_ctl,
                status_ctl: "AC"
            }
        });

    } catch (error) {
        console.error("Error al crear cliente:", error.message);

        return res.status(500).json({
            mensaje: "Error al registrar el cliente."
        });
    }
}

/* =====================================================
   ACTUALIZAR CLIENTE
   PUT /api/clientes/:id
===================================================== */

export async function actualizarCliente(req, res) {
    try {
        const id = obtenerIdValido(req.params.id);

        if (!id) {
            return res.status(400).json({
                mensaje: "El ID del cliente no es válido."
            });
        }

        const validacion = validarDatosCliente(req.body, true);

        if (validacion.error) {
            return res.status(400).json({
                mensaje: validacion.error
            });
        }

        const {
            name_ctl,
            phone,
            address_ctl,
            status_ctl
        } = validacion.datos;

        const [resultado] = await pool.query(
            `UPDATE clients
             SET name_ctl = ?,
                 phone = ?,
                 address_ctl = ?,
                 status_ctl = ?
             WHERE id = ?`,
            [name_ctl, phone, address_ctl, status_ctl, id]
        );

        // affectedRows puede ser 0 si los datos enviados
        // son iguales a los que ya tenía el cliente.
        if (resultado.affectedRows === 0) {
            const [clientes] = await pool.query(
                "SELECT id FROM clients WHERE id = ?",
                [id]
            );

            if (clientes.length === 0) {
                return res.status(404).json({
                    mensaje: "No se encontró el cliente."
                });
            }
        }

        return res.json({
            mensaje: "Cliente actualizado correctamente."
        });

    } catch (error) {
        console.error("Error al actualizar cliente:", error.message);

        return res.status(500).json({
            mensaje: "Error al actualizar el cliente."
        });
    }
}

/* =====================================================
   CAMBIAR ESTADO DEL CLIENTE
   PATCH /api/clientes/:id/estado
===================================================== */

export async function cambiarEstadoCliente(req, res) {
    try {
        const id = obtenerIdValido(req.params.id);
        const estado = limpiarTexto(req.body.status_ctl);

        if (!id) {
            return res.status(400).json({
                mensaje: "El ID del cliente no es válido."
            });
        }

        if (!["AC", "IN"].includes(estado)) {
            return res.status(400).json({
                mensaje: "El estado debe ser AC o IN."
            });
        }

        const [resultado] = await pool.query(
            `UPDATE clients
             SET status_ctl = ?
             WHERE id = ?`,
            [estado, id]
        );

        if (resultado.affectedRows === 0) {
            const [clientes] = await pool.query(
                "SELECT id FROM clients WHERE id = ?",
                [id]
            );

            if (clientes.length === 0) {
                return res.status(404).json({
                    mensaje: "No se encontró el cliente."
                });
            }
        }

        return res.json({
            mensaje: estado === "AC"
                ? "Cliente activado correctamente."
                : "Cliente desactivado correctamente."
        });

    } catch (error) {
        console.error("Error al cambiar estado:", error.message);

        return res.status(500).json({
            mensaje: "Error al cambiar el estado del cliente."
        });
    }
}
