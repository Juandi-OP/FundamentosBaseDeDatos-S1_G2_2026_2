"""
API de reseñas y calificaciones de Wheels Alpes (Entrega 3, MongoDB).

APEX no habla con MongoDB: el navegador llama a esta API (FastAPI) y la API
consulta las colecciones `valoraciones` y `viajes_completados`.

Variables de entorno (en Render, Environment):
  MONGO_URI  mongodb://<usuario>:<contraseña>@157.253.236.88:8087/
  MONGO_DB   nombre de la base (el mismo usuario de Oracle/Mongo)

Identidad: APEX manda el usuario_id (el studentId de Oracle) que ya conoce por
la sesión (G_STUDENT_ID). Los usuarios y los viajes se identifican con los
mismos IDs que en Oracle.
"""
import os
from datetime import datetime, timedelta, timezone
from typing import Optional

from bson import ObjectId
from bson.errors import InvalidId
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from pymongo import MongoClient
from pymongo.errors import DuplicateKeyError, WriteError

app = FastAPI(title="Wheels Alpes: reseñas y calificaciones")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

client = MongoClient(os.environ["MONGO_URI"], tz_aware=True)
db = client[os.environ["MONGO_DB"]]
valoraciones = db["valoraciones"]
viajes = db["viajes_completados"]

VISIBLES = ["PUBLICADA", "DESTACADA"]


# ---------------------------------------------------------------- utilidades

def ahora():
    return datetime.now(timezone.utc)


def oid(texto: str) -> ObjectId:
    try:
        return ObjectId(texto)
    except (InvalidId, TypeError):
        raise HTTPException(404, "La reseña no existe")


def dia(texto: Optional[str], por_defecto: datetime) -> datetime:
    """Convierte 'AAAA-MM-DD' a fecha UTC. Si viene vacío usa el valor por defecto."""
    if not texto:
        return por_defecto
    try:
        d = datetime.strptime(texto[:10], "%Y-%m-%d")
    except ValueError:
        raise HTTPException(422, "Las fechas deben tener el formato AAAA-MM-DD")
    return d.replace(tzinfo=timezone.utc)


def rango(desde: Optional[str], hasta: Optional[str]):
    """Rango [desde, hasta+1 día). El día 'hasta' queda incluido."""
    d = dia(desde, datetime(2000, 1, 1, tzinfo=timezone.utc))
    h = dia(hasta, datetime(2100, 1, 1, tzinfo=timezone.utc)) + timedelta(days=1)
    return d, h


def con_id(doc: dict) -> dict:
    doc["id"] = str(doc.pop("_id"))
    return doc


def resena_o_404(rid: str) -> dict:
    r = valoraciones.find_one({"_id": oid(rid), "tipo": "RESENA"})
    if not r:
        raise HTTPException(404, "La reseña no existe")
    return r


def viaje_o_404(viaje_id: str) -> dict:
    v = viajes.find_one({"_id": viaje_id})
    if not v:
        raise HTTPException(404, "El viaje no existe o no está completado")
    return v


def fecha_viaje(v: dict) -> datetime:
    # Los viajes completados guardan fecha_fin; el viaje salió ~45 min antes.
    return v["fecha_fin"] - timedelta(minutes=45)


def guardar(accion):
    """Ejecuta una escritura traduciendo los errores de MongoDB a errores HTTP."""
    try:
        return accion()
    except DuplicateKeyError:
        raise HTTPException(409, "Ya existe una valoración tuya para ese viaje")
    except WriteError as e:
        if e.code == 121:
            raise HTTPException(422, "El documento no cumple el esquema de validación")
        raise HTTPException(500, "Error al escribir en MongoDB")


# ------------------------------------------------------------------- modelos

class NuevaResena(BaseModel):
    viaje_id: str
    pasajero_id: int
    puntuacion: int = Field(ge=1, le=5)
    comentario: str = Field(min_length=1, max_length=1000)


class EditarResena(BaseModel):
    pasajero_id: int
    puntuacion: Optional[int] = Field(default=None, ge=1, le=5)
    comentario: Optional[str] = Field(default=None, min_length=1, max_length=1000)


