"""Genera docs/logo-pdf.js: el logo de Copani para el reporte PDF (docs/pdf.js).

Un PDF puede llevar los datos comprimidos de un PNG tal cual (FlateDecode con predictores PNG), sin descomprimir ni volver
a comprimir: este script achica el logo original, lo guarda como PNG RGB de 8 bits sin entrelazado y copia sus bloques IDAT
en un módulo JS (base64). Hace falta Pillow:   python3 scripts/logo-pdf.py
Si se cambia el logo (assets/logo-original.png), volver a correrlo y luego `npm run actualizar-version`.
"""
import base64, io, struct
from pathlib import Path
from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent
LADO = 288  # píxeles: ~200 puntos por pulgada a 3,5 cm en papel; pesa poco

imagen = Image.open(RAIZ / "assets" / "logo-original.png").convert("RGB").resize((LADO, LADO), Image.LANCZOS)
salida = io.BytesIO()
imagen.save(salida, format="PNG", optimize=True)
png = salida.getvalue()

# Se recorren los bloques del PNG: IHDR (tamaño y tipo) y los IDAT (los datos comprimidos).
pos, idat = 8, b""
while pos < len(png):
    largo, tipo = struct.unpack(">I4s", png[pos:pos + 8])
    datos = png[pos + 8:pos + 8 + largo]
    if tipo == b"IHDR":
        ancho, alto, profundidad, color, _, _, entrelazado = struct.unpack(">IIBBBBB", datos)
        assert (profundidad, color, entrelazado) == (8, 2, 0), "tiene que ser RGB de 8 bits sin entrelazado"
    elif tipo == b"IDAT":
        idat += datos
    pos += 12 + largo

fuente = f'''// GENERADO por scripts/logo-pdf.py (no editar a mano): el logo de Copani para el reporte PDF.
// `datos` son los datos comprimidos de un PNG RGB de 8 bits ({ancho}x{alto}), en base64, listos para incrustar en un PDF.
export const LOGO_PDF = {{
  ancho: {ancho},
  alto: {alto},
  datos: "{base64.b64encode(idat).decode()}",
}};
'''
(RAIZ / "docs" / "logo-pdf.js").write_text(fuente, encoding="utf-8")
print(f"docs/logo-pdf.js: {ancho}x{alto}, {len(idat)} bytes comprimidos")
