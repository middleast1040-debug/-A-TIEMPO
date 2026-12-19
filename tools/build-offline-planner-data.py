#!/usr/bin/env python3
"""Genera public/data/gtfs-planner.json v2: datos COMPACTOS y COMPLETOS
para el motor offline del planeador (src/services/offlinePlannerService.ts).

Fuente: el GTFS oficial directo (no el catálogo resumido):
    python3 tools/build-offline-planner-data.py [--gtfs /tmp/gtfs-duna/GTFS.zip]
                                                [--date 2026-12-19]
tools/build-gtfs-data.py lo invoca con el mismo --gtfs/--date.

Qué trae v2 (antes v1: solo 794 sentidos principales y frecuencia
estimada por tipo de servicio):
  - TODOS los patrones del feed: 1.513 variantes únicas código+secuencia
    (recorridos cortos y variantes de fin de semana incluidos), cada
    una con sus días reales de operación.
  - Primera y última salida POR PATRÓN y tipo de día, derivadas de
    stop_times (la primera salida de cada viaje).
  - Frecuencia REAL por patrón y tipo de día: mediana de los intervalos
    entre salidas consecutivas de ese patrón en stop_times. No es
    estimación por tipo; la espera sigue siendo headway/2 (estimada).
  - Tipo de día 3 = FESTIVO: calendar_dates.txt del feed añade el
    servicio de domingo (service_id 4) en los festivos de 2026 y retira
    los demás, así que el patrón que opera el domingo opera el festivo
    con el mismo horario. Se deriva de calendar_dates, no se asume:
    un servicio entra al tier festivo solo si el feed lo añade en
    fechas festivas.

Formato compacto (arrays posicionales, coordenadas enteras x1e5):
  {
    "v": 2, "generated": "...", "source": "...",
    "kinds": ["troncal","dual","zonal","alimentador","complementario","especial"],
    "stops":  [[code, name, latE5, lonE5], ...],           # únicas
    "routes": [[code, longName, kindIdx,
                [[label, [stopIdx, ...], [days],          # TODAS las variantes
                  [first0,first1,first2,first3],           # min o null
                  [last0,last1,last2,last3],
                  [headway0,headway1,headway2,headway3]], ...],
                [first ruta x4], [last ruta x4], headwayRuta], ...]
  }
  days: 0=lun-vie, 1=sábado, 2=domingo, 3=festivo.

Clasificación por tipo: misma regla verificada de gtfsCatalogService
(fracción de paradas de estación en el patrón principal para
letra+2 dígitos).
"""
import argparse
import collections
import csv
import io
import json
import os
import re
import statistics
import sys
import zipfile
from array import array
from datetime import date

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "public", "data")
GTFS_URL = "https://gtfs.transmilenio.gov.co/GTFS.zip"
SOURCE = f"GTFS oficial TransMilenio ({GTFS_URL})"

KINDS = ["troncal", "dual", "zonal", "alimentador", "complementario", "especial"]
STATION_RE = re.compile(r"\s[A-E] - \d|Portal| T\d|Est\.")
KNOWN_DUAL = {"M82", "M86", "K86", "D81", "L81"}
# Solo respaldo si un patrón tiene un único viaje (sin intervalos que
# medir): frecuencia por tipo, como en v1. CABLE sale de frequencies.txt.
BASE_HEADWAY = {
    "troncal": 5, "dual": 8, "zonal": 12,
    "alimentador": 10, "complementario": 12, "especial": 15,
}


def read_csv(zf, name):
    return list(csv.DictReader(io.TextIOWrapper(zf.open(name), encoding="utf-8-sig")))