class NuevaCalificacion(BaseModel):
    viaje_id: str
    conductor_id: int
    pasajero_id: int
    puntuacion: int = Field(ge=1, le=5)
    comentario: Optional[str] = Field(default=None, max_length=200)


class NuevaRespuesta(BaseModel):
    conductor_id: int
    texto: str = Field(min_length=1, max_length=1000)


# ------------------------------------------------------------------- general

@app.get("/")
def inicio():
    return {"estado": "API de Wheels Alpes funcionando"}


@app.get("/conductores")
def listar_conductores():
    """Conductores con viajes completados y su calificación promedio (para elegir perfil)."""
    base = {
        c["_id"]: {
            "usuario_id": c["_id"],
            "nombre": c["nombre"],
            "universidad": c["universidad"],
            "viajes_completados": c["viajes"],
            "promedio": None,
            "total_resenas": 0,
        }
        for c in viajes.aggregate([
            {"$group": {
                "_id": "$conductor.usuario_id",
                "nombre": {"$first": "$conductor.nombre"},
                "universidad": {"$first": "$conductor.universidad"},
                "viajes": {"$sum": 1},
            }}
        ])
    }
    for r in valoraciones.aggregate([
        {"$match": {"tipo": "RESENA", "estado": {"$in": VISIBLES}}},
        {"$group": {
            "_id": "$destinatario.usuario_id",
            "promedio": {"$avg": "$puntuacion"},
            "total": {"$sum": 1},
        }},
    ]):
        if r["_id"] in base:
            base[r["_id"]]["promedio"] = round(r["promedio"], 2)
            base[r["_id"]]["total_resenas"] = r["total"]
    return sorted(base.values(), key=lambda c: c["usuario_id"])


@app.get("/universidades")
def listar_universidades():
    return sorted(viajes.distinct("conductor.universidad"))


@app.get("/zonas")
def listar_zonas():
    return sorted(viajes.distinct("localidad_origen"))


@app.get("/pasajeros/{pasajero_id}/viajes-por-resenar")
def viajes_por_resenar(pasajero_id: int):
    """Viajes completados en los que el pasajero participó y que aún no ha reseñado (RF1)."""
    ya = {
        x["viaje"]["viaje_id"]
        for x in valoraciones.find(
            {"tipo": "RESENA", "autor.usuario_id": pasajero_id}, {"viaje.viaje_id": 1}
        )
    }
    return [
        {
            "viaje_id": v["_id"],
            "conductor_id": v["conductor"]["usuario_id"],
            "conductor": v["conductor"]["nombre"],
            "zona": v["localidad_origen"],
            "fecha_fin": v["fecha_fin"],
        }
        for v in viajes.find({"pasajeros.usuario_id": pasajero_id}).sort("fecha_fin", -1)
        if v["_id"] not in ya
    ]


@app.get("/conductores/{conductor_id}/pasajeros-por-calificar")
def pasajeros_por_calificar(conductor_id: int):
    """Pares viaje-pasajero que el conductor aún no ha calificado (RF6)."""
    ya = {
        (x["viaje"]["viaje_id"], x["destinatario"]["usuario_id"])
        for x in valoraciones.find(
            {"tipo": "CALIFICACION", "autor.usuario_id": conductor_id},
            {"viaje.viaje_id": 1, "destinatario.usuario_id": 1},
        )
    }
    salida = []
    for v in viajes.find({"conductor.usuario_id": conductor_id}).sort("fecha_fin", -1):
        for p in v["pasajeros"]:
            if (v["_id"], p["usuario_id"]) not in ya:
                salida.append({
                    "viaje_id": v["_id"],
                    "pasajero_id": p["usuario_id"],
                    "pasajero": p["nombre"],
                    "zona": v["localidad_origen"],
                    "fecha_fin": v["fecha_fin"],
                })
    return salida


# ----------------------------------------------------- RF1 a RF3 (pasajero)

