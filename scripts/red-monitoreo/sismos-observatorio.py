#!/usr/bin/env python3
"""Sismos de la Red de monitoreo: calcula cuánto se movió el suelo en cada estación y envía el resumen al SIC.

Corre en el servidor del observatorio sismológico, como root. Solo lee: el archivo de señales (miniSEED, estructura SDS),
el inventario de estaciones de la base MySQL del sistema sísmico y el catálogo público de sismos del USGS. No instala nada:
usa solo la biblioteca estándar de Python 3.8.

Configuración en /root/.sic-sismos.conf (permisos 600), una línea NOMBRE=valor:
  SIC_URL=https://<plataforma>/api/red-monitoreo/sismos/ingest
  SIC_IP=<dirección interna de la plataforma>      (opcional: conecta por la red interna validando el certificado)
  SIC_TOKEN=<el FONDO_INGEST_TOKEN de la plataforma>
  ARCHIVO=/home/<usuario>/seiscomp/var/lib/archive
  BASE=seiscomp

  python3 sismos-observatorio.py            calcula y envía
  python3 sismos-observatorio.py --probar   calcula y muestra un resumen, sin enviar nada
"""
import argparse
import array
import glob
import json
import math
import os
import struct
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

CENTRO = (7.119, -73.122)  # Bucaramanga
DESDE = "2024-01-01"
CONSULTAS = [  # radio en km y magnitud mínima: cuanto más lejos, más grande debe ser para sentirse aquí
    (200, 3.5),
    (500, 5.0),
    (900, 6.0),
]
USGS = "https://earthquake.usgs.gov/fdsnws/event/1/query"
ANTES = 60  # segundos anteriores al sismo, para medir el ruido de fondo
DIAS_RECALCULO = 7  # un sismo reciente se vuelve a calcular: la señal de una estación puede llegar tarde


