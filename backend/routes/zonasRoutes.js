import express from "express";
import {
    listarZonas,
    crearZona,
    actualizarZona,
    cambiarEstadoZona
} from "../controllers/zonasController.js";
import { verificarToken } from "../middleware/authMiddleware.js";

const router = express.Router();
router.use(verificarToken);
router.get("/", listarZonas);
router.post("/", crearZona);
router.put("/:id", actualizarZona);
router.patch("/:id/estado", cambiarEstadoZona);

export default router;