@app.post("/resenas", status_code=201)
def crear_resena(d: NuevaResena):
    """RF1: reseñar a un conductor de un viaje completado en el que participó."""
    v = viaje_o_404(d.viaje_id)
    pasajero = next((p for p in v["pasajeros"] if p["usuario_id"] == d.pasajero_id), None)
    if pasajero is None:
        raise HTTPException(403, "El pasajero no participó en ese viaje")
    c = v["conductor"]
    doc = {
        "tipo": "RESENA",
        "viaje": {
            "viaje_id": v["_id"],
            "localidad_origen": v["localidad_origen"],
            "fecha_viaje": fecha_viaje(v),
        },
        "autor": {"usuario_id": pasajero["usuario_id"], "nombre": pasajero["nombre"]},
        "destinatario": {
            "usuario_id": c["usuario_id"],
            "nombre": c["nombre"],
            "universidad": c["universidad"],
        },
        "puntuacion": d.puntuacion,
        "comentario": d.comentario,
        "estado": "PUBLICADA",
        "utilidad": 0,
        "fecha_creacion": ahora(),
        "version_esquema": 1,
    }
    r = guardar(lambda: valoraciones.insert_one(doc))
    return {"mensaje": "Reseña creada", "id": str(r.inserted_id)}


@app.put("/resenas/{rid}")
def editar_resena(rid: str, d: EditarResena):
    """RF2: el pasajero edita texto y calificación mientras la reseña no esté eliminada."""
    r = resena_o_404(rid)
    if r["autor"]["usuario_id"] != d.pasajero_id:
        raise HTTPException(403, "Solo el autor puede editar la reseña")
    if r["estado"] == "ELIMINADA":
        raise HTTPException(409, "La reseña fue eliminada y ya no se puede editar")
    cambios = {}
    if d.puntuacion is not None:
        cambios["puntuacion"] = d.puntuacion
    if d.comentario is not None:
        cambios["comentario"] = d.comentario
    if not cambios:
        raise HTTPException(422, "No hay nada que cambiar")
    cambios["fecha_edicion"] = ahora()
    guardar(lambda: valoraciones.update_one({"_id": r["_id"]}, {"$set": cambios}))
    return {"mensaje": "Reseña actualizada"}


@app.delete("/resenas/{rid}")
def eliminar_resena_pasajero(rid: str, pasajero_id: int = Query(...)):
    """RF3: el pasajero elimina su propia reseña (sale del perfil público)."""
    r = resena_o_404(rid)
    if r["autor"]["usuario_id"] != pasajero_id:
        raise HTTPException(403, "Solo el autor puede eliminar su reseña")
    if r["estado"] == "ELIMINADA":
        raise HTTPException(409, "La reseña ya estaba eliminada")
    guardar(lambda: valoraciones.update_one(
        {"_id": r["_id"]},
        {"$set": {"estado": "ELIMINADA",
                  "eliminacion": {"fecha": ahora(), "por": "PASAJERO"}}},
    ))
    return {"mensaje": "Reseña eliminada"}


# ------------------------------------------------ RF4 y RF5 (consultas pasajero)

@app.get("/conductores/{conductor_id}/resenas")
def resenas_de_conductor(
    conductor_id: int,
    orden: str = Query("fecha", pattern="^(fecha|utilidad)$"),
    pagina: int = Query(1, ge=1),
    tam: int = Query(10, ge=1, le=50),
):
    """RF4: reseñas publicadas del perfil de un conductor (público), ordenadas y paginadas."""
    filtro = {"tipo": "RESENA", "destinatario.usuario_id": conductor_id,
              "estado": {"$in": VISIBLES}}
    orden_mongo = ([("fecha_creacion", -1)] if orden == "fecha"
                   else [("utilidad", -1), ("fecha_creacion", -1)])
    total = valoraciones.count_documents(filtro)
    docs = valoraciones.find(
        filtro,
        {"fecha_creacion": 1, "puntuacion": 1, "comentario": 1, "autor.nombre": 1,
         "respuesta": 1, "estado": 1, "utilidad": 1},
    ).sort(orden_mongo).skip((pagina - 1) * tam).limit(tam)
    return {
        "conductor_id": conductor_id,
        "total": total,
        "pagina": pagina,
        "paginas": (total + tam - 1) // tam,
        "resenas": [con_id(x) for x in docs],
    }


