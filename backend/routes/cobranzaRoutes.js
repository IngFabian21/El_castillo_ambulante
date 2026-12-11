
import express from "express";

import {
    listarDeudas,
    listarFacturas,
    listarAbonosCliente,
    registrarAbono
} from "../controllers/cobranzaController.js";

import { verificarToken } from "../middleware/authMiddleware.js";

const router = express.Router();

// Todas las rutas requieren autenticación.
router.use(verificarToken);

// Consultar deudas.
router.get("/", listarDeudas);

// Consultar facturas.
router.get("/facturas", listarFacturas);

// Consultar historial de abonos de un cliente.
router.get("/abonos/:idCliente", listarAbonosCliente);

// Registrar un abono.
router.post("/abonos", registrarAbono);

export default router;
