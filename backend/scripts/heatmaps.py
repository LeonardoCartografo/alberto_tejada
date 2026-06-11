#!/usr/bin/env python3
"""Genera los PNG RGBA + bounds de los heatmaps del geovisor desde los TIF de
QGIS y, opcionalmente, los sube al backend vía la API /rasters.

Cada heatmap = TIF Float32 1-banda (NoData=-9999, CRS WGS84) + QML con
colorrampshader INTERPOLATED (items value/color/alpha). Salida por categoría:
  <CAT>.png        RGBA con el colormap aplicado, nodata transparente
  bounds           [[south, west], [north, east]]  (LatLngBounds de Leaflet)

Uso:
  # Solo generar a un directorio local:
  python3 heatmaps.py --src ~/Downloads/mapa_calor --out /tmp/heatmap_out

  # Generar y subir al backend (deploy-safe, sobrevive al rsync del deploy):
  python3 heatmaps.py --src ~/Downloads/mapa_calor --api https://geovisor.goberna.us

Requiere: gdal (osgeo), numpy, pillow.
"""
import argparse
import io
import json
import os
import sys
import urllib.request
import uuid
import xml.etree.ElementTree as ET

import numpy as np
from osgeo import gdal, osr
from PIL import Image

gdal.UseExceptions()

CATS = ["VDU", "VBL", "VIM", "VDI", "SR"]
NODATA = -9999.0
PREFIX = "heatmap_sp_"


def hex_rgb(h):
    h = h.lstrip("#")
    return [int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)]


def read_ramp(qml_path):
    """(values[], rgba[N,4]) ordenados desde el colorrampshader del QML."""
    root = ET.parse(qml_path).getroot()
    shader = next((e for e in root.iter() if e.tag.lower() == "colorrampshader"), None)
    if shader is None:
        raise SystemExit(f"sin colorrampshader en {qml_path}")
    stops = []
    for it in shader.findall("item"):
        r, g, b = hex_rgb(it.attrib["color"])
        stops.append((float(it.attrib["value"]), r, g, b, int(it.attrib.get("alpha", "255"))))
    stops.sort(key=lambda s: s[0])
    vals = np.array([s[0] for s in stops], dtype=np.float64)
    rgba = np.array([[s[1], s[2], s[3], s[4]] for s in stops], dtype=np.float64)
    return vals, rgba


def render(cat, src):
    tif = os.path.join(src, f"{PREFIX}{cat}.tif")
    qml = os.path.join(src, f"{PREFIX}{cat}.qml")
    ds = gdal.Open(tif)
    band = ds.GetRasterBand(1)
    arr = band.ReadAsArray().astype(np.float64)
    nodata = band.GetNoDataValue()
    nodata = NODATA if nodata is None else nodata

    vals, rgba = read_ramp(qml)
    mask = ~np.isfinite(arr) | (arr == nodata)

    out = np.zeros((arr.shape[0], arr.shape[1], 4), dtype=np.uint8)
    flat = arr.ravel()
    for ch in range(4):  # interp lineal por canal; np.interp clampa los extremos
        interp = np.interp(flat, vals, rgba[:, ch])
        out[:, :, ch] = np.clip(interp, 0, 255).astype(np.uint8).reshape(arr.shape)
    out[mask, 3] = 0  # nodata transparente

    gt = ds.GetGeoTransform()
    srs = osr.SpatialReference(wkt=ds.GetProjection())
    if not srs.IsGeographic():
        raise SystemExit(f"{cat}: CRS no geográfico — reproyectar a EPSG:4326 primero")
    west, north = gt[0], gt[3]
    east = gt[0] + gt[1] * ds.RasterXSize
    south = gt[3] + gt[5] * ds.RasterYSize
    bounds = [[south, west], [north, east]]
    return out, bounds


def to_png_bytes(rgba):
    buf = io.BytesIO()
    Image.fromarray(rgba, "RGBA").save(buf, format="PNG")
    return buf.getvalue()


def post_raster(api, cat, png_bytes, bounds):
    """POST multipart a {api}/rasters/{cat}: bounds (texto) ANTES de file."""
    boundary = uuid.uuid4().hex
    parts = []
    parts.append(f"--{boundary}\r\n".encode())
    parts.append(b'Content-Disposition: form-data; name="bounds"\r\n\r\n')
    parts.append(json.dumps(bounds).encode() + b"\r\n")
    parts.append(f"--{boundary}\r\n".encode())
    parts.append(
        f'Content-Disposition: form-data; name="file"; filename="{PREFIX}{cat}.png"\r\n'.encode()
    )
    parts.append(b"Content-Type: image/png\r\n\r\n")
    parts.append(png_bytes + b"\r\n")
    parts.append(f"--{boundary}--\r\n".encode())
    body = b"".join(parts)
    req = urllib.request.Request(
        f"{api.rstrip('/')}/rasters/{cat}",
        data=body,
        method="POST",
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
    )
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.status, r.read().decode()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True, help="dir con los .tif y .qml")
    ap.add_argument("--out", help="dir de salida para los PNG+meta.json (opcional)")
    ap.add_argument("--api", help="base URL del backend para subir vía /rasters (opcional)")
    ap.add_argument("--cats", nargs="*", default=CATS)
    args = ap.parse_args()

    if not args.out and not args.api:
        sys.exit("nada que hacer: pasá --out y/o --api")

    for cat in args.cats:
        rgba, bounds = render(cat, args.src)
        nz = int((rgba[:, :, 3] > 0).sum())
        png = to_png_bytes(rgba)
        print(f"{cat}: {rgba.shape[1]}x{rgba.shape[0]} px, {nz} visibles, bounds={bounds}")

        if args.out:
            os.makedirs(os.path.join(args.out, "png"), exist_ok=True)
            base = os.path.join(args.out, "png", f"{PREFIX}{cat}")
            with open(f"{base}.png", "wb") as f:
                f.write(png)
            with open(f"{base}.meta.json", "w") as f:
                json.dump({"bounds": bounds}, f)

        if args.api:
            status, resp = post_raster(args.api, cat, png, bounds)
            print(f"  -> POST /rasters/{cat}: {status} {resp}")


if __name__ == "__main__":
    main()