@app.get("/pasajeros/{pasajero_id}/resenas")
def historial_pasajero(pasajero_id: int):
    """RF5: todas las reseñas que escribió el pasajero, con estado y si tuvo respuesta."""
    docs = valoraciones.find(
        {"tipo": "RESENA", "autor.usuario_id": pasajero_id}
    ).sort("fecha_creacion", -1)
    salida = []
    for x in docs:
        salida.append({
            "id": str(x["_id"]),
            "viaje_id": x["viaje"]["viaje_id"],
            "conductor": x["destinatario"]["nombre"],
            "puntuacion": x["puntuacion"],
            "comentario": x["comentario"],
            "estado": x["estado"],
            "fecha_creacion": x["fecha_creacion"],
            "con_respuesta": isinstance(x.get("respuesta"), dict),
            "respuesta": x.get("respuesta"),
        })
    return salida


# ------------------------------------------------------- RF6 a RF9 (conductor)

@app.post("/calificaciones", status_code=201)
def calificar_pasajero(d: NuevaCalificacion):
    """RF6: el conductor califica a un pasajero de un viaje completado."""
    v = viaje_o_404(d.viaje_id)
    if v["conductor"]["usuario_id"] != d.conductor_id:
        raise HTTPException(403, "Ese viaje no lo condujo este conductor")
    pasajero = next((p for p in v["pasajeros"] if p["usuario_id"] == d.pasajero_id), None)
    if pasajero is None:
        raise HTTPException(403, "El pasajero no participó en ese viaje")
    doc = {
        "tipo": "CALIFICACION",
        "viaje": {
            "viaje_id": v["_id"],
            "localidad_origen": v["localidad_origen"],
            "fecha_viaje": fecha_viaje(v),
        },
        "autor": {"usuario_id": v["conductor"]["usuario_id"], "nombre": v["conductor"]["nombre"]},
        "destinatario": {"usuario_id": pasajero["usuario_id"], "nombre": pasajero["nombre"]},
        "puntuacion": d.puntuacion,
        "fecha_creacion": ahora(),
        "version_esquema": 1,
    }
    if d.comentario:
        doc["comentario"] = d.comentario
    r = guardar(lambda: valoraciones.insert_one(doc))
    return {"mensaje": "Calificación registrada", "id": str(r.inserted_id)}


@app.put("/resenas/{rid}/respuesta")
def responder_resena(rid: str, d: NuevaRespuesta):
    """RF7: el conductor agrega o edita la respuesta pública a una reseña recibida."""
    r = resena_o_404(rid)
    if r["destinatario"]["usuario_id"] != d.conductor_id:
        raise HTTPException(403, "La reseña no pertenece a este conductor")
    if r["estado"] == "ELIMINADA":
        raise HTTPException(409, "No se puede responder una reseña eliminada")
    guardar(lambda: valoraciones.update_one(
        {"_id": r["_id"]},
        {"$set": {"respuesta": {"texto": d.texto, "fecha": ahora()}}},
    ))
    return {"mensaje": "Respuesta guardada"}


@app.delete("/resenas/{rid}/conductor")
def eliminar_resena_conductor(rid: str, conductor_id: int = Query(...)):
    """RF8: el conductor elimina una reseña de su perfil (queda la marca de tiempo)."""
    r = resena_o_404(rid)
    if r["destinatario"]["usuario_id"] != conductor_id:
        raise HTTPException(403, "La reseña no pertenece a este conductor")
    if r["estado"] == "ELIMINADA":
        raise HTTPException(409, "La reseña ya estaba eliminada")
    guardar(lambda: valoraciones.update_one(
        {"_id": r["_id"]},
        {"$set": {"estado": "ELIMINADA",
                  "eliminacion": {"fecha": ahora(), "por": "CONDUCTOR"}}},
    ))
    return {"mensaje": "Reseña eliminada del perfil"}


