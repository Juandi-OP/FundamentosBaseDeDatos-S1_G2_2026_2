// 03_pruebas_validacion.js
// Escenario de prueba 1: insertar documentos que no cumplen el esquema (RF1 y RF2)
db = db.getSiblingDB("ISIS2304A08202620");

// PASO 2. Inserción VÁLIDA (debe funcionar; deja el documento que usa la prueba de RF2)
db.valoraciones.insertOne({
  tipo: "RESENA",
  viaje: { viaje_id: "V-TEST", localidad_origen: "Usaquén", fecha_viaje: new Date() },
  autor: { usuario_id: 1050234, nombre: "Laura Gómez" },
  destinatario: { usuario_id: 1020007, nombre: "Andrés Ruiz", universidad: "Universidad de los Andes" },
  puntuacion: NumberInt(5),
  comentario: "Puntual y amable.",
  estado: "PUBLICADA",
  utilidad: NumberInt(0),
  fecha_creacion: new Date(),
  version_esquema: NumberInt(1)
});

// PASO 3. RF1: crear reseña INVÁLIDA (puntuación 9 y sin comentario) -> debe fallar
try {
  db.valoraciones.insertOne({
    tipo: "RESENA",
    viaje: { viaje_id: "V-TEST2", localidad_origen: "Suba", fecha_viaje: new Date() },
    autor: { usuario_id: 1, nombre: "Prueba" },
    destinatario: { usuario_id: 2, nombre: "Prueba 2" },
    puntuacion: NumberInt(9),
    estado: "PUBLICADA",
    utilidad: NumberInt(0),
    fecha_creacion: new Date(),
    version_esquema: NumberInt(1)
  });
  print("ERROR: el documento inválido fue aceptado");
} catch (e) {
  print("RF1 rechazado como se esperaba: " + e.message);
}

// PASO 4. RF2: editar con puntuación INVÁLIDA -> debe fallar
try {
  db.valoraciones.updateOne(
    { "viaje.viaje_id": "V-TEST", tipo: "RESENA" },
    { $set: { puntuacion: NumberInt(7) } }
  );
  print("ERROR: la edición inválida fue aceptada");
} catch (e) {
  print("RF2 rechazado como se esperaba: " + e.message);
}

// PASO 4b. RF2 (lectura literal): insertar con estado inexistente -> debe fallar
try {
  db.valoraciones.insertOne({
    tipo: "RESENA",
    viaje: { viaje_id: "V-TEST3", localidad_origen: "Suba", fecha_viaje: new Date() },
    autor: { usuario_id: 1, nombre: "Prueba" },
    destinatario: { usuario_id: 2, nombre: "Prueba 2" },
    puntuacion: NumberInt(4),
    comentario: "Texto válido",
    estado: "BORRADA",
    utilidad: NumberInt(0),
    fecha_creacion: new Date(),
    version_esquema: NumberInt(1)
  });
  print("ERROR: el documento con estado inválido fue aceptado");
} catch (e) {
  print("RF2 (estado inválido) rechazado como se esperaba: " + e.message);
}

// PASO 5. Índice único: repetir la reseña del paso 2 -> debe fallar con E11000
try {
  db.valoraciones.insertOne({
    tipo: "RESENA",
    viaje: { viaje_id: "V-TEST", localidad_origen: "Usaquén", fecha_viaje: new Date() },
    autor: { usuario_id: 1050234, nombre: "Laura Gómez" },
    destinatario: { usuario_id: 1020007, nombre: "Andrés Ruiz", universidad: "Universidad de los Andes" },
    puntuacion: NumberInt(5),
    comentario: "Duplicada.",
    estado: "PUBLICADA",
    utilidad: NumberInt(0),
    fecha_creacion: new Date(),
    version_esquema: NumberInt(1)
  });
  print("ERROR: la reseña duplicada fue aceptada");
} catch (e) {
  print("Duplicado rechazado como se esperaba: " + e.message);
}

// PASO 6. Limpieza del documento de prueba
db.valoraciones.deleteOne({ "viaje.viaje_id": "V-TEST" });



db = db.getSiblingDB("ISIS2304A08202620");
db.getCollectionNames()
db.valoraciones.getIndexes().length
db.viajes_completados.getIndexes().length
db.getCollectionInfos({ name: "viajes_completados" })[0].options.validationLevel



db.valoraciones.insertOne({
  tipo: "RESENA",
  viaje: { viaje_id: "V-TEST", localidad_origen: "Usaquén", fecha_viaje: new Date() },
  autor: { usuario_id: 1050234, nombre: "Laura Gómez" },
  destinatario: { usuario_id: 1020007, nombre: "Andrés Ruiz", universidad: "Universidad de los Andes" },
  puntuacion: NumberInt(5),
  comentario: "Puntual y amable.",
  estado: "PUBLICADA",
  utilidad: NumberInt(0),
  fecha_creacion: new Date(),
  version_esquema: NumberInt(1)
})
// Insertar una reseña válida (debe funcionar) debe decir algo como acknoledged true 



db.valoraciones.insertOne({
  tipo: "RESENA",
  viaje: { viaje_id: "V-TEST2", localidad_origen: "Suba", fecha_viaje: new Date() },
  autor: { usuario_id: 1, nombre: "Prueba" },
  destinatario: { usuario_id: 2, nombre: "Prueba 2" },
  puntuacion: NumberInt(9),
  estado: "PUBLICADA",
  utilidad: NumberInt(0),
  fecha_creacion: new Date(),
  version_esquema: NumberInt(1)
})




///. Escenario de prueba, RF1 (debe FALLAR: puntuación 9 y sin comentario)






db.valoraciones.updateOne(
  { "viaje.viaje_id": "V-TEST", tipo: "RESENA" },
  { $set: { puntuacion: NumberInt(7) } }
)

///Esperado: Document failed validation.