def classify(code, main_stop_names):
    if code == "CABLE":
        return "troncal"
    if re.match(r"^\d+-\d+[A-Z]?$", code):
        return "alimentador"
    if re.match(r"^\d$", code):
        return "troncal"
    if re.match(r"^SE\d+[A-Z]?$", code):
        return "especial"
    if re.match(r"^TC\d+[A-Z]?$", code):
        return "complementario"
    if code in KNOWN_DUAL:
        return "dual"
    if re.match(r"^[A-Z]{1,2}\d{1,2}[A-Z]?$", code) or "-" in code:
        frac = (
            sum(1 for n in main_stop_names if STATION_RE.search(n)) / len(main_stop_names)
            if main_stop_names else 0
        )
        if frac >= 0.75:
            return "troncal"
        if frac >= 0.2:
            return "dual"
        return "zonal"
    return "zonal"


def service_tiers(calendar, holiday_added):
    """service_id -> {tiers}: 0=lun-vie, 1=sáb, 2=dom, 3=festivo.

    El tier festivo solo entra si calendar_dates añade ese servicio en
    fechas festivas (en el feed vigente: el servicio de domingo)."""
    tiers = {}
    for sid, row in calendar.items():
        t = set()
        if any(row.get(d) == "1" for d in
               ("monday", "tuesday", "wednesday", "thursday", "friday")):
            t.add(0)
        if row.get("saturday") == "1":
            t.add(1)
        if row.get("sunday") == "1":
            t.add(2)
        if sid in holiday_added:
            t.add(3)
        tiers[sid] = t
    return tiers


