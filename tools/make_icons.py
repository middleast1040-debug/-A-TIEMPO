#!/usr/bin/env python3
"""Generador de iconos de D' UNA (icono / Play Store / splash).

Dibuja la identidad vigente: UNA sola solapa azul #071733 que ES
toda la superficie, linea de bisagra horizontal por la mitad, D GRANDE en
blanco SOLIDO #FFFFFF con Quicksand Bold (la fuente real de la app,
instanciada a wght 700 desde public/fonts/quicksand-variable.woff2), y el
pin amarillo #FFC400 entero en la esquina superior derecha.

Reglas que corrige este generador (el anterior no existe en el arbol y el
PNG vigente tenia la mitad superior de la D en GRIS #CBCBCB):
  - La D se dibuja DESPUES de la bisagra y del fondo, en #FFFFFF plano:
    ningun sombreado, degradado ni sombra se aplica jamas a la letra.
  - El fondo de la solapa es #071733 PLANO, sin degradado radial y sin
    borde claro (el SVG viejo llevaba stroke rgba(255,255,255,.35)).
  - El pin no se recorta: queda entero dentro del lienzo, con su agujero
    azul marino.
  - Solo tres colores: #071733 (solapa), #FFFFFF (D), #FFC400 (pin),
    mas #050F2A unicamente para la linea fina oscura de la bisagra.
  - REGLA MATE (2026-11-23, Jose): TODO MATE, SIN BRILLOS. Nada de
    degradados, velos, sombras internas, bordes de luz ni brillos
    radiales en el icono ni en el splash. La solapa se reconoce por
    forma + linea fina de bisagra + animacion de giro, no por brillo.
    La bisagra es UNA sola linea fina oscura #050F2A cruzando la
    solapa; el velo blanco al 30 % que habia debajo quedo ELIMINADO.

Salidas:
  resources/icon.png        1024x1024
  resources/splash.png      2732x2732 (D grande centrada, mismo diseno)
  resources/splash-dark.png 2732x2732 (identica: el fondo ya es marino)
  public/icon.svg / public/favicon.svg (misma geometria, planos)
  public/icon-192.png / public/icon-512.png (redimension del icono)
  public/assets/icons/icon-{48,72,96,128,192,256,512}.webp (del icono)

Uso:  python3 tools/make_icons.py
Luego: npx @capacitor/assets generate --android --pwa && npx cap sync android
"""

from __future__ import annotations

import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT = os.path.join(ROOT, "tools", "Quicksand-Bold.ttf")

NAVY = (7, 23, 51)         # #071733 — solapa / fondo nocturno (opcion 2, 2026-11-23)
NAVY_DARK = (5, 15, 42)    # #050F2A — linea fina oscura de la bisagra
WHITE = (255, 255, 255)    # #FFFFFF — D solida
YELLOW = (255, 196, 0)     # #FFC400 — pin


def _cubic(p0, p1, p2, p3, n=48):
    pts = []
    for i in range(n + 1):
        t = i / n
        mt = 1 - t
        x = (mt ** 3 * p0[0] + 3 * mt * mt * t * p1[0]
             + 3 * mt * t * t * p2[0] + t ** 3 * p3[0])
        y = (mt ** 3 * p0[1] + 3 * mt * mt * t * p1[1]
             + 3 * mt * t * t * p2[1] + t ** 3 * p3[1])
        pts.append((x, y))
    return pts


def draw_pin(draw: ImageDraw.ImageDraw, cx: float, top: float, w: float) -> None:
    """Pin amarillo (gota) con agujero marino, geometria del icon.svg viejo.

    cx: centro horizontal del pin. top: borde superior. w: ancho total.
    La gota mide w de ancho y 23/16 * w de alto (proporcion 16x23 del SVG).
    """
    h = w * 23 / 16
    x0, x1 = cx - w / 2, cx + w / 2
    y_top = top
    y_mid = top + 9 / 23 * h      # altura del centro del circulo superior
    y_tip = top + h
    # Mitad izquierda: del borde superior al pico, pasando por el lado.
    left = _cubic((cx, y_top), (cx - w * 0.40625, y_top),
                  (x0, y_top + 4.5 / 23 * h), (x0, y_mid))
    left += _cubic((x0, y_mid), (x0, y_mid + 6.5 / 23 * h),
                   (cx, y_tip - 2 / 23 * h), (cx, y_tip))[1:]
    # Mitad derecha, simetrica.
    right = _cubic((cx, y_tip), (cx, y_tip - 2 / 23 * h),
                   (x1, y_mid + 6.5 / 23 * h), (x1, y_mid))[1:]
    right += _cubic((x1, y_mid), (x1, y_top + 4.5 / 23 * h),
                    (cx + w * 0.40625, y_top), (cx, y_top))[1:]
    draw.polygon(left + right, fill=YELLOW)
    # Agujero marino en el centro del circulo superior.
    r = w * 3.6 / 16
    draw.ellipse([cx - r, y_mid - r, cx + r, y_mid + r], fill=NAVY)


