
USE db_elcastillo;

-- IMPORTANTE: realiza una copia de seguridad antes de ejecutar.

SET FOREIGN_KEY_CHECKS = 0;

DROP PROCEDURE IF EXISTS reiniciar_datos;

DELIMITER $$

CREATE PROCEDURE reiniciar_datos()
BEGIN
    DECLARE terminado INT DEFAULT 0;
    DECLARE nombre_tabla VARCHAR(255);

    DECLARE tablas CURSOR FOR
        SELECT TABLE_NAME
        FROM INFORMATION_SCHEMA.TABLES
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_TYPE = 'BASE TABLE'
          AND TABLE_NAME NOT IN (
              'users',
              'payment_methods',
              'zones',
              'unit_types'
          );

    DECLARE CONTINUE HANDLER FOR NOT FOUND
        SET terminado = 1;

    OPEN tablas;

    bucle: LOOP
        FETCH tablas INTO nombre_tabla;

        IF terminado = 1 THEN
            LEAVE bucle;
        END IF;

        SET @sql = CONCAT(
            'TRUNCATE TABLE `',
            REPLACE(nombre_tabla, '`', '``'),
            '`'
        );

        PREPARE consulta FROM @sql;
        EXECUTE consulta;
        DEALLOCATE PREPARE consulta;

    END LOOP;

    CLOSE tablas;
END$$

DELIMITER ;

CALL reiniciar_datos();

DROP PROCEDURE IF EXISTS reiniciar_datos;

SET FOREIGN_KEY_CHECKS = 1;