@app.get("/conductores/{conductor_id}/historial")
def historial_conductor(
    conductor_id: int,
    orden: str = Query("fecha", pattern="^(fecha|calificacion)$"),
):
    """RF9: todas las reseñas recibidas (publicada, eliminada o destacada) y si respondió."""
    orden_mongo = ([("fecha_creacion", -1)] if orden == "fecha"
                   else [("puntuacion", -1), ("fecha_creacion", -1)])
    docs = valoraciones.find(
        {"tipo": "RESENA", "destinatario.usuario_id": conductor_id}
    ).sort(orden_mongo)
    return [{
        "id": str(x["_id"]),
        "viaje_id": x["viaje"]["viaje_id"],
        "pasajero": x["autor"]["nombre"],
        "puntuacion": x["puntuacion"],
        "comentario": x["comentario"],
        "estado": x["estado"],
        "fecha_creacion": x["fecha_creacion"],
        "respondida": isinstance(x.get("respuesta"), dict),
        "respuesta": x.get("respuesta"),
    } for x in docs]


# ----------------------------------------------------------------- consultas

@app.get("/consultas/rfc1")
def rfc1(desde: Optional[str] = None, hasta: Optional[str] = None,
         zona: Optional[str] = None):
    """RFC1: top 10 conductores por calificación promedio en un período (filtro por zona)."""
    d, h = rango(desde, hasta)
    filtro = {"tipo": "RESENA", "estado": {"$in": VISIBLES},
              "fecha_creacion": {"$gte": d, "$lt": h}}
    condiciones_viajes = [
        {"$eq": ["$conductor.usuario_id", "$$cid"]},
        {"$gte": ["$fecha_fin", d]},
        {"$lt": ["$fecha_fin", h]},
    ]
    if zona:
        filtro["viaje.localidad_origen"] = zona
        condiciones_viajes.append({"$eq": ["$localidad_origen", zona]})
    pipeline = [
        {"$match": filtro},
        {"$group": {"_id": "$destinatario.usuario_id",
                    "conductor": {"$first": "$destinatario.nombre"},
                    "promedio": {"$avg": "$puntuacion"},
                    "total_resenas": {"$sum": 1}}},
        {"$lookup": {"from": "viajes_completados", "let": {"cid": "$_id"},
                     "pipeline": [{"$match": {"$expr": {"$and": condiciones_viajes}}},
                                  {"$count": "total"}],
                     "as": "viajes"}},
        {"$project": {"_id": 0, "usuario_id": "$_id", "conductor": 1,
                      "promedio": {"$round": ["$promedio", 2]},
                      "total_resenas": 1,
                      "viajes_completados": {"$ifNull": [{"$arrayElemAt": ["$viajes.total", 0]}, 0]}}},
        {"$sort": {"promedio": -1, "total_resenas": -1}},
        {"$limit": 10},
    ]
    return list(valoraciones.aggregate(pipeline))


@app.get("/consultas/rfc2")
def rfc2(conductor_id: int, anio: int = Query(..., ge=2000, le=2100)):
    """RFC2: evolución mes a mes de la calificación promedio de un conductor en un año."""
    inicio = datetime(anio, 1, 1, tzinfo=timezone.utc)
    fin = datetime(anio + 1, 1, 1, tzinfo=timezone.utc)
    pipeline = [
        {"$match": {"tipo": "RESENA", "destinatario.usuario_id": conductor_id,
                    "estado": {"$in": VISIBLES},
                    "fecha_creacion": {"$gte": inicio, "$lt": fin}}},
        {"$group": {"_id": {"$month": {"date": "$fecha_creacion", "timezone": "America/Bogota"}},
                    "promedio": {"$avg": "$puntuacion"}, "total_resenas": {"$sum": 1}}},
        {"$project": {"_id": 0, "mes": "$_id",
                      "promedio": {"$round": ["$promedio", 2]}, "total_resenas": 1}},
        {"$sort": {"mes": 1}},
    ]
    return list(valoraciones.aggregate(pipeline))


