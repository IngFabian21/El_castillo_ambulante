
import dotenv from "dotenv";
import bcrypt from "bcrypt";
import readline from "node:readline/promises";
import { stdin, stdout } from "node:process";
import pool from "../config/database.js";

dotenv.config();

const rl = readline.createInterface({
    input: stdin,
    output: stdout
});

async function createAdmin() {

    try {
        console.log("\n=== CREAR USUARIO ADMINISTRADOR ===\n");

        const name_user = (
            await rl.question("Nombre de usuario: ")
        ).trim();

        const name_ = (
            await rl.question("Nombre completo: ")
        ).trim();

        const password = await rl.question("Contraseña: ");

        if (!name_user || !name_ || !password) {
            throw new Error("Todos los campos son obligatorios");
        }

        if (password.length < 10) {
            throw new Error(
                "La contraseña debe tener al menos 10 caracteres"
            );
        }

        // Verificar que el usuario no exista
        const [existingUsers] = await pool.query(
            "SELECT id FROM USERS WHERE name_user = ?",
            [name_user]
        );

        if (existingUsers.length > 0) {
            throw new Error("Ese nombre de usuario ya existe");
        }

        // Generar hash de la contraseña
        const passwordHash = await bcrypt.hash(password, 12);

        // Registrar usuario
        const [result] = await pool.query(
            `INSERT INTO USERS (name_user, name_, pass)
             VALUES (?, ?, ?)`,
            [name_user, name_, passwordHash]
        );

        console.log("\nAdministrador creado correctamente.");
        console.log("ID asignado:", result.insertId);
        console.log("Usuario:", name_user);

    } catch (error) {

        console.error("\nError:", error.message);

    } finally {

        rl.close();
        await pool.end();

    }
}

createAdmin();
