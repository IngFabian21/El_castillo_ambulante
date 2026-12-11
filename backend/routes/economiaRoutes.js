
import express from "express";

import {
    listarConceptos,
    crearConcepto,
    actualizarConcepto,
    listarMovimientos,
    crearMovimiento,
    obtenerEstadisticas
} from "../controllers/economiaController.js";

import { verificarToken } from "../middleware/authMiddleware.js";

const router = express.Router();

// Todas las rutas requieren autenticación.
router.use(verificarToken);

// Conceptos
router.get("/conceptos", listarConceptos);
router.post("/conceptos", crearConcepto);
router.put("/conceptos/:id", actualizarConcepto);

// Movimientos
router.get("/movimientos", listarMovimientos);
router.post("/movimientos", crearMovimiento);

// Estadísticas
router.get("/estadisticas", obtenerEstadisticas);

export default router;
