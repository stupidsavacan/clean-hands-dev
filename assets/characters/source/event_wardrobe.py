"""Palette-mapped wardrobe pieces for the club and test stage."""
import build_characters as bc
import build_uniforms as bu


def trousers(mesh, color):
    bc.legs(mesh, color, skin=0, shoes=False)


def shoes(mesh, upper, sole):
    for side, sign in [('L', 1), ('R', -1)]:
        x = sign * .095
        rings = [
            bc.octring(.055, .110, .002, x, -.05),
            bc.octring(.055, .110, .025, x, -.05),
            bc.octring(.053, .103, .045, x, -.044),
            bc.octring(.048, .051, .108, x),
        ]
        start = len(mesh.f)
        mesh.rings(rings, upper, [f'foot.{side}'] * len(rings))
        mesh.c[start:start + 8] = [sole] * 8
        mesh.c[-2] = sole


def waistcoat(mesh, shirt, vest, button):
    bu.uniform_torso(mesh, shirt)
    bu.garment_inlay(mesh, [
        (-.164, -.032, .89, 1.365, vest, False),
        (.032, .164, .89, 1.365, vest, False),
        (-.032, .032, .89, 1.25, vest, False),
        (-.165, .165, .89, 1.37, vest, True),
    ])
    for z in (1.07, 1.13, 1.19):
        bu.dot(mesh, 0, z, button, r=.006)


def jacket(mesh, color, shirt, trim, kind):
    bu.uniform_torso(mesh, color)
    bu.garment_inlay(mesh, [
        (-.047, .047, 1.12, 1.46, shirt, False),
        (-.083, -.047, 1.25, 1.44, trim, False),
        (.047, .083, 1.25, 1.44, trim, False),
        (-.13, -.075, 1.345, 1.365, trim, False),
    ])
    if kind == 'security':
        for back in (False, True):
            bu.panel(mesh, -.125, .125, 1.31, 1.335, trim, back=back)
        bu.panel(mesh, .086, .121, 1.36, 1.392, 3)
    else:
        for z in (1.02, 1.11):
            bu.dot(mesh, 0, z, trim, r=.006)


def coverall(mesh, cloth, zipper, patch, kind):
    bu.uniform_torso(mesh, cloth)
    bu.garment_inlay(mesh, [
        (-.007, .007, .89, 1.44, zipper, False),
        (-.13, -.058, 1.16, 1.22, zipper, False),
        (.062, .132, 1.27, 1.305, patch, False),
        (-.14, .14, .91, .96, zipper, False),
        (-.14, .14, .91, .96, zipper, True),
        (-.13, .13, 1.27, 1.32, patch, True),
    ])
    if kind == 'lighting':
        bu.panel(mesh, -.13, .13, 1.34, 1.357, patch, back=True)


def office_blouse(mesh, cloth, trim):
    bu.uniform_torso(mesh, cloth)
    bc.female_outfit(mesh)
    bu.garment_inlay(mesh, [
        (-.016, .016, .89, 1.42, trim, False),
        (-.16, -.04, 1.22, 1.253, trim, False),
    ])


def necktie(mesh, color):
    bu.tie(mesh, color)


def work_cap(mesh, crown, band, brim, badge):
    bu.peaked_cap(mesh, crown, band, brim, badge)
