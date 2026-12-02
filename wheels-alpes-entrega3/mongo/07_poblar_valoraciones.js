// 07_poblar_valoraciones.js
// Genera reseñas (pasajero -> conductor) y calificaciones (conductor -> pasajero)
// a partir de los viajes_completados ya cargados (06b). Semilla fija: resultados repetibles.
// Correr DESPUÉS de 01, 02 y 06b. Cambia el nombre de la base si no es la tuya.
db = db.getSiblingDB("ISIS2304A08202620");

db.valoraciones.deleteMany({});

var semilla = 20261201;
function azar() {
  semilla = (semilla * 48271) % 2147483647;
  return semilla / 2147483647;
}

var comentarios = [
  "Puntual y amable.",
  "Viaje tranquilo, auto limpio.",
  "Buena conducción, llegamos a tiempo.",
  "El viaje estuvo bien, pero salió un poco tarde.",
  "Muy buena conversación, repetiría.",
  "Manejó con cuidado y respetó la ruta."
];
var respuestas = [
  "¡Gracias por tu comentario!",
  "Gracias por viajar conmigo.",
  "Con gusto, ¡hasta el próximo viaje!"
];

var docs = [];
db.viajes_completados.find().sort({ _id: 1 }).forEach(function (v) {
  // Calidad base de cada conductor (3.0 a 4.9), estable según su id
  var calidad = 3.0 + ((v.conductor.usuario_id * 7) % 20) / 10;
  var salida = new Date(v.fecha_fin.getTime() - 45 * 60000);

  v.pasajeros.forEach(function (p) {
    var fechaCreacion = new Date(v.fecha_fin.getTime() + 2 * 3600000);

    // Reseña del pasajero al conductor (70% de los casos)
    if (azar() < 0.7) {
      var punt = Math.round(calidad + (azar() - 0.5) * 2.4);
      if (punt > 5) { punt = 5; }
      if (punt < 1) { punt = 1; }

      var sorteo = azar();
      var estado = "PUBLICADA";
      if (sorteo > 0.95) { estado = "ELIMINADA"; }
      else if (sorteo > 0.88) { estado = "DESTACADA"; }

      var resena = {
        tipo: "RESENA",
        viaje: { viaje_id: v._id, localidad_origen: v.localidad_origen, fecha_viaje: salida },
        autor: { usuario_id: p.usuario_id, nombre: p.nombre },
        destinatario: { usuario_id: v.conductor.usuario_id, nombre: v.conductor.nombre, universidad: v.conductor.universidad },
        puntuacion: NumberInt(punt),
        comentario: comentarios[Math.floor(azar() * comentarios.length)],
        estado: estado,
        utilidad: NumberInt(Math.floor(azar() * 5)),
        fecha_creacion: fechaCreacion,
        version_esquema: NumberInt(1)
      };
      if (estado === "ELIMINADA") {
        resena.eliminacion = { fecha: new Date(fechaCreacion.getTime() + 86400000), por: (azar() < 0.5 ? "CONDUCTOR" : "PASAJERO") };
      } else if (azar() < 0.4) {
        resena.respuesta = { texto: respuestas[Math.floor(azar() * respuestas.length)], fecha: new Date(fechaCreacion.getTime() + 86400000) };
      }
      docs.push(resena);
    }

    // Calificación del conductor al pasajero (80% de los casos)
    if (azar() < 0.8) {
      var puntCal = Math.round(3.5 + azar() * 1.5);
      if (puntCal > 5) { puntCal = 5; }
      docs.push({
        tipo: "CALIFICACION",
        viaje: { viaje_id: v._id, localidad_origen: v.localidad_origen, fecha_viaje: salida },
        autor: { usuario_id: v.conductor.usuario_id, nombre: v.conductor.nombre },
        destinatario: { usuario_id: p.usuario_id, nombre: p.nombre },
        puntuacion: NumberInt(puntCal),
        fecha_creacion: new Date(fechaCreacion.getTime() + 600000),
        version_esquema: NumberInt(1)
      });
    }
  });
});

var r = db.valoraciones.insertMany(docs);
print("Valoraciones insertadas: " + Object.keys(r.insertedIds).length);
printjson(db.valoraciones.aggregate([{ $group: { _id: "$tipo", total: { $sum: 1 } } }]).toArray());
