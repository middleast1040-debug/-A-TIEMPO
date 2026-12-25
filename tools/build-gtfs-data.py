#!/usr/bin/env python3
"""Regenera los datos GTFS compactos de D' UNA desde el GTFS oficial.

Uso:
    python3 tools/build-gtfs-data.py [--gtfs /tmp/gtfs-duna/GTFS.zip]
                                     [--date 2026-12-19] [--download]

Sin --gtfs usa /tmp/gtfs-duna/GTFS.zip; con --download lo baja de
https://gtfs.transmilenio.gov.co/GTFS.zip (fuente oficial, ~111 MB).

Genera en public/data/:
  - bogota-stops.json          paraderos con código oficial
  - gtfs-route-stops.json      rutas, sentidos y paradas ordenadas
  - gtfs-stop-routes.json      código de paradero -> rutas que paran
  - gtfs-route-map.json        route_id <-> código (proxy /api/vehicles)
  - gtfs-first-departures.json primera salida por ruta y tipo de día
  - gtfs-last-departures.json  última salida por ruta y tipo de día
  - gtfs-manifest.json         manifiesto versionado (versión, fecha,
                               hash SHA-256 y bytes por archivo) para la
                               actualización automática en la app
Y luego tools/build-offline-planner-data.py regenera gtfs-planner.json
v2 directo del GTFS (todas las variantes, frecuencia real por patrón,
festivo como tier 3 desde calendar_dates; este script lo invoca al
final y reescribe el manifiesto con su hash). El catálogo
gtfs-route-stops.json conserva los sentidos principales para la UI;
gtfs-stop-routes.json sí sale de TODOS los patrones, para que ningún
paradero servido quede sin rutas.

Sentidos: patrón principal de viajes de lunes a viernes por código
(patrones con >=20 % de los viajes del patrón más frecuente); si un
código no opera entre semana se usa el de sábado y luego el de domingo
(ej. K63, solo sábados). Si el patrón de sábado/domingo pasa por
estaciones que el de semana no toca (ej. C19/F19/Z63 por la Av. 68
desde el 19-dic-2026, que en el GTFS viene como servicio de sábado),
se añade como sentido extra con su campo `days` ([0]=lun-vie,
[1]=sábado, [2]=domingo) y la etiqueta lo dice («· sábados»); el
sentido base deja de aplicar ese día. Nunca se inventan rutas: si el
GTFS no trae P85/M85 sueltas, no aparecen.
"""
import argparse
import collections
import csv
import hashlib
import io
import json
import os
import subprocess
import sys
import urllib.request
import zipfile
from array import array
from datetime import date

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "public", "data")
GTFS_URL = "https://gtfs.transmilenio.gov.co/GTFS.zip"
SOURCE = f"GTFS oficial TransMilenio ({GTFS_URL})"
DATA_FILES = [
    "bogota-stops.json",
    "gtfs-route-stops-1.json",
    "gtfs-route-stops-2.json",
    "gtfs-route-stops-3.json",
    "gtfs-route-stops-4.json",
    "gtfs-stop-routes.json",
    "gtfs-route-map.json",
    "gtfs-first-departures.json",
    "gtfs-last-departures.json",
    "gtfs-planner.json",
]
DAY_LABEL = {0: "lun a vie", 1: "sábados", 2: "domingos"}


def read_csv(zf, name):
    return list(csv.DictReader(io.TextIOWrapper(zf.open(name), encoding="utf-8-sig")))


def tier_of(service, calendar):
    """Tier principal: 0=lun-vie, 1=sábado, 2=domingo (calendar.txt)."""
    row = calendar.get(service, {})
    if any(row.get(d) == "1" for d in
           ("monday", "tuesday", "wednesday", "thursday", "friday")):
        return 0
    if row.get("saturday") == "1":
        return 1
    return 2


def service_tiers(calendar, holiday_added):
    """service_id -> {tiers} con 3=festivo.

    El tier festivo solo entra si calendar_dates.txt añade ese servicio
    en fechas festivas (en el feed vigente, el servicio de domingo:
    opera el festivo con horario de domingo, derivado del feed)."""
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


