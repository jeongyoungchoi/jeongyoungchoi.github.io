"""Convert a Gaussian .cube file into the small files <perovskite-cube> loads.

    python tools/cube_to_web.py path/to/file.cube assets/data/<name>/

Writes two files into the output folder:
  structure.json  atoms (element symbol + position in bohr), grid size/step/origin,
                  the field's max |value|, and a suggested isovalue
  field.bin       the volumetric data as signed bytes (one per grid point,
                  x fastest, then y, then z), quantised on a square-root scale:
                      value = sign(q) * (|q| / 127)^2 * vmax
                  which keeps precision near the small values isosurfaces use.

Only numpy is needed. Assumes an orthogonal grid (true for CP2K / Quickstep output).
"""
import json
import os
import sys

import numpy as np

SYMBOLS = {1: "H", 6: "C", 7: "N", 8: "O", 9: "F", 17: "Cl", 35: "Br", 53: "I",
           50: "Sn", 55: "Cs", 82: "Pb"}


def main(src, out_dir):
    with open(src) as fh:
        lines = fh.read().split("\n")

    head = lines[2].split()
    natoms = abs(int(head[0]))
    origin = [float(x) for x in head[1:4]]
    axes = [lines[3 + i].split() for i in range(3)]
    size = [int(a[0]) for a in axes]
    step = [float(axes[i][1 + i]) for i in range(3)]
    for i in range(3):
        off = [float(axes[i][1 + j]) for j in range(3) if j != i]
        if any(abs(o) > 1e-9 for o in off):
            sys.exit("non-orthogonal grid is not supported")

    atoms = []
    for i in range(natoms):
        z, _charge, x, y, w = lines[6 + i].split()
        z = int(z)
        atoms.append([SYMBOLS.get(z, str(z)), round(float(x), 3), round(float(y), 3), round(float(w), 3)])

    values = np.array(" ".join(lines[6 + natoms:]).split(), dtype=np.float64)
    nx, ny, nz = size
    values = values[: nx * ny * nz].reshape(nx, ny, nz)  # cube order: z fastest

    vmax = float(np.abs(values).max())
    q = np.sign(values) * np.sqrt(np.abs(values) / vmax) * 127.0
    q = np.clip(np.rint(q), -127, 127).astype(np.int8)
    q = np.ascontiguousarray(q.transpose(2, 1, 0))  # -> x fastest

    # Suggested isovalue: the |value| whose surface encloses 80% of |psi|^2.
    a = np.sort(np.abs(values).ravel())[::-1]
    cum = np.cumsum(a * a)
    iso = float(a[np.searchsorted(cum, 0.8 * cum[-1])])

    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(out_dir, "structure.json"), "w") as fh:
        json.dump({
            "title": lines[1].strip(),
            "units": "bohr",
            "grid": {"size": size, "step": step, "origin": origin},
            "vmax": vmax,
            "isovalue": round(iso, 5),
            "atoms": atoms,
        }, fh, separators=(",", ":"))
    q.tofile(os.path.join(out_dir, "field.bin"))
    print(f"{natoms} atoms, grid {size}, vmax {vmax:.5f}, isovalue {iso:.5f} -> {out_dir}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
