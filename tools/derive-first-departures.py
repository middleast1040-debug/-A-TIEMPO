#!/usr/bin/env python3
"""Deriva las PRIMERAS y ULTIMAS salidas por ruta y tipo de dia desde el GTFS
oficial de TransMilenio (Bogota).

Regenerar (desde la raiz del repo ~/workspace/nuzun-fix):
    python3 tools/derive-first-departures.py

    --gtfs RUTA   ZIP del GTFS (defecto: /tmp/gtfs-duna/GTFS.zip)
    --write-last  Ademas de las primeras, sobrescribe
                  public/data/gtfs-last-departures.json con las ultimas
                  regeneradas (por defecto NO se toca: la copia regenerada
                  solo se escribe en /tmp para validar).

Que hace
--------
Para cada viaje (trip), su salida es el departure_time MINIMO de sus
stop_times, es decir, la salida de su primera parada (el origen). Se agrupa
por ruta (route_short_name) y tipo de dia:

    weekday  = servicios con algun dia lun-vie activo en calendar.txt
    saturday = servicios con saturday = 1
    sunday   = servicios con sunday = 1

Primera salida de la ruta/dia = MINIMO de las salidas de sus viajes;
ultima salida = MAXIMO de las salidas de sus viajes. Ruta/dia sin viajes
queda AUSENTE del JSON (sin entrada), igual que en gtfs-last-departures.json.

OJO: la "ultima salida" es la salida del ULTIMO VIAJE DESDE SU ORIGEN
(maximo de los minimos por viaje), NO el maximo departure_time de todas las
stop_times: ese maximo seria la llegada del ultimo viaje a su destino
(ej. ruta 1 lun-vie: ultimo viaje sale 11:00 p. m. y llega 11:26 p. m.; la
ultima salida es 11:00 p. m.). Es la definicion que reproduce el archivo
existente de ultimas salidas entrada por entrada (validacion abajo).

Formato de salida (identico al de ultimas salidas):
    {"B18": {"weekday": {"label": "11:00 p. m.", "min": 1380}, ...}, ...}
    `min` = minutos desde las 00:00 del dia de servicio; puede pasar de 1440
    (ej. 1470 = 12:30 a. m. del dia siguiente). La etiqueta es espanol 12 h
    ("8:00 p. m.", "12:30 a. m."): hora sin cero inicial, minutos con 2
    digitos, "a. m." / "p. m." con puntos y espacio. Los segundos de los
    horarios GTFS se truncan (no se redondean).

Sobre calendar_dates.txt: NO se aplica. Solo trae excepciones de festivos de
2026 (19 fechas: en festivo se ANade el servicio domingo (id 4) y se QUITAN
los demas servicios). Los buckets weekday/saturday/sunday describen el
patron regular, no fechas concretas; aplicar las excepciones exigiria un
modelo por fecha, no por tipo de dia. El archivo de ultimas salidas se genero
con el mismo criterio (calendario base), por eso la validacion de abajo lo
reproduce.

Sobre frequencies.txt: NO se usa para el calculo, solo se reporta. Solo trae
los 14 viajes del cable (TransMiCable, route_short_name CABLE), y sus
stop_times son una plantilla identica para todos (06:00 -> 06:22), mientras
que frequencies.txt dice que el servicio real es lun-vie/sab 04:30-22:15 y
dom 05:30-21:15. El archivo existente de ultimas salidas tampoco uso las
frecuencias (CABLE figura con ultima 06:00 a. m. los 3 dias), asi que para
que primeras y ultimas sigan el MISMO criterio y la validacion sea
significativa, aqui tambien mandan solo las stop_times. Consecuencia honesta:
las primeras/ultimas derivadas de CABLE (06:00 a. m. / 06:00 a. m.) NO son
su horario real de operacion; si se quiere el horario real del cable hay que
leer frequencies.txt (rango 04:30-22:15 lun-vie/sab, 05:30-21:15 dom).

Sobre stop_times.txt: se lee EN STREAMING desde el ZIP, sin descomprimir a
disco. (Motivo: /tmp es un tmpfs de 512 MB y stop_times.txt descomprimido
pesa ~559 MB; no cabe junto con el ZIP.)

Validacion obligatoria
----------------------
El script regenera TAMBIEN las ultimas salidas con el mismo codigo y las
compara entrada por entrada contra public/data/gtfs-last-departures.json.
Si la coincidencia es < 95% de las entradas, NO escribe el JSON de primeras
salidas (salvo --force) y sale con codigo 1: una logica que no reproduce las
ultimas no es de fiar para derivar las primeras. La copia regenerada de las
ultimas se escribe siempre en /tmp/gtfs-last-departures.regen.json.
"""

