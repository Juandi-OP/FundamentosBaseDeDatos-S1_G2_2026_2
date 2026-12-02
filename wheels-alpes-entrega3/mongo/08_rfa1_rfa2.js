// 08_rfa1_rfa2.js: consultas de analítica RFA1 y RFA2 (un solo $facet cada una).
// Cambia el nombre de la base si no es la tuya.

// ---------------------------------------------------------------------------
// RFA1 - Tablero de reputación del conductor
db = db.getSiblingDB("ISIS2304A08202620");

// Parámetros
var conductorId = 1;                                    // studentId del conductor en Oracle
var desde = new Date("2026-01-01T00:00:00Z");
var hasta = new Date("2027-01-01T00:00:00Z");           // límite superior excluido
var visibles = ["PUBLICADA", "DESTACADA"];

var pipelineRFA1 = [
  { $match: { tipo: "RESENA", "destinatario.usuario_id": conductorId,
              fecha_creacion: { $gte: desde, $lt: hasta } } },
  { $facet: {
      // Indicadores sobre las reseñas visibles en el perfil público
      general: [
        { $match: { estado: { $in: visibles } } },
        { $group: { _id: null,
                    promedio: { $avg: "$puntuacion" },
                    total: { $sum: 1 },
                    con_respuesta: { $sum: { $cond: [ { $eq: [ { $type: "$respuesta" }, "object" ] }, 1, 0 ] } } } }
      ],
      eliminadas: [
        { $match: { estado: "ELIMINADA" } },
        { $count: "total" }
      ],
      evolucion: [
        { $match: { estado: { $in: visibles } } },
        { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$fecha_creacion", timezone: "America/Bogota" } },
                    promedio: { $avg: "$puntuacion" }, total: { $sum: 1 } } },
        { $sort: { _id: 1 } },
        { $project: { _id: 0, mes: "$_id", promedio: { $round: ["$promedio", 2] }, total: 1 } }
      ]
  } },
  { $project: {
      promedio_general: { $round: [ { $ifNull: [ { $arrayElemAt: ["$general.promedio", 0] }, 0 ] }, 2 ] },
      total_resenas: { $ifNull: [ { $arrayElemAt: ["$general.total", 0] }, 0 ] },
      pct_respondidas: {
        $cond: [
          { $gt: [ { $ifNull: [ { $arrayElemAt: ["$general.total", 0] }, 0 ] }, 0 ] },
          { $round: [ { $multiply: [ { $divide: [ { $arrayElemAt: ["$general.con_respuesta", 0] }, { $arrayElemAt: ["$general.total", 0] } ] }, 100 ] }, 1 ] },
          0
        ]
      },
      resenas_eliminadas: { $ifNull: [ { $arrayElemAt: ["$eliminadas.total", 0] }, 0 ] },
      evolucion: 1
  } }
];

printjson(db.valoraciones.aggregate(pipelineRFA1).toArray());


// ---------------------------------------------------------------------------
// RFA2 - Tablero de reputación del pasajero
db = db.getSiblingDB("ISIS2304A08202620");

// Parámetros
var pasajeroId = 100;                                   // studentId del pasajero en Oracle
var desde = new Date("2026-01-01T00:00:00Z");
var hasta = new Date("2027-01-01T00:00:00Z");

var pipelineRFA2 = [
  // Reseñas que escribió el pasajero + calificaciones que recibió de los conductores
  { $match: { fecha_creacion: { $gte: desde, $lt: hasta },
              $or: [ { tipo: "RESENA", "autor.usuario_id": pasajeroId },
                     { tipo: "CALIFICACION", "destinatario.usuario_id": pasajeroId } ] } },
  { $facet: {
      escritas: [
        { $match: { tipo: "RESENA" } },
        { $group: { _id: null,
                    total: { $sum: 1 },
                    promedio_dado: { $avg: "$puntuacion" },
                    con_respuesta: { $sum: { $cond: [ { $eq: [ { $type: "$respuesta" }, "object" ] }, 1, 0 ] } } } }
      ],
      recibidas: [
        { $match: { tipo: "CALIFICACION" } },
        { $group: { _id: null, total: { $sum: 1 }, promedio_recibido: { $avg: "$puntuacion" } } }
      ]
  } },
  { $project: {
      resenas_escritas: { $ifNull: [ { $arrayElemAt: ["$escritas.total", 0] }, 0 ] },
      promedio_dado: { $round: [ { $ifNull: [ { $arrayElemAt: ["$escritas.promedio_dado", 0] }, 0 ] }, 2 ] },
      resenas_con_respuesta: { $ifNull: [ { $arrayElemAt: ["$escritas.con_respuesta", 0] }, 0 ] },
      calificaciones_recibidas: { $ifNull: [ { $arrayElemAt: ["$recibidas.total", 0] }, 0 ] },
      promedio_recibido: { $round: [ { $ifNull: [ { $arrayElemAt: ["$recibidas.promedio_recibido", 0] }, 0 ] }, 2 ] }
  } }
];

printjson(db.valoraciones.aggregate(pipelineRFA2).toArray());