def utc(t):
    return datetime.fromtimestamp(t, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


# ---------- miniSEED 2 ----------

def cabecera(datos, p):
    """Cabecera del registro que empieza en p: inicio (época), frecuencia, muestras, codificación, orden, dirección de datos y largo."""
    orden = ">"
    anio, dia = struct.unpack_from(">HH", datos, p + 20)
    if not (1990 <= anio <= 2100 and 1 <= dia <= 366):
        orden = "<"
        anio, dia = struct.unpack_from("<HH", datos, p + 20)
        if not (1990 <= anio <= 2100 and 1 <= dia <= 366):
            return None
    hora, minuto, segundo = datos[p + 24], datos[p + 25], datos[p + 26]
    fraccion, muestras, factor, multiplicador = struct.unpack_from(orden + "HHhh", datos, p + 28)
    actividad = datos[p + 36]
    correccion, inicio_datos, bloque = struct.unpack_from(orden + "iHH", datos, p + 40)
    codificacion, palabras, largo, micro, exacta = 11, orden, 512, 0, None
    vistos = 0
    while bloque and vistos < 10 and p + bloque + 4 <= len(datos):
        tipo, siguiente = struct.unpack_from(orden + "HH", datos, p + bloque)
        if tipo == 1000:
            codificacion = datos[p + bloque + 4]
            palabras = ">" if datos[p + bloque + 5] == 1 else "<"
            largo = 1 << datos[p + bloque + 6]
        elif tipo == 1001:
            micro = struct.unpack_from("b", datos, p + bloque + 5)[0]
        elif tipo == 100:
            exacta = struct.unpack_from(orden + "f", datos, p + bloque + 4)[0]
        bloque = siguiente
        vistos += 1
    if factor > 0:
        frecuencia = factor * multiplicador if multiplicador > 0 else -factor / multiplicador
    elif factor < 0:
        frecuencia = -multiplicador / factor if multiplicador > 0 else 1.0 / (factor * multiplicador)
    else:
        frecuencia = 0
    if exacta:
        frecuencia = exacta
    inicio = datetime(anio, 1, 1, tzinfo=timezone.utc) + timedelta(days=dia - 1, hours=hora, minutes=minuto, seconds=segundo)
    t = inicio.timestamp() + fraccion * 1e-4 + micro * 1e-6
    if not actividad & 2:
        t += correccion * 1e-4
    return t, frecuencia, muestras, codificacion, palabras, inicio_datos, largo


def _signo(valor, bits):
    return valor - (1 << bits) if valor & (1 << (bits - 1)) else valor


def steim(bloque, muestras, version, orden):
    """Descomprime los datos Steim1 o Steim2 de un registro."""
    diferencias = []
    primero = None
    for f in range(len(bloque) // 64):
        palabras = struct.unpack_from(orden + "16I", bloque, f * 64)
        claves = palabras[0]
        for i in range(1, 16):
            w = palabras[i]
            if f == 0 and i == 1:
                primero = _signo(w, 32)
                continue
            if f == 0 and i == 2:
                continue  # último valor, de control
            c = (claves >> (30 - 2 * i)) & 3
            if c == 0:
                continue
            if c == 1:
                diferencias += [_signo((w >> s) & 0xFF, 8) for s in (24, 16, 8, 0)]
            elif version == 1:
                if c == 2:
                    diferencias += [_signo((w >> 16) & 0xFFFF, 16), _signo(w & 0xFFFF, 16)]
                else:
                    diferencias.append(_signo(w, 32))
            else:
                sub = w >> 30
                if c == 2:
                    bits, n = {1: (30, 1), 2: (15, 2), 3: (10, 3)}.get(sub, (0, 0))
                else:
                    bits, n = {0: (6, 5), 1: (5, 6), 2: (4, 7)}.get(sub, (0, 0))
                mascara = (1 << bits) - 1
                diferencias += [_signo((w >> (bits * (n - 1 - k))) & mascara, bits) for k in range(n)]
        if len(diferencias) >= muestras:
            break
    if primero is None or len(diferencias) < muestras:
        raise ValueError("registro incompleto")
    valores = [primero]
    for d in diferencias[1:muestras]:
        valores.append(valores[-1] + d)
    return valores


def valores(datos, p, h):
    _, _, muestras, codificacion, orden, inicio, largo = h
    bloque = datos[p + inicio : p + largo]
    if codificacion in (10, 11):
        return steim(bloque, muestras, 1 if codificacion == 10 else 2, orden)
    formato = {1: "h", 3: "i", 4: "f", 5: "d"}[codificacion]
    return list(struct.unpack_from("%s%d%s" % (orden, muestras, formato), bloque))


def registros(datos):
    p = 0
    while p + 48 <= len(datos):
        h = cabecera(datos, p)
        if not h:
            p += 512
            continue
        yield p, h
        p += h[6]


def ventana(datos, desde, hasta):
    """Muestras (tiempo, valor) entre dos instantes, y la frecuencia."""
    salida, frecuencia = {}, 0
    for p, h in registros(datos):
        t, f, n = h[0], h[1], h[2]
        if not n or not f or t > hasta or t + n / f < desde:
            continue
        try:
            v = valores(datos, p, h)
        except (ValueError, KeyError, struct.error):
            continue
        frecuencia = f
        for i, x in enumerate(v):
            ti = t + i / f
            if desde <= ti <= hasta:
                salida[int(round(ti * f))] = x  # un registro repetido no cuenta dos veces
    return salida, frecuencia


# ---------- archivo SDS ----------

class Archivo:
    def __init__(self, raiz):
        self.raiz = raiz
        self.orden = {}

    def leer(self, ruta, desde, hasta):
        """Solo los registros del intervalo. Un archivo de un día está en orden de llegada: se busca por mitades, sin leerlo todo."""
        with open(ruta, "rb") as f:
            primero = next(registros(f.read(8192)), None)
            if primero:
                largo = primero[1][6]
                f.seek(0, os.SEEK_END)
                n = f.tell() // largo

                def inicio(k):
                    f.seek(k * largo)
                    h = cabecera(f.read(largo), 0)
                    return h[0] if h else None

                if ruta not in self.orden:
                    muestra = [inicio(k) for k in sorted({(n - 1) * i // 40 for i in range(41)})] if n else []
                    self.orden[ruta] = None not in muestra and all(b >= a - 5 for a, b in zip(muestra, muestra[1:]))
                if self.orden[ruta]:
                    def primero_desde(t):
                        a, b = 0, n
                        while a < b:
                            m = (a + b) // 2
                            x = inicio(m)
                            if x is None:
                                return None
                            a, b = (m + 1, b) if x < t else (a, m)
                        return a

                    a, b = primero_desde(desde), primero_desde(hasta)
                    if a is not None and b is not None:
                        # Holgura: el registro que ya venía en curso y alguno que haya llegado cambiado de puesto.
                        a, b = max(0, a - 64), min(n, b + 64)
                        f.seek(a * largo)
                        return f.read((b - a) * largo)
            f.seek(0)
            return f.read()

    def rutas(self, red, estacion, canal, momento):
        d = datetime.fromtimestamp(momento, timezone.utc)
        patron = os.path.join(self.raiz, str(d.year), red, estacion, canal + ".D", "%s.%s.*.%s.D.%d.%03d" % (red, estacion, canal, d.year, d.timetuple().tm_yday))
        return sorted(glob.glob(patron))

    def muestras(self, red, estacion, canal, desde, hasta):
        rutas = []
        for momento in (desde, hasta):
            rutas += [r for r in self.rutas(red, estacion, canal, momento) if r not in rutas]
        por_sensor = {}
        for ruta in rutas:
            sensor = os.path.basename(ruta).split(".")[2]
            datos, f = ventana(self.leer(ruta, desde, hasta), desde, hasta)
            if datos:
                previo = por_sensor.setdefault(sensor, ({}, f))
                previo[0].update(datos)
        if not por_sensor:
            return {}, 0
        return max(por_sensor.values(), key=lambda x: len(x[0]))

    def ultimo(self, red, estacion):
        """Instante de la última muestra recibida de la estación."""
        por_dia = {}
        for ruta in glob.iglob(os.path.join(self.raiz, "*", red, estacion, "*.D", "*")):
            partes = ruta.rsplit(".", 2)
            if len(partes) == 3 and partes[1].isdigit() and partes[2].isdigit():
                por_dia.setdefault((int(partes[1]), int(partes[2])), []).append(ruta)
        ahora = time.time() + 86400
        for dia in sorted(por_dia, reverse=True):
            fin = 0
            for ruta in por_dia[dia]:
                with open(ruta, "rb") as f:
                    f.seek(0, os.SEEK_END)
                    f.seek(max(0, f.tell() - 64 * 512))
                    cola = f.read()
                for p, h in registros(cola):
                    if h[1] and h[0] < ahora:
                        fin = max(fin, h[0] + h[2] / h[1])
            if fin:
                return fin
        return None


# ---------- inventario ----------

def consulta(base, sql):
    salida = subprocess.run(["mysql", "-N", "-B", base, "-e", sql], stdout=subprocess.PIPE, check=True, universal_newlines=True).stdout
    return [[None if c == "NULL" else c for c in linea.split("\t")] for linea in salida.splitlines()]


def epoca(texto, defecto):
    if not texto:
        return defecto
    return datetime.strptime(texto[:19], "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc).timestamp()


def inventario(base):
    """Estaciones vigentes y la sensibilidad de cada canal (cuentas por m/s²) en cada época."""
    estaciones = {}
    for red, codigo, lat, lon, lugar in consulta(base, "select n.code, s.code, s.latitude, s.longitude, s.description from Station s join Network n on n._oid=s._parent_oid where s.end is null order by s.start"):
        estaciones[codigo] = {"codigo": codigo, "red": red, "latitud": float(lat), "longitud": float(lon), "lugar": lugar or ""}
    sensibilidad = {}
    sql = (
        "select s.code, st.code, st.gain, st.gainUnit, st.start, st.end from Stream st "
        "join SensorLocation l on l._oid=st._parent_oid join Station s on s._oid=l._parent_oid"
    )
    for codigo, canal, ganancia, unidad, inicio, fin in consulta(base, sql):
        if ganancia and float(ganancia) and (unidad or "").upper() == "M/S**2" and canal in ("HNE", "HNN"):
            sensibilidad.setdefault((codigo, canal), []).append((epoca(inicio, 0), epoca(fin, 4e9), float(ganancia)))
    return estaciones, sensibilidad


# ---------- sismos ----------

def kilometros(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


def sismos_usgs(desde):
    vistos = {}
    for radio, magnitud in CONSULTAS:
        q = {"format": "geojson", "starttime": desde, "latitude": CENTRO[0], "longitude": CENTRO[1], "maxradiuskm": radio, "minmagnitude": magnitud, "eventtype": "earthquake", "orderby": "time"}
        with urllib.request.urlopen(USGS + "?" + urllib.parse.urlencode(q), timeout=90) as r:
            for x in json.load(r)["features"]:
                p, (lon, lat, prof) = x["properties"], x["geometry"]["coordinates"]
                vistos[x["id"]] = {
                    "id": x["id"], "t": p["time"] / 1000, "magnitud": p["mag"], "tipo": p.get("magType") or "",
                    "latitud": lat, "longitud": lon, "profundidad": prof or 0, "lugar": p.get("place") or "",
                }
    return sorted(vistos.values(), key=lambda s: -s["t"])


def lecturas(archivo, sismo, estaciones, sensibilidad):
    """Aceleración máxima horizontal en cada estación, en cm/s², con el ruido que había antes del sismo."""
    salida = []
    t0 = sismo["t"]
    for e in estaciones.values():
        d = kilometros((sismo["latitud"], sismo["longitud"]), (e["latitud"], e["longitud"]))
        r = math.hypot(d, sismo["profundidad"])
        # Desde que puede llegar la primera onda hasta un minuto después de la segunda.
        llega, termina = t0 + r / 9.0, t0 + r / 3.2 + 60
        mejor = None
        for canal in ("HNE", "HNN"):
            ganancia = next((g for a, b, g in sensibilidad.get((e["codigo"], canal), []) if a <= t0 < b), None)
            if not ganancia:
                continue
            muestras, f = archivo.muestras(e["red"], e["codigo"], canal, t0 - ANTES, termina)
            if not f:
                continue
            antes = [x for k, x in muestras.items() if k / f < t0]
            durante = [x for k, x in muestras.items() if k / f >= llega]
            if len(antes) < 0.5 * ANTES * f or len(durante) < 0.8 * (termina - llega) * f:
                continue
            base = sum(antes) / len(antes)
            pico = max(abs(x - base) for x in durante) / ganancia * 100
            ruido = max(abs(x - base) for x in antes) / ganancia * 100
            if not ruido:
                continue  # señal plana: el canal no está midiendo
            if not mejor or pico > mejor["pga"]:
                mejor = {"estacion": e["codigo"], "pga": round(pico, 4), "ruido": round(ruido, 4)}
        if mejor:
            salida.append(mejor)
    return salida


def resumen(cfg, desde):
    estaciones, sensibilidad = inventario(cfg["BASE"])
    archivo = Archivo(cfg["ARCHIVO"])
    for e in estaciones.values():
        fin = archivo.ultimo(e["red"], e["codigo"])
        e["ultimo"] = utc(fin) if fin else None
    cache_ruta = os.path.join(cfg["ESTADO"], "lecturas.json")
    try:
        with open(cache_ruta) as f:
            cache = json.load(f)
    except (OSError, ValueError):
        cache = {}
    ahora = time.time()
    catalogo = sismos_usgs(desde)
    faltan = [s for s in catalogo if s["id"] not in cache or ahora - s["t"] < DIAS_RECALCULO * 86400 or abs(cache[s["id"]]["t"] - s["t"]) > 2]
    os.makedirs(cfg["ESTADO"], exist_ok=True)

    def guardar():
        with open(cache_ruta + ".tmp", "w") as f:
            json.dump(cache, f)
        os.replace(cache_ruta + ".tmp", cache_ruta)

    if len(faltan) > 5:
        print("Catálogo: %d sismos; por calcular: %d." % (len(catalogo), len(faltan)), flush=True)
    for i, s in enumerate(faltan, 1):
        cache[s["id"]] = {"t": s["t"], "lecturas": lecturas(archivo, s, estaciones, sensibilidad)}
        # Se guarda por el camino: si se interrumpe, la siguiente vez sigue donde iba.
        if i % 5 == 0 or i == len(faltan):
            guardar()
            if len(faltan) > 5:
                print("  %d de %d (%.0f s)" % (i, len(faltan), time.time() - ahora), flush=True)
    sismos = []
    for s in catalogo:
        t = s.pop("t")
        sismos.append(dict(s, fecha=utc(t), lecturas=cache[s["id"]]["lecturas"]))
    return {"version": 1, "generado": utc(ahora), "desde": desde, "estaciones": list(estaciones.values()), "sismos": sismos}


def configuracion(ruta):
    cfg = {"ARCHIVO": "", "BASE": "seiscomp", "ESTADO": "/var/lib/sic-sismos", "SIC_URL": "", "SIC_IP": "", "SIC_TOKEN": ""}
    if os.path.exists(ruta):
        with open(ruta) as f:
            for linea in f:
                k, _, v = linea.strip().partition("=")
                if k in cfg:
                    cfg[k] = v.strip().strip('"').strip("'")
    for k in cfg:
        cfg[k] = os.environ.get(k, cfg[k])
    if not cfg["ARCHIVO"]:
        halladas = sorted(glob.glob("/home/*/seiscomp/var/lib/archive"))
        cfg["ARCHIVO"] = halladas[0] if halladas else ""
    if not os.path.isdir(cfg["ARCHIVO"]):
        sys.exit("No se encontró el archivo de señales: indique ARCHIVO= en " + ruta)
    return cfg


def enviar(cfg, datos):
    """Se envía con curl: el token va por la entrada estándar, no en la línea de órdenes."""
    if not cfg["SIC_URL"] or not cfg["SIC_TOKEN"]:
        sys.exit("Faltan SIC_URL y SIC_TOKEN en la configuración.")
    ruta = os.path.join(cfg["ESTADO"], "envio.json")
    with open(ruta, "w") as f:
        json.dump(datos, f, separators=(",", ":"))
    orden = ["curl", "-sS", "--connect-timeout", "20", "--max-time", "120", "-K", "-", "-H", "Content-Type: application/json", "--data-binary", "@" + ruta, "-w", "\n%{http_code}"]
    if cfg["SIC_IP"]:
        u = urllib.parse.urlsplit(cfg["SIC_URL"])
        orden += ["--resolve", "%s:%d:%s" % (u.hostname, u.port or 443, cfg["SIC_IP"])]
    orden.append(cfg["SIC_URL"])
    r = subprocess.run(orden, input='header = "Authorization: Bearer %s"\n' % cfg["SIC_TOKEN"], stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)
    cuerpo, _, estado = r.stdout.rpartition("\n")
    if r.returncode or estado != "200":
        sys.exit("La plataforma no recibió los datos (HTTP %s). %s %s" % (estado or "-", cuerpo[:200], r.stderr.strip()[:200]))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--conf", default="/root/.sic-sismos.conf")
    ap.add_argument("--probar", action="store_true", help="calcula y muestra un resumen, sin enviar")
    ap.add_argument("--desde", default=DESDE)
    a = ap.parse_args()
    cfg = configuracion(a.conf)
    inicio = time.time()
    datos = resumen(cfg, a.desde)
    con = sum(1 for s in datos["sismos"] if s["lecturas"])
    print("%s  %d estaciones, %d sismos (%d con registro) en %.0f s" % (datos["generado"], len(datos["estaciones"]), len(datos["sismos"]), con, time.time() - inicio))
    if a.probar:
        for e in datos["estaciones"]:
            print("  %-6s %s  última señal %s" % (e["codigo"], e["red"], e["ultimo"]))
        for s in datos["sismos"][:5]:
            print("  %s M%.1f %s: %s" % (s["fecha"], s["magnitud"], s["lugar"], ", ".join("%s %.2f" % (x["estacion"], x["pga"]) for x in s["lecturas"])))
        return
    enviar(cfg, datos)
    print("Enviado.")


if __name__ == "__main__":
    main()
