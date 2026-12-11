import pool from "../config/database.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

export const login = async (req, res) => {

    try {

        const { name_user, password } = req.body;

        // Validar datos recibidos
        if (!name_user || !password) {
            return res.status(400).json({
                mensaje: "Debes ingresar usuario y contraseña"
            });
        }

        // Buscar usuario en la base de datos
        const [users] = await pool.query(
            `SELECT id, name_user, name_, pass
             FROM USERS
             WHERE name_user = ?
             LIMIT 1`,
            [name_user]
        );

        if (users.length === 0) {
            return res.status(401).json({
                mensaje: "Usuario o contraseña incorrectos"
            });
        }

        const user = users[0];

        // Verificar contraseña
        const passwordValid = await bcrypt.compare(
            password,
            user.pass
        );

        if (!passwordValid) {
            return res.status(401).json({
                mensaje: "Usuario o contraseña incorrectos"
            });
        }

        // Generar token
        const token = jwt.sign(
            {
                id: user.id,
                name_user: user.name_user
            },
            process.env.JWT_SECRET,
            {
                expiresIn: process.env.JWT_EXPIRES_IN || "8h"
            }
        );

        // Responder sin exponer el hash
        return res.status(200).json({
            mensaje: "Inicio de sesión exitoso",
            token,
            usuario: {
                id: user.id,
                nombreUsuario: user.name_user,
                nombre: user.name_
            }
        });

    } catch (error) {

        console.error("Error en login:", error);

        return res.status(500).json({
            mensaje: "Error interno al iniciar sesión"
        });
    }
};

export const cambiarContrasena = async (req, res) => {
    try {
        const { contrasenaActual, nuevaContrasena } = req.body;

        // Validar que se reciban los datos
        if (!contrasenaActual || !nuevaContrasena) {
            return res.status(400).json({
                mensaje: "Debes completar todos los campos"
            });
        }

        // Validar longitud mínima
        if (nuevaContrasena.length < 6) {
            return res.status(400).json({
                mensaje: "La nueva contraseña debe tener al menos 6 caracteres"
            });
        }

        // Consultar la contraseña actual del usuario autenticado
        const [usuarios] = await pool.query(
            "SELECT id, pass FROM USERS WHERE id = ? LIMIT 1",
            [req.usuario.id]
        );

        if (usuarios.length === 0) {
            return res.status(404).json({
                mensaje: "No se encontró el usuario"
            });
        }

        const usuario = usuarios[0];

        // Verificar contraseña actual
        const contrasenaValida = await bcrypt.compare(
            contrasenaActual,
            usuario.pass
        );

        if (!contrasenaValida) {
            return res.status(401).json({
                mensaje: "La contraseña actual es incorrecta"
            });
        }

        // Evitar que la nueva contraseña sea igual a la anterior
        const mismaContrasena = await bcrypt.compare(
            nuevaContrasena,
            usuario.pass
        );

        if (mismaContrasena) {
            return res.status(400).json({
                mensaje: "La nueva contraseña debe ser diferente a la actual"
            });
        }

        // Cifrar la nueva contraseña
        const nuevoHash = await bcrypt.hash(nuevaContrasena, 12);

        // Actualizar contraseña
        await pool.query(
            "UPDATE USERS SET pass = ? WHERE id = ?",
            [nuevoHash, usuario.id]
        );

        return res.json({
            mensaje: "Contraseña actualizada correctamente"
        });

    } catch (error) {
        console.error("Error al cambiar contraseña:", error.message);

        return res.status(500).json({
            mensaje: "Ocurrió un error al actualizar la contraseña"
        });
    }
};