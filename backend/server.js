
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

import pool from "./config/database.js";

import authRoutes from "./routes/authRoutes.js";
import inventarioRoutes from "./routes/inventarioRoutes.js";
import referenciasRoutes from "./routes/referenciasRoutes.js";
import pedidosRoutes from "./routes/pedidosRoutes.js";
import economiaRoutes from "./routes/economiaRoutes.js";
import configuracionRoutes from "./routes/configuracionRoutes.js";
import ventasRoutes from "./routes/ventasRouter.js";
import cajaRoutes from "./routes/cajaRouter.js";
import reportesRoutes from "./routes/reportesRouter.js";

dotenv.config();

const app = express();

// ========================================
// RUTAS DE CARPETAS
// ========================================

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// El frontend está un nivel por encima de backend
const frontendPath = path.resolve(__dirname, "..");

// ========================================
// CONFIGURACIONES
// ========================================

app.use(cors());
app.use(express.json());

// ========================================
// RUTA PRINCIPAL
// ========================================

app.get("/", (req, res) => {
    res.sendFile(path.join(frontendPath, "index.html"));
});

// ========================================
// RUTAS API
// ========================================

app.use("/api/auth", authRoutes);
app.use("/api/inventario", inventarioRoutes);
app.use("/api/referencias", referenciasRoutes);
app.use("/api/pedidos", pedidosRoutes);
app.use("/api/economia", economiaRoutes);
app.use("/api/configuracion", configuracionRoutes);
app.use("/api/ventas", ventasRoutes);
app.use("/api/caja", cajaRoutes);
app.use("/api/reportes", reportesRoutes);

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
// PROTEGER LA CARPETA DEL BACKEND
// ========================================

app.use("/backend", (req, res) => {
    res.sendStatus(404);
});

// ========================================
// SERVIR ARCHIVOS DEL FRONTEND
// ========================================

app.use(express.static(frontendPath, {
    index: false,
    dotfiles: "deny"
}));

// ========================================
// RUTA PARA DIRECCIONES NO ENCONTRADAS
// ========================================

app.use((req, res) => {
    res.status(404).send("Página no encontrada");
});

// ========================================
// INICIAR SERVIDOR
// ========================================

const PORT = process.env.PORT || 3000;

app.listen(PORT, "127.0.0.1", () => {
    console.log("--------------------------------");
    console.log("EL CASTILLO ESTÁ FUNCIONANDO");
    console.log(`http://localhost:${PORT}`);
    console.log("--------------------------------");
});
