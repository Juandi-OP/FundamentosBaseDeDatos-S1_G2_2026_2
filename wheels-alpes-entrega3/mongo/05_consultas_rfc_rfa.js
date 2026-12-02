// RFC1 - Top 10 conductores por calificación promedio en un período
db = db.getSiblingDB("ISIS2304A08202620");

// Parámetros de la consulta
var desde = new Date("2026-01-01T00:00:00Z");
var hasta = new Date("2026-12-31T23:59:59Z");
var zona = null;                       // null = todas las zonas; o por ejemplo "Usaquén"

// Solo cuentan reseñas visibles en el perfil público (RF3: las eliminadas se retiran)
var filtroResenas = {
  tipo: "RESENA",
  estado: { $in: ["PUBLICADA", "DESTACADA"] },
  fecha_creacion: { $gte: desde, $lte: hasta }
};
if (zona !== null) {
  filtroResenas["viaje.localidad_origen"] = zona;
}

// Condiciones para contar los viajes completados del conductor en el período
var condicionesViajes = [
  { $eq: ["$conductor.usuario_id", "$$cid"] },
  { $gte: ["$fecha_fin", desde] },
  { $lte: ["$fecha_fin", hasta] }
];
if (zona !== null) {
  condicionesViajes.push({ $eq: ["$localidad_origen", zona] });
}

var pipelineRFC1 = [
  { $match: filtroResenas },
  { $group: {
      _id: "$destinatario.usuario_id",
      conductor: { $first: "$destinatario.nombre" },
      promedio: { $avg: "$puntuacion" },
      total_resenas: { $sum: 1 }
  } },
  { $lookup: {
      from: "viajes_completados",
      let: { cid: "$_id" },
      pipeline: [
        { $match: { $expr: { $and: condicionesViajes } } },
        { $count: "total" }
      ],
      as: "viajes"
  } },
  { $project: {
      _id: 0,
      usuario_id: "$_id",
      conductor: 1,
      promedio: { $round: ["$promedio", 2] },
      total_resenas: 1,
      viajes_completados: { $ifNull: [ { $arrayElemAt: ["$viajes.total", 0] }, 0 ] }
  } },
  { $sort: { promedio: -1, total_resenas: -1 } },
  { $limit: 10 }
];

printjson(db.valoraciones.aggregate(pipelineRFC1).toArray());


//// Copiar y correr en mongo 


// RFC2 - Evolución de la calificación promedio de un conductor, mes a mes
db = db.getSiblingDB("ISIS2304A08202620");

// Parámetros
var conductorId = 1020001;
var anio = 2026;
var inicio = new Date(Date.UTC(anio, 0, 1));
var fin = new Date(Date.UTC(anio + 1, 0, 1));

var pipelineRFC2 = [
  { $match: {
      tipo: "RESENA",
      "destinatario.usuario_id": conductorId,
      estado: { $in: ["PUBLICADA", "DESTACADA"] },
      fecha_creacion: { $gte: inicio, $lt: fin }
  } },
  { $group: {
      _id: { $month: { date: "$fecha_creacion", timezone: "America/Bogota" } },
      promedio: { $avg: "$puntuacion" },
      total_resenas: { $sum: 1 }
  } },
  { $project: { _id: 0, mes: "$_id", promedio: { $round: ["$promedio", 2] }, total_resenas: 1 } },
  { $sort: { mes: 1 } }
];

printjson(db.valoraciones.aggregate(pipelineRFC2).toArray());


/// copiar y correr en mongo 


// RFC3 - Perfil comparativo de conductores activos de una universidad
db = db.getSiblingDB("ISIS2304A08202620");

// Parámetros
var universidad = "Universidad de los Andes";
var desde = new Date("2026-01-01T00:00:00Z");
var hasta = new Date("2026-12-31T23:59:59Z");

var pipelineRFC3 = [
  // 1. Conductores activos: los que tienen al menos un viaje completado en el período
  { $match: {
      "conductor.universidad": universidad,
      fecha_fin: { $gte: desde, $lte: hasta }
  } },
  // 2. Una fila por conductor y zona (un conductor puede operar en varias zonas)
  { $group: {
      _id: { cid: "$conductor.usuario_id", zona: "$localidad_origen" },
      conductor: { $first: "$conductor.nombre" },
      viajes_completados: { $sum: 1 }
  } },
  // 3. Reseñas del conductor en esa zona: promedio, total y cuántas tienen respuesta
  { $lookup: {
      from: "valoraciones",
      let: { cid: "$_id.cid", zona: "$_id.zona" },
      pipeline: [
        { $match: { $expr: { $and: [
            { $eq: ["$tipo", "RESENA"] },
            { $in: ["$estado", ["PUBLICADA", "DESTACADA"]] },
            { $eq: ["$destinatario.usuario_id", "$$cid"] },
            { $eq: ["$viaje.localidad_origen", "$$zona"] },
            { $gte: ["$fecha_creacion", desde] },
            { $lte: ["$fecha_creacion", hasta] }
        ] } } },
        { $group: {
            _id: null,
            promedio: { $avg: "$puntuacion" },
            total: { $sum: 1 },
            con_respuesta: { $sum: { $cond: [ { $eq: [ { $type: "$respuesta" }, "object" ] }, 1, 0 ] } }
        } }
      ],
      as: "resumen"
  } },
  // 4. Promedio zonal: todas las reseñas publicadas de esa zona, de cualquier conductor
  { $lookup: {
      from: "valoraciones",
      let: { zona: "$_id.zona" },
      pipeline: [
        { $match: { $expr: { $and: [
            { $eq: ["$tipo", "RESENA"] },
            { $in: ["$estado", ["PUBLICADA", "DESTACADA"]] },
            { $eq: ["$viaje.localidad_origen", "$$zona"] },
            { $gte: ["$fecha_creacion", desde] },
            { $lte: ["$fecha_creacion", hasta] }
        ] } } },
        { $group: { _id: null, promedio: { $avg: "$puntuacion" } } }
      ],
      as: "zonal"
  } },
  // 5. Resultado final
  { $project: {
      _id: 0,
      usuario_id: "$_id.cid",
      conductor: 1,
      zona: "$_id.zona",
      viajes_completados: 1,
      promedio: { $round: [ { $arrayElemAt: ["$resumen.promedio", 0] }, 2 ] },
      total_resenas: { $ifNull: [ { $arrayElemAt: ["$resumen.total", 0] }, 0 ] },
      pct_con_respuesta: {
        $cond: [
          { $gt: [ { $ifNull: [ { $arrayElemAt: ["$resumen.total", 0] }, 0 ] }, 0 ] },
          { $round: [ { $multiply: [ { $divide: [ { $arrayElemAt: ["$resumen.con_respuesta", 0] }, { $arrayElemAt: ["$resumen.total", 0] } ] }, 100 ] }, 1 ] },
          0
        ]
      },
      promedio_zonal: { $round: [ { $arrayElemAt: ["$zonal.promedio", 0] }, 2 ] }
  } },
  { $addFields: {
      bajo_promedio_zonal: { $cond: [ { $and: [ { $gt: ["$total_resenas", 0] }, { $lt: ["$promedio", "$promedio_zonal"] } ] }, true, false ] }
  } },
  { $sort: { zona: 1, promedio: -1 } }
];

printjson(db.viajes_completados.aggregate(pipelineRFC3).toArray());


/// Copiar y correr en mongo 