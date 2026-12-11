
import express from "express";

import {
    listarClientes,
    obtenerCliente,
    crearCliente,
    actualizarCliente,
    cambiarEstadoCliente
} from "../controllers/clientesController.js";

import { verificarToken } from "../middleware/authMiddleware.js";

const router = express.Router();

// Todas las rutas requieren una sesión autenticada.
router.use(verificarToken);

router.get("/", listarClientes);
router.get("/:id", obtenerCliente);
router.post("/", crearCliente);
router.put("/:id", actualizarCliente);
router.patch("/:id/estado", cambiarEstadoCliente);

export default router;
