"""The film's own set, photographed again by the film's own camera with a wider gate, for the wall
"Almost" is on (docs/entrances.md): what is past the edges of its picture is what stood there.

    blender -b --factory-startup --python scripts/rooms/plate.py -- --out plate/ [--ppm 400] [--samples 80] [--light lamp|room]

(or `python3 scripts/rooms/plate.py -- …` where Blender's module, bpy 5.2, is installed). Writes
plate/lamp.png, as the film is lit, and plate/room.png, as a white room would light it, each
`WIDE` by `HIGH` metres of the wall with the picture's middle at `MIDDLE`; `set.py` makes the
room's images of them.
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'almost'))

import bpy  # noqa: E402
import build  # noqa: E402
import kitchen  # noqa: E402
import lib  # noqa: E402

PICTURE = 1.6            # the picture's width on the wall (m), all of the film's gate
WIDE, HIGH = 6.6, 5.6    # what is photographed of the wall, and on down over the floor (m)
MIDDLE = 2.9             # the picture's middle, up from its lower edge (m)
FAR = 2.1                # the set's back wall, its boards and its skirting are carried on to here (m, the set's own)


def carry_on():
    """The back wall, the skirting and the boards further than they were built: the same materials,
    laid by where they are, so the stripes and the seams go on."""
    y, t = kitchen.WALL_Y + 0.005, 0.01
    by_name = lambda n: next(o for o in bpy.data.objects if o.name.startswith(n)).data.materials[0]
    for a, b in ((-FAR, -0.35), (0.35, FAR)):
        lib.rounded_box('back wall on', (b - a, t, 0.42), center=((a + b) / 2, y, 0.21), bevel=0, material=by_name('back wall'))
    for a, b in ((-FAR, -0.45), (0.45, FAR)):
        lib.rounded_box('floor on', (b - a, 0.6, 0.004), center=((a + b) / 2, kitchen.WALL_Y - 0.3, -0.002), bevel=0, material=by_name('floor'))
        lib.rounded_box('skirting on', (b - a, 0.004, 0.016), center=((a + b) / 2, kitchen.WALL_Y - 0.002, 0.008), bevel=0, material=by_name('skirting'))


def white_room():
    """The lamp out, and a white room round the set."""
    for o in bpy.data.objects:
        if o.type == 'LIGHT':
            o.hide_render = True
        if o.name.startswith('bulb'):
            o.hide_render = True
    bg = bpy.context.scene.world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (1.0, 0.985, 0.96, 1.0)
    bg.inputs[1].default_value = 0.95


def main():
    a = sys.argv[sys.argv.index('--') + 1:]
    o = dict(zip(a[::2], a[1::2]))
    ppm, out = int(o.get('--ppm', 400)), os.path.abspath(o.get('--out', 'plate'))
    os.makedirs(out, exist_ok=True)
    opts = {'res': (round(WIDE * ppm), round(HIGH * ppm)), 'samples': int(o.get('--samples', 80))}
    figs = build.setup(opts)
    if figs:
        import performance
        performance.apply(figs, performance.pose('together'))
    carry_on()
    # The same lens at the same place: only the gate is wider, and set higher.
    cam = bpy.context.scene.camera.data
    cam.sensor_width = 36.0 * WIDE / PICTURE
    cam.shift_y = (HIGH / 2 - MIDDLE) / WIDE
    cam.dof.use_dof = False
    sc = bpy.context.scene
    for light in o.get('--light', 'lamp,room').split(','):
        if light == 'room':
            white_room()
        # (`--below 0.95`: only what is lower than that under the picture's middle, to go with a plate there is.)
        if '--below' in o:
            sc.render.use_border, sc.render.border_max_y = True, (MIDDLE - float(o['--below'])) / HIGH
        sc.render.filepath = os.path.join(out, f'{light}.png')
        bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    main()
