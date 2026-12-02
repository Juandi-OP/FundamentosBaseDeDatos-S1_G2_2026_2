// 01_crear_colecciones.js esta escrito con mi base de datos si la quieres usar tu Mapa tienes que poner la tuya en esta primera linea de aca 
// Se selecciona la base de datos del módulo de reseñas
var bd = db.getSiblingDB("ISIS2304A08202620");

// Se crean las dos colecciones principales
bd.createCollection("valoraciones");
bd.createCollection("viajes_completados");

// Unicidad: impone la regla de RF1 y RF6 (una valoración por viaje, autor y destinatario)
bd.valoraciones.createIndex(
  { "viaje.viaje_id": 1, "autor.usuario_id": 1, "destinatario.usuario_id": 1, "tipo": 1 },
  { unique: true, name: "uq_valoracion_por_viaje" }
);

// RF4 y RF9: reseñas recibidas por un conductor, ordenadas por fecha
bd.valoraciones.createIndex(
  { "destinatario.usuario_id": 1, "tipo": 1, "estado": 1, "fecha_creacion": -1 },
  { name: "ix_recibidas_por_destinatario" }
);

// RF5: valoraciones escritas por un usuario
bd.valoraciones.createIndex(
  { "autor.usuario_id": 1, "tipo": 1, "fecha_creacion": -1 },
  { name: "ix_escritas_por_autor" }
);

// RFC3: comparativo por universidad
bd.valoraciones.createIndex(
  { "destinatario.universidad": 1, "tipo": 1 },
  { name: "ix_universidad" }
);

// RFC1 y RFC3: viajes completados por conductor, zona y fecha
bd.viajes_completados.createIndex({ "conductor.usuario_id": 1, "fecha_fin": 1 }, { name: "ix_viajes_conductor" });
bd.viajes_completados.createIndex({ "localidad_origen": 1, "fecha_fin": 1 }, { name: "ix_viajes_zona" });

// RF1 y RF6: validar la participación de un pasajero en un viaje
bd.viajes_completados.createIndex({ "pasajeros.usuario_id": 1 }, { name: "ix_viajes_pasajero" });




//// Pegar esto en consola despues de crear los indices y colecciones 

db = db.getSiblingDB("ISIS2304A08202620");
printjson({
  colecciones: db.getCollectionNames(),
  indices_valoraciones: db.valoraciones.getIndexes().length,
  indices_viajes_completados: db.viajes_completados.getIndexes().length
})