@app.get("/consultas/rfc3")
def rfc3(universidad: str, desde: Optional[str] = None, hasta: Optional[str] = None):
    """RFC3: perfil comparativo de los conductores activos de una universidad."""
    d, h = rango(desde, hasta)
    en_periodo = {"$gte": d, "$lt": h}
    pipeline = [
        {"$match": {"conductor.universidad": universidad, "fecha_fin": en_periodo}},
        {"$group": {"_id": {"cid": "$conductor.usuario_id", "zona": "$localidad_origen"},
                    "conductor": {"$first": "$conductor.nombre"},
                    "viajes_completados": {"$sum": 1}}},
        {"$lookup": {"from": "valoraciones", "let": {"cid": "$_id.cid", "zona": "$_id.zona"},
                     "pipeline": [
                         {"$match": {"$expr": {"$and": [
                             {"$eq": ["$tipo", "RESENA"]},
                             {"$in": ["$estado", VISIBLES]},
                             {"$eq": ["$destinatario.usuario_id", "$$cid"]},
                             {"$eq": ["$viaje.localidad_origen", "$$zona"]},
                             {"$gte": ["$fecha_creacion", d]},
                             {"$lt": ["$fecha_creacion", h]}]}}},
                         {"$group": {"_id": None, "promedio": {"$avg": "$puntuacion"},
                                     "total": {"$sum": 1},
                                     "con_respuesta": {"$sum": {"$cond": [
                                         {"$eq": [{"$type": "$respuesta"}, "object"]}, 1, 0]}}}}],
                     "as": "resumen"}},
        {"$lookup": {"from": "valoraciones", "let": {"zona": "$_id.zona"},
                     "pipeline": [
                         {"$match": {"$expr": {"$and": [
                             {"$eq": ["$tipo", "RESENA"]},
                             {"$in": ["$estado", VISIBLES]},
                             {"$eq": ["$viaje.localidad_origen", "$$zona"]},
                             {"$gte": ["$fecha_creacion", d]},
                             {"$lt": ["$fecha_creacion", h]}]}}},
                         {"$group": {"_id": None, "promedio": {"$avg": "$puntuacion"}}}],
                     "as": "zonal"}},
        {"$project": {
            "_id": 0, "usuario_id": "$_id.cid", "conductor": 1, "zona": "$_id.zona",
            "viajes_completados": 1,
            "promedio": {"$round": [{"$arrayElemAt": ["$resumen.promedio", 0]}, 2]},
            "total_resenas": {"$ifNull": [{"$arrayElemAt": ["$resumen.total", 0]}, 0]},
            "pct_con_respuesta": {"$cond": [
                {"$gt": [{"$ifNull": [{"$arrayElemAt": ["$resumen.total", 0]}, 0]}, 0]},
                {"$round": [{"$multiply": [{"$divide": [
                    {"$arrayElemAt": ["$resumen.con_respuesta", 0]},
                    {"$arrayElemAt": ["$resumen.total", 0]}]}, 100]}, 1]},
                0]},
            "promedio_zonal": {"$round": [{"$arrayElemAt": ["$zonal.promedio", 0]}, 2]}}},
        {"$addFields": {"bajo_promedio_zonal": {"$cond": [
            {"$and": [{"$gt": ["$total_resenas", 0]}, {"$lt": ["$promedio", "$promedio_zonal"]}]},
            True, False]}}},
        {"$sort": {"zona": 1, "promedio": -1}},
    ]
    return list(viajes.aggregate(pipeline))


