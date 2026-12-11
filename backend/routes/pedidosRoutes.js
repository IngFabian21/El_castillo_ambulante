import express from "express";

import {
    listarPedidos,
    obtenerPedido,
    crearPedido,
    actualizarPedido,
    eliminarPedido
} from "../controllers/pedidosController.js";

import { verificarToken } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(verificarToken);

router.get("/", listarPedidos);
router.get("/:id", obtenerPedido);
router.post("/", crearPedido);
router.put("/:id", actualizarPedido);
router.delete("/:id", eliminarPedido);

export default router;