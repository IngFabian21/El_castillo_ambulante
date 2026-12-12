
import express from "express";
import { verificarToken } from "../middleware/authMiddleware.js";

import {
    reporteVentas,
    reporteGanancias,
    reporteInventario,
    reporteMovimientosInventario,
    reporteEconomia,
    reporteCaja,
    reporteMovimientosCaja
} from "../controllers/reportesController.js";

const router = express.Router();

router.use(verificarToken);

// Consultas de reportes
router.get("/ventas", reporteVentas);
router.get("/ganancias", reporteGanancias);
router.get("/inventario", reporteInventario);
router.get("/movimientos-inventario", reporteMovimientosInventario);
router.get("/economia", reporteEconomia);
router.get("/caja", reporteCaja);
router.get("/movimientos-caja", reporteMovimientosCaja);

export default router;
