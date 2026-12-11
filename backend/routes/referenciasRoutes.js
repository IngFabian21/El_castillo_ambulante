
import express from "express";

import {
    listarReferencias,
    obtenerReferencia,
    crearReferencia,
    actualizarReferencia
} from "../controllers/referenciasController.js";

import { verificarToken } from "../middleware/authMiddleware.js";

const router = express.Router();

// Todas las rutas requieren una sesión autenticada.
router.use(verificarToken);

router.get("/", listarReferencias);
router.get("/:id", obtenerReferencia);
router.post("/", crearReferencia);
router.put("/:id", actualizarReferencia);

export default router;