import argparse
import csv
import io
import json
import sys
import zipfile
from collections import Counter, defaultdict

DAY_TYPES = ("weekday", "saturday", "sunday")
REPO_ROOT_DEFAULT = "/home/hatch/workspace/nuzun-fix"


def parse_hhmmss_to_min(value):
    """'25:30:00' -> 1530. Trunca los segundos (no redondea)."""
    h, m, _s = value.strip().split(":")
    return int(h) * 60 + int(m)


def format_label(total_min):
    """1470 -> '12:30 a. m.'; 285 -> '4:45 a. m.'; 1380 -> '11:00 p. m.'."""
    clock = total_min % 1440
    h24, m = divmod(clock, 60)
    suffix = "a. m." if h24 < 12 else "p. m."
    h12 = h24 % 12 or 12
    return "%d:%02d %s" % (h12, m, suffix)


def read_csv_from_zip(zf, name):
    with zf.open(name) as raw:
        yield from csv.DictReader(io.TextIOWrapper(raw, encoding="utf-8"))


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--gtfs", default="/tmp/gtfs-duna/GTFS.zip",
                    help="ZIP del GTFS oficial")
    ap.add_argument("--repo", default=REPO_ROOT_DEFAULT,
                    help="Raiz del repo (donde esta public/data)")
    ap.add_argument("--write-last", action="store_true",
                    help="Sobrescribir public/data/gtfs-last-departures.json "
                         "con las ultimas regeneradas")
    ap.add_argument("--force", action="store_true",
                    help="Escribir las primeras aunque la validacion sea <95%")
    ap.add_argument("--regen-last-out",
                    default="/tmp/gtfs-last-departures.regen.json",
                    help="Donde escribir la copia regenerada de ultimas")
    args = ap.parse_args()

    stats = Counter()
    with zipfile.ZipFile(args.gtfs) as zf:
        # --- routes: route_id -> short_name -------------------------------
        route_of = {}
        for row in read_csv_from_zip(zf, "routes.txt"):
            sn = (row.get("route_short_name") or "").strip()
            if sn:
                route_of[row["route_id"]] = sn
        stats["route_ids"] = len(route_of)
        stats["short_names"] = len(set(route_of.values()))

        # --- calendar: service_id -> {weekday, saturday, sunday} ----------
        days_of_service = {}
        for row in read_csv_from_zip(zf, "calendar.txt"):
            days = set()
            if any(row[d] == "1" for d in
                   ("monday", "tuesday", "wednesday", "thursday", "friday")):
                days.add("weekday")
            if row["saturday"] == "1":
                days.add("saturday")
            if row["sunday"] == "1":
                days.add("sunday")
            days_of_service[row["service_id"]] = days
            if not days:
                stats["services_without_any_day"] += 1
        stats["services"] = len(days_of_service)

        # --- calendar_dates: solo se cuenta, NO se aplica (ver docstring) --
        try:
            n_dates = sum(1 for _ in read_csv_from_zip(zf, "calendar_dates.txt"))
            stats["calendar_dates_rows_ignored"] = n_dates
        except KeyError:
            stats["calendar_dates_rows_ignored"] = 0

        # --- frequencies: trip_id -> (start_min, end_min) -----------------
        freq_of = {}
        try:
            for row in read_csv_from_zip(zf, "frequencies.txt"):
                freq_of[row["trip_id"]] = (
                    parse_hhmmss_to_min(row["start_time"]),
                    parse_hhmmss_to_min(row["end_time"]),
                )
        except KeyError:
            pass
        stats["frequency_trips"] = len(freq_of)

        # --- trips: trip_id -> (short_name, frozenset(day types)) ----------
        trip_info = {}
        for row in read_csv_from_zip(zf, "trips.txt"):
            sn = route_of.get(row["route_id"])
            days = days_of_service.get(row["service_id"])
            if sn is None:
                stats["trips_unknown_route"] += 1
                continue
            if not days:
                stats["trips_unknown_or_dayless_service"] += 1
                continue
            trip_info[row["trip_id"]] = (sn, days)
        stats["trips"] = len(trip_info)

        # --- stop_times: salida (min departure) por trip (streaming) -------
        # Solo se usan los 3 primeros campos (trip_id, arrival, departure);
        # stop_headsign podria traer comas, pero va despues y no afecta.
        # La salida del viaje es su MINIMO departure_time (primera parada).
        trip_start = {}
        with zf.open("stop_times.txt") as raw:
            text = io.TextIOWrapper(raw, encoding="utf-8")
            header = next(text)  # trip_id,arrival_time,departure_time,...
            for line in text:
                if not line.strip():
                    continue
                parts = line.split(",", 3)
                if len(parts) < 3:
                    stats["stop_times_malformed_rows"] += 1
                    continue
                trip_id = parts[0]
                if trip_id not in trip_info:
                    stats["stop_times_orphan_rows"] += 1
                    continue
                dep = parts[2].strip()
                if not dep:  # sin departure_time: usar arrival_time
                    dep = parts[1].strip()
                    stats["stop_times_empty_departure_fallback_arrival"] += 1
                if not dep:
                    stats["stop_times_no_time_rows"] += 1
                    continue
                try:
                    mins = parse_hhmmss_to_min(dep)
                except ValueError:
                    stats["stop_times_unparsable_rows"] += 1
                    continue
                if trip_id not in trip_start or mins < trip_start[trip_id]:
                    trip_start[trip_id] = mins
                stats["stop_times_rows_used"] += 1

    # frequencies.txt solo se usa para REPORTAR el horario real del cable
    # (ver docstring): no entra en el calculo.
    freq_span = {}
    for trip_id, (start_min, end_min) in freq_of.items():
        info = trip_info.get(trip_id)
        if info is None:
            continue
        for day in info[1]:
            lo, hi = freq_span.get(day, (start_min, end_min))
            freq_span[day] = (min(lo, start_min), max(hi, end_min))

    stats["trips_with_stop_times"] = len(trip_start)
    stats["trips_without_stop_times"] = stats["trips"] - len(trip_start)

    # --- agregar por (short_name, day_type) -------------------------------
    # Primera = MIN de las salidas de los viajes; ultima = MAX de las
    # salidas de los viajes (salida = departure de la primera parada).
    first = defaultdict(dict)   # sn -> day -> min
    last = defaultdict(dict)
    trips_per_route_day = Counter()
    for trip_id, (sn, days) in trip_info.items():
        if trip_id not in trip_start:
            continue
        for day in days:
            trips_per_route_day[(sn, day)] += 1
            s = trip_start[trip_id]
            if day not in first[sn] or s < first[sn][day]:
                first[sn][day] = s
            if day not in last[sn] or s > last[sn][day]:
                last[sn][day] = s

    def to_json(agg):
        out = {}
        for sn in sorted(agg):
            out[sn] = {day: {"label": format_label(m), "min": m}
                       for day, m in sorted(agg[sn].items())}
        return out

    first_json = to_json(first)
    last_json = to_json(last)

    # --- validacion: regeneradas vs archivo existente de ultimas ----------
    last_path = "%s/public/data/gtfs-last-departures.json" % args.repo
    with open(last_path, encoding="utf-8") as fh:
        existing_last = json.load(fh)

    compared = matched = 0
    diffs = []
    all_keys = set(existing_last) | set(last_json)
    for sn in sorted(all_keys):
        for day in DAY_TYPES:
            old = existing_last.get(sn, {}).get(day)
            new = last_json.get(sn, {}).get(day)
            if old is None and new is None:
                continue
            compared += 1
            if old == new:
                matched += 1
            else:
                diffs.append((sn, day, old, new))
    match_pct = 100.0 * matched / compared if compared else 0.0

    # --- rarezas -----------------------------------------------------------
    first_over_1440 = [(sn, d, m) for sn, days in first.items()
                       for d, m in days.items() if m >= 1440]
    single_trip = [(sn, d) for (sn, d), n in trips_per_route_day.items()
                   if n == 1]
    stats["first_over_1440_entries"] = len(first_over_1440)
    stats["single_trip_route_days"] = len(single_trip)

    # --- escribir ----------------------------------------------------------
    with open(args.regen_last_out, "w", encoding="utf-8") as fh:
        json.dump(last_json, fh, indent=1, sort_keys=True, ensure_ascii=False)

    print("== GTFS leido: %s ==" % args.gtfs)
    for k in ("route_ids", "short_names", "services", "trips",
              "trips_with_stop_times", "trips_without_stop_times",
              "stop_times_rows_used", "stop_times_orphan_rows",
              "stop_times_empty_departure_fallback_arrival",
              "stop_times_no_time_rows", "stop_times_unparsable_rows",
              "stop_times_malformed_rows", "trips_unknown_route",
              "trips_unknown_or_dayless_service",
              "frequency_trips",
              "calendar_dates_rows_ignored", "services_without_any_day"):
        print("  %-46s %s" % (k, stats.get(k, 0)))

    print("\n== VALIDACION ultimas regeneradas vs %s ==" % last_path)
    print("  entradas comparadas: %d  exactas: %d  (%.2f%%)" %
          (compared, matched, match_pct))
    print("  diferencias: %d" % len(diffs))
    for sn, day, old, new in diffs[:20]:
        print("    %-8s %-9s existente=%s  regenerado=%s" % (sn, day, old, new))
    if len(diffs) > 20:
        print("    ... y %d mas" % (len(diffs) - 20))

    print("\n== COBERTURA primeras salidas (de %d rutas) ==" %
          stats["short_names"])
    for day in DAY_TYPES:
        have = sum(1 for sn in first_json if day in first_json[sn])
        print("  %-9s %d/%d  (sin datos: %d)" %
              (day, have, stats["short_names"], stats["short_names"] - have))
    print("  rutas con al menos un dia: %d" % len(first_json))
    total_entries = sum(len(v) for v in first_json.values())
    print("  entradas ruta/dia con primera salida: %d de %d posibles" %
          (total_entries, stats["short_names"] * 3))

    print("\n== RAREZAS ==")
    print("  primeras salidas >= 1440 min: %d %s" %
          (len(first_over_1440), first_over_1440[:10]))
    print("  ruta/dia con un solo viaje: %d (ej. %s)" %
          (len(single_trip), single_trip[:10]))
    cable = first_json.get("CABLE"), last_json.get("CABLE")
    print("  CABLE (stop_times, plantilla 06:00->06:22): primeras=%s ultimas=%s"
          % (cable[0], cable[1]))
    print("  CABLE horario REAL segun frequencies.txt (NO usado en el calculo): %s"
          % {d: (format_label(lo), format_label(hi))
             for d, (lo, hi) in sorted(freq_span.items())})

    print("\n== RUTAS DE CONTROL (primeras salidas) ==")
    for sn in ("BD904", "B18", "H27", "Z8", "B907"):
        print("  %-6s %s" % (sn, first_json.get(sn)))

    if match_pct < 95.0 and not args.force:
        print("\nERROR: coincidencia %.2f%% < 95%%: NO se escribio el JSON de "
              "primeras salidas. Revisa el mapeo de dias/servicios." % match_pct)
        return 1

    first_path = "%s/public/data/gtfs-first-departures.json" % args.repo
    with open(first_path, "w", encoding="utf-8") as fh:
        json.dump(first_json, fh, indent=1, sort_keys=True, ensure_ascii=False)
    print("\nEscrito: %s (%d rutas)" % (first_path, len(first_json)))
    if args.write_last:
        with open(last_path, "w", encoding="utf-8") as fh:
            json.dump(last_json, fh, indent=1, sort_keys=True, ensure_ascii=False)
        print("Escrito: %s (%d rutas)" % (last_path, len(last_json)))
    else:
        print("Ultimas regeneradas (sin tocar el repo): %s" % args.regen_last_out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
