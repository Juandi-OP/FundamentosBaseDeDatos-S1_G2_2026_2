// 02_validacion_esquemas.js esta escrito con mi base de datos si la quieres usar tu Mapa tienes que poner la tuya en esta primera linea de aca  
var bd = db.getSiblingDB("ISIS2304A08202620");

// Esquema para valoraciones (patrón herencia: RESENA y CALIFICACION)
var validadorValoraciones = {
  $jsonSchema: {
    bsonType: "object",
    required: ["tipo", "viaje", "autor", "destinatario", "puntuacion", "fecha_creacion", "version_esquema"],
    properties: {
      tipo: { enum: ["RESENA", "CALIFICACION"] },
      viaje: {
        bsonType: "object",
        required: ["viaje_id", "localidad_origen", "fecha_viaje"],
        properties: {
          viaje_id: { bsonType: "string" },
          localidad_origen: { bsonType: "string" },
          fecha_viaje: { bsonType: "date" }
        }
      },
      autor: {
        bsonType: "object",
        required: ["usuario_id", "nombre"],
        properties: {
          usuario_id: { bsonType: "number" },
          nombre: { bsonType: "string", minLength: 1 }
        }
      },
      destinatario: {
        bsonType: "object",
        required: ["usuario_id", "nombre"],
        properties: {
          usuario_id: { bsonType: "number" },
          nombre: { bsonType: "string", minLength: 1 },
          universidad: { bsonType: "string" }
        }
      },
      puntuacion: { bsonType: "int", minimum: 1, maximum: 5 },
      fecha_creacion: { bsonType: "date" },
      fecha_edicion: { bsonType: "date" },
      version_esquema: { bsonType: "int", minimum: 1 }
    },
    oneOf: [
      {
        // Subesquema RESENA (pasajero a conductor)
        properties: {
          tipo: { enum: ["RESENA"] },
          comentario: { bsonType: "string", minLength: 1, maxLength: 1000 },
          estado: { enum: ["PUBLICADA", "ELIMINADA", "DESTACADA"] },
          utilidad: { bsonType: "int", minimum: 0 },
          respuesta: {
            bsonType: "object",
            required: ["texto", "fecha"],
            properties: {
              texto: { bsonType: "string", minLength: 1, maxLength: 1000 },
              fecha: { bsonType: "date" }
            }
          },
          eliminacion: {
            bsonType: "object",
            required: ["fecha", "por"],
            properties: {
              fecha: { bsonType: "date" },
              por: { enum: ["PASAJERO", "CONDUCTOR"] }
            }
          }
        },
        required: ["comentario", "estado", "utilidad"]
      },
      {
        // Subesquema CALIFICACION (conductor a pasajero)
        properties: {
          tipo: { enum: ["CALIFICACION"] },
          comentario: { bsonType: "string", maxLength: 200 }
        },
        not: {
          anyOf: [
            { required: ["estado"] },
            { required: ["respuesta"] },
            { required: ["eliminacion"] },
            { required: ["utilidad"] }
          ]
        }
      }
    ]
  }
};

// Esquema para viajes_completados
var validadorViajes = {
  $jsonSchema: {
    bsonType: "object",
    required: ["_id", "conductor", "localidad_origen", "fecha_fin", "pasajeros", "version_esquema"],
    properties: {
      _id: { bsonType: "string" },
      conductor: {
        bsonType: "object",
        required: ["usuario_id", "nombre", "universidad"],
        properties: {
          usuario_id: { bsonType: "number" },
          nombre: { bsonType: "string" },
          universidad: { bsonType: "string" }
        }
      },
      localidad_origen: { bsonType: "string" },
      fecha_fin: { bsonType: "date" },
      pasajeros: {
        bsonType: "array",
        minItems: 1,
        maxItems: 12,
        items: {
          bsonType: "object",
          required: ["usuario_id", "nombre"],
          properties: {
            usuario_id: { bsonType: "number" },
            nombre: { bsonType: "string" }
          }
        }
      },
      version_esquema: { bsonType: "int", minimum: 1 }
    }
  }
};

// Se aplican los validadores a las colecciones ya creadas
bd.runCommand({
  collMod: "valoraciones",
  validator: validadorValoraciones,
  validationLevel: "strict",
  validationAction: "error"
});

bd.runCommand({
  collMod: "viajes_completados",
  validator: validadorViajes,
  validationLevel: "strict",
  validationAction: "error"
});



///// Verificacion pegar y correr en consola aparte despues de haber corrido 1 y 2 

printjson(bd.runCommand({ collMod: "valoraciones", validator: validadorValoraciones, validationLevel: "strict", validationAction: "error" }));
printjson(bd.runCommand({ collMod: "viajes_completados", validator: validadorViajes, validationLevel: "strict", validationAction: "error" }));

