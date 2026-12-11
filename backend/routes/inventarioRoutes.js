
import express from "express";

import {
    listarUnidades,
    listarProductos,
    listarMovimientos,
    crearProducto,
    crearMovimiento
} from "../controllers/inventarioController.js";

import { verificarToken } from "../middleware/authMiddleware.js";

const router = express.Router();

// Todas las rutas requieren autenticación.
router.use(verificarToken);

router.get("/unidades", listarUnidades);
router.get("/productos", listarProductos);
router.get("/movimientos", listarMovimientos);

router.post("/productos", crearProducto);
router.post("/movimientos", crearMovimiento);

export default router;
