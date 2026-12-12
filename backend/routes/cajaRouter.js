
import express from "express";

import {
    consultarCaja,
    abrirCaja,
    registrarMovimientoCaja,
    cerrarCaja,
    listarHistorialCaja
} from "../controllers/cajaController.js";

import { verificarToken } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(verificarToken);

router.get("/", consultarCaja);

router.get("/historial", listarHistorialCaja);

router.post("/abrir", abrirCaja);

router.post("/movimientos", registrarMovimientoCaja);

router.post("/cerrar", cerrarCaja);

export default router;
