import express from "express";
import {login,cambiarContrasena} from "../controllers/authController.js";
import { verificarToken } from "../middleware/authMiddleware.js";

const router = express.Router();

// Inicio de sesión
router.post("/login", login);

// Verificar sesión
router.get("/verify", verificarToken, (req, res) => {

    res.json({
        autenticado: true,
        usuario: req.usuario
    });

});

//Cambio de contraseña
router.put("/change-password", verificarToken, cambiarContrasena);

export default router;