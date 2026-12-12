
import express from "express";

import {
    listarVentas,
    crearVenta
} from "../controllers/ventasController.js";

import { verificarToken } from "../middleware/authMiddleware.js";

const router = express.Router();

// Todas las rutas requieren autenticación.
router.use(verificarToken);

// Consultar ventas y sus detalles.
router.get("/", listarVentas);

// Registrar venta y descontar inventario.
router.post("/", crearVenta);

export default router;
