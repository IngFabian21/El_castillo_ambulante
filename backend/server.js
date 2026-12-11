import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import pool from "./config/database.js";

import authRoutes from "./routes/authRoutes.js";
import clientesRoutes from "./routes/clientesRoutes.js";
import inventarioRoutes from "./routes/inventarioRoutes.js";
import referenciasRoutes from "./routes/referenciasRoutes.js";
import pedidosRoutes from "./routes/pedidosRoutes.js";
import cobranzaRoutes from "./routes/cobranzaRoutes.js";
import economiaRoutes from "./routes/economiaRoutes.js";

dotenv.config();

const app = express();

// ========================================
// CONFIGURACIONES
// ========================================

app.use(cors());
app.use(express.json());

// ========================================
// RUTA PRINCIPAL
// ========================================

app.get("/", (req, res) => {
    res.json({
        mensaje: "API de webAdmEmp funcionando correctamente"
    });
});

// ========================================
// RUTAS
// ========================================

app.use("/api/auth", authRoutes);
app.use("/api/clientes", clientesRoutes);
app.use("/api/inventario", inventarioRoutes);
app.use("/api/referencias", referenciasRoutes);
app.use("/api/pedidos", pedidosRoutes);
app.use("/api/cobranza", cobranzaRoutes);
app.use("/api/economia", economiaRoutes);

// ========================================
// VERIFICAR CONEXIÓN A MYSQL
// ========================================

app.get("/api/db-test", async (req, res) => {
    try {
        const [rows] = await pool.query(
            "SELECT DATABASE() AS baseDatos"
        );

        res.json({
            estado: "Conexión exitosa",
            baseDatos: rows[0].baseDatos
        });

    } catch (error) {
        console.error("Error MySQL:", error.message);

        res.status(500).json({
            mensaje: "Error al conectar con MySQL"
        });
    }
});

// ========================================
// INICIAR SERVIDOR
// ========================================

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(
        `Servidor ejecutándose en http://localhost:${PORT}`
    );
});