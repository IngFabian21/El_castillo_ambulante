USE db_softemp;

-- Desactivar temporalmente las restricciones de relaciones
SET FOREIGN_KEY_CHECKS = 0;

-- ==========================================
-- 1. ELIMINAR TODOS LOS REGISTROS
-- ==========================================

DELETE FROM payment_allocations;
DELETE FROM collection_payments;
DELETE FROM collections;

DELETE FROM details;
DELETE FROM t_orders;

DELETE FROM accountings;
DELETE FROM concept_details;

DELETE FROM inventory_months;
DELETE FROM inventorys;
DELETE FROM products;
DELETE FROM unit_types;

DELETE FROM referencess;
DELETE FROM clients;

-- ==========================================
-- 2. REINICIAR LOS CONTADORES AUTO_INCREMENT
-- ==========================================

ALTER TABLE payment_allocations AUTO_INCREMENT = 1;
ALTER TABLE collection_payments AUTO_INCREMENT = 1;
ALTER TABLE collections AUTO_INCREMENT = 1;

ALTER TABLE details AUTO_INCREMENT = 1;
ALTER TABLE t_orders AUTO_INCREMENT = 1;

ALTER TABLE accountings AUTO_INCREMENT = 1;
ALTER TABLE concept_details AUTO_INCREMENT = 1;

ALTER TABLE inventory_months AUTO_INCREMENT = 1;
ALTER TABLE inventorys AUTO_INCREMENT = 1;
ALTER TABLE products AUTO_INCREMENT = 1;
ALTER TABLE unit_types AUTO_INCREMENT = 1;

ALTER TABLE referencess AUTO_INCREMENT = 1;
ALTER TABLE clients AUTO_INCREMENT = 1;

-- ==========================================
-- 3. RESTABLECER LAS RELACIONES
-- ==========================================

SET FOREIGN_KEY_CHECKS = 1;