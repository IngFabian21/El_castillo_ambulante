
import express from "express";

import {
    listarUnidades,
    listarProductos,
    listarInsumos,
    listarMovimientos,
    crearProducto,
    actualizarProducto,
    crearInsumo,
    actualizarInsumo,
    cambiarEstadoProducto,
    cambiarEstadoInsumo,
    crearMovimiento
} from "../controllers/inventarioController.js";

import { verificarToken } from "../middleware/authMiddleware.js";

const router = express.Router();

// Todas las rutas requieren autenticación.
router.use(verificarToken);

// =====================================================
// CONSULTAS
// =====================================================

router.get("/unidades", listarUnidades);
router.get("/productos", listarProductos);
router.get("/insumos", listarInsumos);
router.get("/movimientos", listarMovimientos);

// =====================================================
// PRODUCTOS PARA LA VENTA
// =====================================================

router.post("/productos", crearProducto);
router.put("/productos/:id", actualizarProducto);
router.patch("/productos/:id/estado", cambiarEstadoProducto);

// =====================================================
// INSUMOS
// =====================================================

router.post("/insumos", crearInsumo);
router.put("/insumos/:id", actualizarInsumo);
router.patch("/insumos/:id/estado", cambiarEstadoInsumo);

// =====================================================
// MOVIMIENTOS
// =====================================================

router.post("/movimientos", crearMovimiento);

export default router;