@app.get("/analitica/rfa1")
def rfa1(conductor_id: int, desde: Optional[str] = None, hasta: Optional[str] = None):
    """RFA1: tablero de reputación del conductor (un solo $facet sobre `valoraciones`)."""
    d, h = rango(desde, hasta)
    pipeline = [
        {"$match": {"tipo": "RESENA", "destinatario.usuario_id": conductor_id,
                    "fecha_creacion": {"$gte": d, "$lt": h}}},
        {"$facet": {
            "general": [
                {"$match": {"estado": {"$in": VISIBLES}}},
                {"$group": {"_id": None, "promedio": {"$avg": "$puntuacion"},
                            "total": {"$sum": 1},
                            "con_respuesta": {"$sum": {"$cond": [
                                {"$eq": [{"$type": "$respuesta"}, "object"]}, 1, 0]}}}}],
            "eliminadas": [{"$match": {"estado": "ELIMINADA"}}, {"$count": "total"}],
            "evolucion": [
                {"$match": {"estado": {"$in": VISIBLES}}},
                {"$group": {"_id": {"$dateToString": {"format": "%Y-%m",
                                                      "date": "$fecha_creacion",
                                                      "timezone": "America/Bogota"}},
                            "promedio": {"$avg": "$puntuacion"}, "total": {"$sum": 1}}},
                {"$sort": {"_id": 1}},
                {"$project": {"_id": 0, "mes": "$_id",
                              "promedio": {"$round": ["$promedio", 2]}, "total": 1}}],
        }},
        {"$project": {
            "promedio_general": {"$round": [{"$ifNull": [{"$arrayElemAt": ["$general.promedio", 0]}, 0]}, 2]},
            "total_resenas": {"$ifNull": [{"$arrayElemAt": ["$general.total", 0]}, 0]},
            "pct_respondidas": {"$cond": [
                {"$gt": [{"$ifNull": [{"$arrayElemAt": ["$general.total", 0]}, 0]}, 0]},
                {"$round": [{"$multiply": [{"$divide": [
                    {"$arrayElemAt": ["$general.con_respuesta", 0]},
                    {"$arrayElemAt": ["$general.total", 0]}]}, 100]}, 1]},
                0]},
            "resenas_eliminadas": {"$ifNull": [{"$arrayElemAt": ["$eliminadas.total", 0]}, 0]},
            "evolucion": 1,
        }},
    ]
    return list(valoraciones.aggregate(pipeline))[0]


@app.get("/analitica/rfa2")
def rfa2(pasajero_id: int, desde: Optional[str] = None, hasta: Optional[str] = None):
    """RFA2: tablero de reputación del pasajero (reseñas escritas y calificaciones recibidas)."""
    d, h = rango(desde, hasta)
    pipeline = [
        {"$match": {"fecha_creacion": {"$gte": d, "$lt": h}, "$or": [
            {"tipo": "RESENA", "estado": {"$in": VISIBLES}, "autor.usuario_id": pasajero_id},
            {"tipo": "CALIFICACION", "destinatario.usuario_id": pasajero_id}]}},
        {"$facet": {
            "escritas": [
                {"$match": {"tipo": "RESENA"}},
                {"$group": {"_id": None, "total": {"$sum": 1},
                            "promedio_dado": {"$avg": "$puntuacion"},
                            "con_respuesta": {"$sum": {"$cond": [
                                {"$eq": [{"$type": "$respuesta"}, "object"]}, 1, 0]}}}}],
            "recibidas": [
                {"$match": {"tipo": "CALIFICACION"}},
                {"$group": {"_id": None, "total": {"$sum": 1},
                            "promedio_recibido": {"$avg": "$puntuacion"}}}],
        }},
        {"$project": {
            "resenas_escritas": {"$ifNull": [{"$arrayElemAt": ["$escritas.total", 0]}, 0]},
            "promedio_dado": {"$round": [{"$ifNull": [{"$arrayElemAt": ["$escritas.promedio_dado", 0]}, 0]}, 2]},
            "resenas_con_respuesta": {"$ifNull": [{"$arrayElemAt": ["$escritas.con_respuesta", 0]}, 0]},
            "calificaciones_recibidas": {"$ifNull": [{"$arrayElemAt": ["$recibidas.total", 0]}, 0]},
            "promedio_recibido": {"$round": [{"$ifNull": [{"$arrayElemAt": ["$recibidas.promedio_recibido", 0]}, 0]}, 2]},
        }},
    ]
    return list(valoraciones.aggregate(pipeline))[0]