def draw_hinge(img: Image.Image, size: int, x0: int, x1: int) -> None:
    """Bisagra de la solapa: UNA sola linea fina oscura #050F2A.

    REGLA MATE: sin borde de luz, sin velo blanco, sin degradado.
    """
    draw = ImageDraw.Draw(img)
    y = size // 2
    gap = max(4, round(size * 0.006))  # linea fina: 6 px a 1024, 16 px a 2732
    draw.rectangle([x0, y - gap // 2, x1, y + gap // 2 - 1], fill=NAVY_DARK)


def draw_logo(img: Image.Image, d_height: int, pin_w: float,
              pin_margin: float) -> None:
    """Dibuja solapa + bisagra + D blanca solida + pin sobre `img`.

    Orden deliberado: fondo -> bisagra -> D (la D tapa la bisagra donde
    se cruzan, asi la letra queda 100 % blanca solida, sin gris).
    """
    size = img.size[0]
    draw = ImageDraw.Draw(img)
    draw.rectangle([0, 0, size - 1, size - 1], fill=NAVY)
    draw_hinge(img, size, 0, size - 1)

    # D en Quicksand Bold, blanca solida, centrada. Se escala por el bbox
    # real renderizado hasta la altura objetivo (no por tamano de fuente).
    font_size = d_height  # punto de partida; se ajusta por bbox
    font = ImageFont.truetype(FONT, font_size)
    bbox = draw.textbbox((0, 0), "D", font=font)
    rendered_h = bbox[3] - bbox[1]
    font_size = int(font_size * d_height / rendered_h)
    font = ImageFont.truetype(FONT, font_size)
    bbox = draw.textbbox((0, 0), "D", font=font)
    # Centrar por el bbox visual (no por la caja em, que desplaza la D).
    cx = size / 2 - (bbox[0] + bbox[2]) / 2
    cy = size / 2 - (bbox[1] + bbox[3]) / 2
    draw.text((cx, cy), "D", font=font, fill=WHITE)

    # Pin entero en la esquina superior derecha, sin recortarse.
    pin_cx = size - pin_margin - pin_w / 2
    draw_pin(draw, pin_cx, pin_margin, pin_w)


def write_svg(path: str) -> None:
    """Icono SVG plano, misma geometria que resources/icon.png.

    viewBox 120: la bisagra fina (6 px a 1024) es y=59.65 h=0.7 en
    #050F2A; NADA de velo ni borde de luz (REGLA MATE).
    """
    svg = """<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 120 120" role="img" aria-label="Icono de D' UNA: la D en solapa con el pin amarillo">
<!-- Solapa azul #071733 PLANA (sin degradado, sin velo, sin brillo).
     D en Quicksand Bold, blanco SOLIDO #FFFFFF, dibujada DESPUES de la
     bisagra para que la letra tape la bisagra y quede 100 % blanca.
     Bisagra: UNA sola linea fina oscura #050F2A (REGLA MATE, sin borde de luz).
     Pin amarillo #FFC400 entero arriba a la derecha, sin recortarse.
     Misma geometria que resources/icon.png (generado por tools/make_icons.py). -->
<rect x="0" y="0" width="120" height="120" fill="#071733"/>
<rect x="0" y="59.65" width="120" height="0.7" fill="#050F2A"/>
<text x="60" y="98.5" font-family="Quicksand" font-weight="700" font-size="110" fill="#FFFFFF" text-anchor="middle">D</text>
<path d="M101.3 11 C95.8 11 93.3 15.5 93.3 20 C93.3 26.5 101.3 34 101.3 34 C101.3 34 109.3 26.5 109.3 20 C109.3 15.5 106.8 11 101.3 11 Z" fill="#FFC400"/><circle cx="101.3" cy="20" r="3.6" fill="#071733"/>
</svg>
"""
    with open(path, "w", encoding="utf-8") as f:
        f.write(svg)


def main() -> None:
    res = os.path.join(ROOT, "resources")
    os.makedirs(res, exist_ok=True)

    # --- Icono 1024: la solapa ES todo el lienzo. ---
    icon = Image.new("RGB", (1024, 1024), NAVY)
    draw_logo(icon, d_height=660, pin_w=136, pin_margin=92)
    icon.save(os.path.join(res, "icon.png"))
    print("resources/icon.png 1024x1024")

    # --- Splash 2732: mismo diseno, D grande centrada sobre marino. ---
    splash = Image.new("RGB", (2732, 2732), NAVY)
    draw_logo(splash, d_height=1150, pin_w=300, pin_margin=560)
    splash.save(os.path.join(res, "splash.png"))
    splash.save(os.path.join(res, "splash-dark.png"))
    print("resources/splash.png 2732x2732")
    print("resources/splash-dark.png 2732x2732 (identica)")

    # --- SVG planos + PNG 192/512 (public/), desde el icono nuevo. ---
    pub = os.path.join(ROOT, "public")
    write_svg(os.path.join(pub, "icon.svg"))
    write_svg(os.path.join(pub, "favicon.svg"))
    print("public/icon.svg (plano, sin velo)")
    print("public/favicon.svg (plano, sin velo)")
    icon.resize((192, 192), Image.LANCZOS).save(
        os.path.join(pub, "icon-192.png"))
    icon.resize((512, 512), Image.LANCZOS).save(
        os.path.join(pub, "icon-512.png"))
    print("public/icon-192.png / public/icon-512.png")

    # --- WebP del manifest (public/assets/icons/), desde el icono nuevo. ---
    icons_dir = os.path.join(ROOT, "public", "assets", "icons")
    os.makedirs(icons_dir, exist_ok=True)
    for s in (48, 72, 96, 128, 192, 256, 512):
        icon.resize((s, s), Image.LANCZOS).save(
            os.path.join(icons_dir, f"icon-{s}.webp"), "WEBP", quality=92)
    print("public/assets/icons/icon-{48..512}.webp")


if __name__ == "__main__":
    main()