def headway_of(departures, fallback):
    """Frecuencia real: mediana de intervalos entre salidas del patrón."""
    ds = sorted(departures)
    gaps = [b - a for a, b in zip(ds, ds[1:]) if 0 < b - a <= 120]
    if not gaps:
        return fallback
    return max(2, min(60, round(statistics.median(gaps))))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gtfs", default="/tmp/gtfs-duna/GTFS.zip")
    ap.add_argument("--date", default=date.today().isoformat())
    args = ap.parse_args()

    zf = zipfile.ZipFile(args.gtfs)
    stops = read_csv(zf, "stops.txt")
    routes = read_csv(zf, "routes.txt")
    trips = read_csv(zf, "trips.txt")
    calendar = {r["service_id"]: r for r in read_csv(zf, "calendar.txt")}
    holiday_added = set()
    try:
        for r in read_csv(zf, "calendar_dates.txt"):
            if r["exception_type"] == "1":
                holiday_added.add(r["service_id"])
    except KeyError:
        pass
    tiers_of = service_tiers(calendar, holiday_added)

    stop_idx = {s["stop_id"]: i for i, s in enumerate(stops)}
    route_code = {r["route_id"]: r["route_short_name"] for r in routes}
    trip_info = {t["trip_id"]: (route_code[t["route_id"]], t["service_id"])
                 for t in trips}

    # frequencies.txt: hoy solo el CABLE. Sus viajes en stop_times son
    # un único viaje fantasma (6:00); la ventana y frecuencia reales
    # vienen aquí. (código, tier) -> [inicio, fin, headway ponderado]
    freq_window = {}
    try:
        for r in read_csv(zf, "frequencies.txt"):
            code, sid = trip_info[r["trip_id"]]
            start = int(r["start_time"][:2]) * 60 + int(r["start_time"][3:5])
            end = int(r["end_time"][:2]) * 60 + int(r["end_time"][3:5])
            headway = int(r["headway_secs"]) / 60
            for tier in tiers_of.get(sid, ()):
                w = freq_window.setdefault((code, tier), [start, end, 0.0, 0])
                w[0] = min(w[0], start)
                w[1] = max(w[1], end)
                w[2] += headway * (end - start)
                w[3] += end - start
    except KeyError:
        pass

    # --- stop_times en streaming: patrón y primera salida por viaje ---
    seqs = {}
    min_dep = {}
    fh = zf.open("stop_times.txt")
    fh.readline()
    for line in fh:
        p = line.split(b",")
        tid = p[0].decode()
        arr = seqs.get(tid)
        if arr is None:
            arr = seqs[tid] = array("I")
        arr.append(int(p[4]) * 100000 + stop_idx[p[3].decode()])
        dep = p[2]
        minutes = int(dep[:2]) * 60 + int(dep[3:5])
        if tid not in min_dep or minutes < min_dep[tid]:
            min_dep[tid] = minutes

    # --- patrones completos: (código, secuencia) -> salidas por tier ---
    # El tier festivo comparte las salidas del servicio añadido en
    # festivos (mismo horario que su día base en el feed).
    patterns = {}  # (code, seq) -> [ [deps tier0], [tier1], [tier2], [tier3] ]
    for tid, arr in seqs.items():
        seq = tuple(x % 100000 for x in sorted(arr))
        code, sid = trip_info[tid]
        entry = patterns.get((code, seq))
        if entry is None:
            entry = patterns[(code, seq)] = [[], [], [], []]
        for tier in tiers_of.get(sid, ()):
            entry[tier].append(min_dep[tid])
    del seqs

    by_code = collections.defaultdict(list)
    for (code, seq), deps in patterns.items():
        by_code[code].append((seq, deps))

    long_name = {}
    for r in routes:
        long_name.setdefault(r["route_short_name"], r["route_long_name"])

    out_stops = []
    out_stop_index = {}

    def idx(stop_i):
        if stop_i not in out_stop_index:
            s = stops[stop_i]
            out_stop_index[stop_i] = len(out_stops)
            out_stops.append([
                s["stop_code"] or s["stop_name"], s["stop_name"],
                round(float(s["stop_lat"]) * 100000),
                round(float(s["stop_lon"]) * 100000),
            ])
        return out_stop_index[stop_i]

    out_routes = []
    kind_counts = {}
    total_dirs = 0
    for code in sorted(by_code):
        # Patrón principal = el de más viajes (para clasificar el tipo).
        variants = sorted(
            by_code[code],
            key=lambda sd: (-sum(len(d) for d in sd[1][:3]), sd[0]),
        )
        main_names = [stops[i]["stop_name"] for i in variants[0][0]]
        kind = classify(code, main_names)
        kind_counts[kind] = kind_counts.get(kind, 0) + 1
        fallback = 2 if code == "CABLE" else BASE_HEADWAY[kind]

        directions = []
        route_first = [None] * 4
        route_last = [None] * 4
        for seq, deps in variants:
            days = [t for t in range(4) if deps[t]]
            first = [min(deps[t]) if deps[t] else None for t in range(4)]
            last = [max(deps[t]) if deps[t] else None for t in range(4)]
            headway = [
                headway_of(deps[t], fallback) if deps[t] else None
                for t in range(4)
            ]
            for t in range(4):
                w = freq_window.get((code, t))
                if w and deps[t]:
                    first[t], last[t] = w[0], w[1]
                    headway[t] = max(2, round(w[2] / w[3])) if w[3] else fallback
            for t in range(4):
                if first[t] is not None and (
                        route_first[t] is None or first[t] < route_first[t]):
                    route_first[t] = first[t]
                if last[t] is not None and (
                        route_last[t] is None or last[t] > route_last[t]):
                    route_last[t] = last[t]
            directions.append([
                f"hacia {stops[seq[-1]]['stop_name']}",
                [idx(i) for i in seq],
                days, first, last, headway,
            ])
        total_dirs += len(directions)
        # Frecuencia de ruta (respaldo/UI): la del patrón principal.
        route_headway = directions[0][5][0] or fallback
        out_routes.append([
            code, long_name.get(code, ""), KINDS.index(kind),
            directions, route_first, route_last, route_headway,
        ])

    out = {
        "v": 2,
        "generated": args.date,
        "source": SOURCE,
        "kinds": KINDS,
        "stops": out_stops,
        "routes": out_routes,
    }
    os.makedirs(DATA, exist_ok=True)
    path = os.path.join(DATA, "gtfs-planner.json")
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))

    entries = sum(len(d[1]) for r in out_routes for d in r[3])
    print(f"planeador v2: rutas {len(out_routes)} · variantes {total_dirs} · "
          f"paradas únicas {len(out_stops)} · entradas {entries}")
    print("tipos:", kind_counts)
    print(f"{path}: {os.path.getsize(path) / 1024:.0f} KB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
