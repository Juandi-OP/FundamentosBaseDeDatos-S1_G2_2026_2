-- 06_viajes_desde_oracle.sql
-- Se corre en Oracle (SQL Workshop > SQL Commands). Devuelve un documento JSON por
-- cada viaje COMPLETADO que tuvo al menos un pasajero con solicitud aceptada.
-- Así los viajes de MongoDB usan los mismos IDs que Oracle (tripId y studentId),
-- que es lo que pide el enunciado ("consistentes a través de los identificadores
-- compartidos").
--
-- Pasos: 1) correr esta consulta, 2) copiar todas las filas del resultado,
--        3) pegarlas dentro del arreglo de 06b_cargar_viajes_completados.js.
SELECT JSON_OBJECT(
         '_id'              VALUE v.tripId,
         'conductor'        VALUE JSON_OBJECT(
                                    'usuario_id'  VALUE ec.studentId,
                                    'nombre'      VALUE ec.nombre || ' ' || ec.apellido,
                                    'universidad' VALUE ec.universidad),
         'localidad_origen' VALUE l.nombre,
         'fecha_fin'        VALUE TO_CHAR(v.fechaHoraLlegada, 'YYYY-MM-DD"T"HH24:MI:SS'),
         'pasajeros'        VALUE (
             SELECT JSON_ARRAYAGG(
                      JSON_OBJECT('usuario_id' VALUE x.studentId,
                                  'nombre'     VALUE x.nombre || ' ' || x.apellido)
                      ORDER BY x.studentId)
               FROM (SELECT DISTINCT p.tripId, ep.studentId, ep.nombre, ep.apellido
                       FROM Paradas p
                       JOIN Solicitudes s  ON s.paradaID = p.paradaID AND s.estado = 'aceptada'
                       JOIN Estudiantes ep ON ep.studentId = s.studentId) x
              WHERE x.tripId = v.tripId) FORMAT JSON,
         'version_esquema'  VALUE 1) || ',' AS documento
  FROM Viajes v
  JOIN Estudiantes ec ON ec.studentId = v.conductor
  JOIN Direcciones d  ON d.direccionID = v.direccionIdOrigen
  JOIN Localidad l    ON l.localidadID = d.localidadID
 WHERE v.estado = 'completado'
   AND EXISTS (SELECT 1
                 FROM Paradas p
                 JOIN Solicitudes s ON s.paradaID = p.paradaID AND s.estado = 'aceptada'
                WHERE p.tripId = v.tripId)
 ORDER BY v.tripId;
