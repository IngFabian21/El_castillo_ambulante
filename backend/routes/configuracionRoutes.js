
import express from "express";

import {
    listarZonas,
    crearZona,
    actualizarZona,
    cambiarEstadoZona,
    listarUnidades,
    crearUnidad,
    actualizarUnidad,
    cambiarEstadoUnidad,
    listarMetodosPago,
    crearMetodoPago,
    actualizarMetodoPago,
    cambiarEstadoMetodoPago
} from "../controllers/configuracionController.js";

import { verificarToken } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(verificarToken);

// ZONAS
router.get("/zonas", listarZonas);
router.post("/zonas", crearZona);
router.put("/zonas/:id", actualizarZona);
router.patch("/zonas/:id/estado", cambiarEstadoZona);
// UNIDADES DE MEDIDA
router.get("/unidades", listarUnidades);
router.post("/unidades", crearUnidad);
router.put("/unidades/:id", actualizarUnidad);
router.patch("/unidades/:id/estado", cambiarEstadoUnidad);
// MÉTODOS DE PAGO
router.get("/metodos-pago", listarMetodosPago);
router.post("/metodos-pago", crearMetodoPago);
router.put("/metodos-pago/:id", actualizarMetodoPago);
router.patch("/metodos-pago/:id/estado", cambiarEstadoMetodoPago);

export default router;