def label_time(minutes):
    h, m = divmod(minutes, 60)
    suffix = "a. m." if h % 24 < 12 else "p. m."
    h12 = h % 12 or 12
    return f"{h12}:{m:02d} {suffix}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gtfs", default="/tmp/gtfs-duna/GTFS.zip")
    ap.add_argument("--date", default=date.today().isoformat())
    ap.add_argument("--download", action="store_true")
    args = ap.parse_args()

    # Snapshot previo: si el contenido real no cambió (solo la fecha
    # "generated" incrustada), se restaura y no se dispara actualización
    # falsa ni subida diaria.
    prev_manifest_path = os.path.join(DATA, "gtfs-manifest.json")
    prev_version = None
    prev_blobs = {}
    if os.path.exists(prev_manifest_path):
        try:
            prev_version = json.load(open(prev_manifest_path, encoding="utf-8")).get("version")
        except Exception:
            prev_version = None
    for name in DATA_FILES + ["gtfs-manifest.json", "gtfs-route-stops.json"]:
        path = os.path.join(DATA, name)
        if os.path.exists(path):
            prev_blobs[name] = open(path, "rb").read()

    if args.download:
        os.makedirs(os.path.dirname(args.gtfs), exist_ok=True)
        print(f"descargando {GTFS_URL} …")
        urllib.request.urlretrieve(GTFS_URL, args.gtfs)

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
    stop_by_id = {s["stop_id"]: s for s in stops}
    stop_idx = {s["stop_id"]: i for i, s in enumerate(stops)}
    route_code = {r["route_id"]: r["route_short_name"] for r in routes}
    trip_info = {t["trip_id"]: (t["route_id"], t["service_id"]) for t in trips}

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
    patterns = {
        tid: tuple(x % 100000 for x in sorted(arr)) for tid, arr in seqs.items()
    }
    del seqs

    # --- patrones principales por código y tipo de día ---
    by_code_tier = collections.defaultdict(collections.Counter)
    for tid, seq in patterns.items():
        rid, sid = trip_info[tid]
        by_code_tier[(route_code[rid], tier_of(sid, calendar))][seq] += 1

    def main_patterns(code, tier):
        counter = by_code_tier.get((code, tier))
        if not counter:
            return []
        top = max(counter.values())
        chosen = [s for s, n in counter.items() if n >= 0.2 * top]
        # orden estable: más viajes primero, luego secuencia
        return sorted(chosen, key=lambda s: (-counter[s], s))

    routes_by_code = collections.defaultdict(list)
    for r in routes:
        routes_by_code[r["route_short_name"]].append(r)

    def stop_json(i):
        s = stops[i]
        return {
            "stop_id": s["stop_id"],
            "code": s["stop_code"] or s["stop_name"],
            "name": s["stop_name"],
            "lat": round(float(s["stop_lat"]), 6),
            "lon": round(float(s["stop_lon"]), 6),
        }

    catalog = {}
    for code in sorted(routes_by_code):
        # El feed a veces anuncia una ruta en routes.txt antes de que
        # tenga viajes (ej. B401/F401 el 25-dic-2026): sin patrones no
        # hay sentidos que publicar; se omite y entrará sola cuando el
        # GTFS traiga sus viajes. Nunca tumbar toda la actualización.
        base_tier = next(
            (t for t in range(3) if main_patterns(code, t)), None)
        if base_tier is None:
            print(f"  {code}: en routes.txt sin viajes todavía, se omite")
            continue
        base = main_patterns(code, base_tier)
        base_stops = {i for seq in base for i in seq}
        operating = {t for t in range(3) if (code, t) in by_code_tier}
        directions = []  # [seq, days(set), suffix]
        for seq in base:
            directions.append([seq, set(operating), ""])
        # Sentidos extra de otro tipo de día que tocan estaciones nuevas
        for tier in range(3):
            if tier == base_tier:
                continue
            for seq in main_patterns(code, tier):
                if seq in base:
                    continue
                new_station_stops = [
                    i for i in seq
                    if i not in base_stops and stops[i]["parent_station"]
                ]
                if len(new_station_stops) < 2:
                    continue
                directions.append([seq, {tier}, f" · {DAY_LABEL[tier]}"])
                # el sentido base hacia el mismo destino no aplica ese día
                dest = stops[seq[-1]]["stop_name"]
                for entry in directions[:-1]:
                    if stops[entry[0][-1]]["stop_name"] == dest:
                        entry[1].discard(tier)
        # etiqueta de días del sentido base si perdió algún día
        out_dirs = []
        for idx, (seq, days, suffix) in enumerate(directions):
            if not suffix and days != {0, 1, 2} and len(directions) > 1:
                suffix = " · " + " y ".join(DAY_LABEL[d] for d in sorted(days))
            out_dirs.append({
                "id": str(idx),
                "label": f"hacia {stops[seq[-1]]['stop_name']}{suffix}",
                "days": sorted(days),
                "stops": [stop_json(i) for i in seq],
            })
        # route_id representativo: el de más viajes del tipo de día base
        trip_counts = collections.Counter()
        for t in trips:
            if route_code[t["route_id"]] == code and \
                    tier_of(t["service_id"], calendar) == base_tier:
                trip_counts[t["route_id"]] += 1
        rep_id = trip_counts.most_common(1)[0][0]
        rep = next(r for r in routes_by_code[code] if r["route_id"] == rep_id)
        catalog[code] = {
            "route_id": rep_id,
            "short_name": code,
            "long_name": rep["route_long_name"],
            "directions": out_dirs,
        }

    # --- primera / última salida por código y tipo de día ---
    # Incluye "holiday": el servicio que calendar_dates añade en
    # festivos (hoy el de domingo, mismo horario; si el feed lo cambia,
    # la actualización automática lo captura).
    first = collections.defaultdict(dict)
    last = collections.defaultdict(dict)
    for tid, minutes in min_dep.items():
        rid, sid = trip_info[tid]
        code = route_code[rid]
        for tier in tiers_of.get(sid, ()):
            day = ("weekday", "saturday", "sunday", "holiday")[tier]
            if day not in first[code] or minutes < first[code][day]:
                first[code][day] = minutes
            if day not in last[code] or minutes > last[code][day]:
                last[code][day] = minutes

    def departures_json(table):
        return {
            code: {
                day: {"label": label_time(m), "min": m}
                for day, m in sorted(days.items())
            }
            for code, days in sorted(table.items())
        }

    # --- paraderos oficiales y rutas por paradero ---
    official = [
        [s["stop_code"], s["stop_id"], s["stop_name"],
         round(float(s["stop_lat"]), 6), round(float(s["stop_lon"]), 6)]
        for s in stops
        if s["stop_code"] and s["stop_name"] and s["stop_lat"] and s["stop_lon"]
    ]
    # Rutas por paradero desde TODOS los patrones del feed (no solo los
    # sentidos principales del catálogo): así los paraderos que solo
    # sirven variantes cortas o de fin de semana también listan su ruta.
    stop_routes = collections.defaultdict(set)
    for (code, _tier), counter in by_code_tier.items():
        for seq in counter:
            for i in seq:
                if stops[i]["stop_code"]:
                    stop_routes[stops[i]["stop_code"]].add(code)

    route_map = {
        "codeToRouteIds": {
            code: sorted(r["route_id"] for r in rs)
            for code, rs in sorted(routes_by_code.items())
        },
        "routeIdToCode": {r["route_id"]: r["route_short_name"] for r in routes},
        "routeIdToLongName": {r["route_id"]: r["route_long_name"] for r in routes},
    }

    outputs = {
        "bogota-stops.json": {
            "generated": args.date, "source": GTFS_URL,
            "count": len(official), "stops": official,
        },
        **{
            f"gtfs-route-stops-{i + 1}.json": {
                "generated": args.date, "source": SOURCE,
                "count": len(catalog),
                "routes": dict(list(catalog.items())[i * ((len(catalog) + 3) // 4):(i + 1) * ((len(catalog) + 3) // 4)]),
            }
            for i in range(4)
        },
        "gtfs-stop-routes.json": {
            code: sorted(codes) for code, codes in sorted(stop_routes.items())
        },
        "gtfs-route-map.json": route_map,
        "gtfs-first-departures.json": departures_json(first),
        "gtfs-last-departures.json": departures_json(last),
    }
    os.makedirs(DATA, exist_ok=True)
    for name, payload in outputs.items():
        with open(os.path.join(DATA, name), "w", encoding="utf-8") as fh:
            json.dump(payload, fh, ensure_ascii=False, separators=(",", ":"))

    # planeador offline completo (v2: todas las variantes, frecuencia
    # real y festivos, directo del GTFS)
    subprocess.run(
        [sys.executable,
         os.path.join(ROOT, "tools", "build-offline-planner-data.py"),
         "--gtfs", args.gtfs, "--date", args.date],
        check=True,
    )

    # --- manifiesto versionado para actualización automática ---
    files = {}
    for name in DATA_FILES:
        path = os.path.join(DATA, name)
        blob = open(path, "rb").read()
        files[name] = {
            "sha256": hashlib.sha256(blob).hexdigest(),
            "bytes": len(blob),
        }
    manifest = {
        "version": args.date,
        "generated": args.date,
        "source": SOURCE,
        "routeCount": len(catalog),
        "stopCount": len(official),
        "files": files,
    }
    # ¿Cambió algo real? Normaliza la fecha generated nueva -> previa.
    if prev_version and prev_version != args.date:
        unchanged = True
        for name in DATA_FILES:
            blob = open(os.path.join(DATA, name), "rb").read()
            norm = blob.replace(
                f'"generated":"{args.date}"'.encode(),
                f'"generated":"{prev_version}"'.encode(),
            ).replace(
                f'"generated": "{args.date}"'.encode(),
                f'"generated": "{prev_version}"'.encode(),
            )
            if norm != prev_blobs.get(name):
                unchanged = False
                break
        if unchanged:
            for name, blob in prev_blobs.items():
                with open(os.path.join(DATA, name), "wb") as fh:
                    fh.write(blob)
            print(f"sin cambios reales vs {prev_version}: manifiesto y datos "
                  f"quedan en {prev_version} (no subir)")
            return 0

    with open(os.path.join(DATA, "gtfs-manifest.json"), "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, ensure_ascii=False, indent=2)

    total_dirs = sum(len(e["directions"]) for e in catalog.values())
    print(f"rutas {len(catalog)} · sentidos {total_dirs} · "
          f"paraderos {len(official)} · fecha {args.date}")
    for code in ("C19", "F19", "K63", "P85", "M85"):
        entry = catalog.get(code)
        if entry:
            for d in entry["directions"]:
                print(f"  {code} [{d['label']}] {len(d['stops'])} paradas: "
                      + " → ".join(s["name"] for s in d["stops"]))
        else:
            print(f"  {code}: no viene en el GTFS (no se inventa)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
