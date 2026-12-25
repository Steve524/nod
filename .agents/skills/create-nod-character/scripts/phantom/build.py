import struct
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import Delaunay, cKDTree

HERE = Path(__file__).resolve().parent
LAYERS = HERE.parent / 'layers'
SIZE = 1024
UNIT = 0.00131
CENTER = (508, 485)
HEAD, METAL, BACK, WISP, TEETH, EDGE = 0, 1, 2, 3, 4, 5
BROW_LEFT, BROW_RIGHT, COWL = 8, 16, 24
yy, xx = np.mgrid[0:SIZE, 0:SIZE].astype(float)


def load(name):
    return np.array(Image.open(LAYERS / f'{name}.png').convert('RGBA'))


def spread(image, solid=200):
    index = ndimage.distance_transform_edt(image[..., 3] < solid, return_distances=False, return_indices=True)
    out = image.copy()
    out[..., :3] = image[..., :3][index[0], index[1]]
    return out


def soft(image, sigma):
    return ndimage.gaussian_filter(image.astype(float), sigma)


def ramp(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


head, wisps, glow, back = [load(name) for name in ('head', 'wisps', 'face-glow', 'back')]


def largest(alpha):
    labels, _ = ndimage.label(alpha > 128)
    return labels == np.bincount(labels.ravel())[1:].argmax() + 1


head_mask = largest(head[..., 3])

labels, count = ndimage.label(glow[..., 3] > 100)
blobs = sorted(range(1, count + 1), key=lambda i: -(labels == i).sum())
mouth_mask = labels == blobs[0]
eye_masks = sorted((labels == i for i in blobs[1:3]), key=lambda m: xx[m].mean())
eyes = []
for mask in eye_masks:
    points = np.stack([xx[mask], yy[mask]], 1)
    middle = points.mean(0)
    values, vectors = np.linalg.eigh(np.cov((points - middle).T))
    axis = vectors[:, 1] * np.sign(vectors[0, 1])
    along, across = (points - middle) @ axis, (points - middle) @ [-axis[1], axis[0]]
    eyes.append([*middle, *axis])
    half = (np.ptp(along) / 2, np.ptp(across) / 2)

light = lambda image: image[..., :3].astype(float).max(-1) / 255


def region(points):
    out = np.zeros((SIZE * 4, SIZE * 4), np.uint8)
    cv2.fillPoly(out, [(np.array(points) * 4).astype(np.int32)], 255)
    return cv2.GaussianBlur(cv2.resize(out, (SIZE, SIZE), interpolation=cv2.INTER_AREA), (0, 0), 1.6) > 110


ax = np.abs(xx - CENTER[0])
face = 205 - 105 * (np.minimum(ax, 170) / 170) ** 2 - 1.2 * np.maximum(ax - 170, 0)
face -= 80 * (np.maximum(530 - yy, 0) / 170) ** 1.5
face -= 60 * (np.maximum(yy - 800, 0) / 150) ** 1.4
face += 14 * np.exp(-((ax / 30) ** 2)) * ramp(500, 580, yy) * (1 - ramp(680, 740, yy))
MOUTH_PLATE = [(352, 630), (358, 670), (374, 715), (398, 757), (432, 797), (470, 830), (503, 860), (540, 830), (584, 795), (628, 748), (656, 703), (676, 660), (686, 622), (600, 640), (501, 700), (430, 645)]
sockets = ndimage.binary_dilation(eye_masks[0] | eye_masks[1], iterations=12)
bowl = region(MOUTH_PLATE)
head_front = face - 26 + 8 * soft(sockets, 6) - 26 * soft(bowl, 9)
head_back = np.minimum(face - 44, -190 + 300 * (np.maximum(yy - 560, 0) / 390) + 40 * (ax / 350) ** 2)

SQUASH, STRETCH, PEAK = 0.88, 0.93, (623, 5, 512, 14)


def traced(*points):
    return [(PEAK[2] + (x - PEAK[0]) * SQUASH, PEAK[3] + (y - PEAK[1]) * STRETCH) for x, y in points]


V = lambda *points: list(points)
HOOD_TOP = traced((623, 5), (585, 40), (555, 95), (520, 165), (497, 218), (530, 190), (560, 172), (553, 190), (551, 213), (565, 238), (585, 265), (588, 245), (605, 205), (625, 165), (648, 128), (638, 95), (627, 50))
HOOD_LOW = traced((497, 218), (530, 190), (560, 172), (553, 190), (550, 215), (565, 245), (583, 278), (578, 310), (575, 338), (540, 350), (500, 365), (455, 390), (425, 420), (408, 460), (410, 435), (420, 390), (440, 330), (470, 270))
RIM = traced((648, 128), (625, 165), (605, 205), (588, 245), (583, 278), (578, 310), (575, 338), (589, 361), (591, 320), (598, 275), (612, 225), (632, 180), (655, 150), (675, 145), (700, 152), (722, 172), (730, 190), (728, 220), (715, 260), (690, 305), (700, 295), (725, 255), (738, 230), (739, 180), (725, 158), (700, 140), (675, 130))
LIP = traced((575, 338), (589, 361), (545, 367), (500, 380), (460, 402), (430, 430), (408, 460), (425, 420), (455, 390), (500, 365), (540, 350))
BLADE_TOP = traced((623, 5), (670, 45), (720, 100), (765, 165), (805, 235), (845, 300), (890, 355), (930, 392), (968, 417), (900, 375), (850, 340), (800, 290), (760, 250), (735, 230), (739, 180), (725, 158), (700, 140), (675, 130), (648, 128), (638, 95), (627, 50))
BLADE_LOW = traced((735, 230), (760, 250), (800, 290), (850, 340), (900, 375), (968, 417), (920, 416), (870, 405), (820, 385), (790, 350), (750, 325), (710, 310), (690, 308), (700, 295), (722, 258))
LINING = traced((655, 150), (675, 145), (700, 152), (722, 172), (730, 190), (728, 220), (715, 260), (692, 300), (683, 275), (670, 253), (650, 242), (627, 245), (632, 200), (640, 175))
NECK = traced((632, 180), (627, 245), (619, 285), (620, 325), (632, 370), (655, 405), (690, 435), (690, 470), (520, 470), (480, 420), (500, 380), (589, 361), (598, 275), (612, 225))


def ridge(points, slope):
    line = np.array([(*traced((x, y))[0], z) for x, y, z in points])
    steps = np.concatenate([a + (b - a) * np.linspace(0, 1, 60, endpoint=False)[:, None] for a, b in zip(line, line[1:])])
    away, nearest = cKDTree(steps[:, :2]).query(np.stack([xx.ravel(), yy.ravel()], 1))
    return (steps[nearest, 2] - slope(away)).reshape(SIZE, SIZE)


WING_LOW_L = V((162, 460), (190, 500), (240, 540), (300, 560), (345, 560), (352, 582), (365, 603), (385, 620), (418, 631), (445, 627), (462, 634), (480, 655), (501, 668), (501, 697), (485, 675), (460, 655), (440, 643), (400, 639), (375, 630), (355, 615), (335, 601), (310, 598), (280, 605), (258, 630), (230, 603), (200, 566), (177, 522), (165, 485))
WING_TOP_L = V((162, 460), (180, 480), (200, 499), (230, 514), (260, 519), (290, 516), (320, 506), (338, 494), (352, 475), (372, 475), (395, 497), (420, 525), (440, 548), (455, 570), (466, 597), (476, 634), (450, 603), (420, 578), (390, 564), (360, 560), (335, 566), (320, 578), (280, 565), (240, 548), (205, 520), (180, 490))
WING_LOW_R = V((857, 460), (842, 505), (822, 540), (800, 570), (777, 604), (760, 603), (740, 610), (720, 628), (699, 656), (690, 620), (680, 587), (660, 599), (630, 618), (600, 629), (570, 636), (550, 645), (530, 660), (510, 683), (501, 697), (501, 668), (515, 648), (530, 632), (545, 623), (580, 620), (600, 615), (625, 600), (645, 575), (685, 555), (720, 555), (800, 505))
WING_TOP_R = V((687, 468), (700, 485), (720, 502), (745, 510), (775, 507), (810, 497), (835, 480), (857, 460), (835, 488), (800, 517), (760, 543), (720, 570), (701, 591), (697, 576), (685, 568), (665, 570), (645, 580), (631, 589), (648, 560), (658, 540), (664, 520), (664, 510), (673, 488))
BROW_R = V((613, 438), (650, 457), (685, 469), (668, 491), (653, 511), (630, 511), (600, 521), (570, 539), (540, 567), (520, 592), (502, 631), (499, 605), (499, 580), (512, 558), (525, 530), (545, 500), (570, 465), (590, 448))
CHEVRON = V((365, 474), (385, 479), (420, 501), (468, 530), (500, 507), (526, 527), (512, 552), (484, 589), (455, 558), (425, 525), (395, 495))

armor = region(HOOD_TOP) | region(HOOD_LOW) | region(RIM) | region(LIP) | region(BLADE_TOP) | region(BLADE_LOW)
hood_mask = largest(ndimage.binary_closing(armor | region(LINING) | region(NECK), iterations=4) * 255)
DRAWN = np.radians(55)
down = PEAK[1] + (np.arange(SIZE) - PEAK[3]) / STRETCH
reach = PEAK[2] + (np.interp(down, [5, 95, 128, 165, 205, 245, 310, 361, 460], [623, 638, 648, 625, 605, 588, 578, 580, 560]) - PEAK[0]) * SQUASH
girth = np.interp(down, [5, 128, 245, 361, 460], [0, 62, 108, 132, 132])
start = soft(np.where(hood_mask.any(1), hood_mask.argmax(1), PEAK[2]), 2)
plate_w = girth[:, None] * np.clip((xx - start[:, None]) / np.maximum(reach - start, 6)[:, None], 0, 1.1) ** 0.8
blade_w = np.maximum(ridge([(623, 5, 0), (638, 95, 46), (648, 128, 62), (700, 140, 64), (739, 180, 60), (735, 230, 56), (800, 290, 42), (850, 340, 30), (900, 375, 16), (968, 417, 0)], lambda d: 0.7 * d), 0)


def raised(width):
    return (width - np.cos(DRAWN) * (xx - PEAK[2])) / np.sin(DRAWN)


front_side = ndimage.binary_dilation(region(HOOD_TOP) | region(HOOD_LOW) | region(LIP), iterations=5)
core_w = np.where(front_side, plate_w - 24, np.where(region(BLADE_TOP) | region(BLADE_LOW), blade_w - 16, np.where(region(LINING), 14, 44)))
core_w = np.maximum(soft(core_w.astype(float), 3), 2)

across = [[1 / SQUASH, 0, PEAK[0] - PEAK[2] / SQUASH], [0, 1 / STRETCH, PEAK[1] - PEAK[3] / STRETCH]]
hood = cv2.warpAffine(load('reference'), np.array(across), (SIZE, SIZE), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP)
hood[..., 3] = hood_mask * 255

BOXES = dict(
    head=(148, 346, 720, 616, 0.78),
    hood=(306, 2, 524, 460, 0.86),
    wisps=(76, 232, 862, 754, 0.56),
    back=(154, 8, 720, 952, 0.5),
    glow=(326, 530, 370, 290, 0.8),
)
PLACES = dict(head=(0, 0), hood=(566, 0), wisps=(0, 486), back=(492, 486), glow=(0, 914))
WIDE, HIGH = 1024, 1152
atlas = np.zeros((HIGH, WIDE, 4), np.uint8)
atlas[..., 3] = 255
at = {}


def pack(name, image):
    x, y, w, h, scale = BOXES[name]
    left, top = PLACES[name]
    wide, high = round(w * scale), round(h * scale)
    assert left + wide <= WIDE and top + high <= HIGH, name
    atlas[top : top + high, left : left + wide] = cv2.resize(image[y : y + h, x : x + w], (wide, high), interpolation=cv2.INTER_AREA)
    at[name] = [left / WIDE, top / HIGH, wide / WIDE, high / HIGH]


def bare(image, lining=None, shine=0.75):
    lum = light(image)
    known = (image[..., 3] > 250) & (ndimage.distance_transform_edt(image[..., 3] > 128) > 3)
    index = ndimage.distance_transform_edt(~known, return_distances=False, return_indices=True)
    rgb = image[..., :3][index[0], index[1]].astype(float) / 255
    lum = rgb.max(-1)
    grain = np.clip((lum + 0.05) / (soft(lum, 9) + 0.05), 0.62, 1.5)
    violet = ramp(0.03, 0.12, soft(np.minimum(rgb[..., 0], rgb[..., 2]) - rgb[..., 1], 2))
    if lining is not None:
        violet = np.maximum(violet, soft(lining, 3))
    violet = violet[..., None]
    tone = np.clip(0.42 + 0.9 * soft(lum, 16), 0.5, 1.0)[..., None]
    noise = np.random.default_rng(7).normal(size=(SIZE, SIZE))
    stone = sum(weight * soft(noise, size) / soft(noise, size).std() for size, weight in ((1.2, 0.03), (4, 0.03), (13, 0.035)))
    grain = np.clip(grain, 0.74, 1.22) * (1 + stone)
    metal = np.array([0.37, 0.385, 0.425]) * (1 - violet) + np.array([0.50, 0.20, 0.72]) * violet
    out = image.copy()
    teal = ramp(0.06, 0.42, soft(rgb[..., 1] - rgb[..., 0], 1))[..., None]
    faded = teal * (1 - np.minimum(shine * 1.4, 1))
    teal = teal - faded
    tone = tone * (1 - faded) + 0.5 * faded
    grain = np.where(faded[..., 0] > 0.02, np.minimum(grain, 1), grain)
    glaze = 0.75 * teal * np.array([0.04, 0.80, 0.70])
    out[..., :3] = np.clip(metal * tone * grain[..., None] * (1 - 0.6 * teal) + glaze, 0, 1) * 255
    out[..., 3] = 255
    return out


pack('head', bare(head))
pack('hood', bare(hood, region(LINING), np.where(xx < reach[:, None], 0, 0.95)[..., None]))
pack('back', bare(back))
pack('wisps', spread(wisps, 90))
strength = light(spread(glow)) * 0.5 + glow[..., 0] / 255 * 0.5
eye_alpha = np.where(ndimage.binary_dilation(eye_masks[0] | eye_masks[1], iterations=3), glow[..., 3], 0) / 255
mouth_alpha = np.where(ndimage.binary_dilation(mouth_mask, iterations=3), glow[..., 3], 0) / 255
channels = [eye_alpha, mouth_alpha, strength, np.ones_like(strength)]
pack('glow', (np.stack(channels, -1) * 255).astype(np.uint8))
Image.fromarray(atlas).save(HERE / 'phantom.webp', quality=88, alpha_quality=92, method=6, exact=True)

verts, faces, solid = [], [], 0
total = 0


def add(points, z, kind, box, tris, sway=0.0, mirror=False, normal=None, part=0):
    global total
    x, y, w, h, _ = BOXES[box]
    a = at[box]
    px = SIZE - 1 - points[:, 0] if mirror else points[:, 0]
    uv = np.stack([a[0] + (px - x) / w * a[2], a[1] + (points[:, 1] - y) / h * a[3]], 1)
    p = np.stack([(points[:, 0] - CENTER[0]), CENTER[1] - points[:, 1], z], 1) * UNIT
    if normal is None:
        cross = np.cross(p[tris[:, 1]] - p[tris[:, 0]], p[tris[:, 2]] - p[tris[:, 0]])
        cross *= np.sign(cross[:, 2:]) * (-1 if kind == BACK else 1)
        normal = np.zeros_like(p)
        for corner in range(3):
            np.add.at(normal, tris[:, corner], cross)
    normal = normal / np.maximum(np.linalg.norm(normal, axis=1, keepdims=True), 1e-9)
    verts.append((p, normal, uv, np.full(len(p), kind + part), np.broadcast_to(sway, len(p))))
    faces.append(tris + total)
    total += len(p)


def outline(mask, step):
    contours, _ = cv2.findContours(mask.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    ring = cv2.approxPolyDP(max(contours, key=cv2.contourArea), 0.7, True)[:, 0].astype(float)
    out = []
    for a, b in zip(ring, np.roll(ring, -1, 0)):
        n = max(1, int(np.ceil(np.linalg.norm(b - a) / step)))
        out += [a + (b - a) * i / n for i in range(n)]
    return np.array(out)


def flat_mesh(mask, spacing, bevel=6):
    inside = ndimage.distance_transform_edt(mask)
    edge = outline(mask, 9)
    points = [edge]
    for inset, step in ((bevel, 11), (bevel + 11, 15)):
        labels, count = ndimage.label(inside > inset)
        points += [outline(labels == i, step) for i in range(1, count + 1) if (labels == i).sum() > 30]
    fixed = np.concatenate(points)
    rows = np.arange(0, SIZE, spacing * 0.866)
    grid = np.concatenate([np.stack([np.arange(0, SIZE, spacing) + (i % 2) * spacing / 2, np.full(len(np.arange(0, SIZE, spacing)), y)], 1) for i, y in enumerate(rows)])
    grid = grid[(grid < SIZE - 1).all(1)]
    grid = grid[inside[grid[:, 1].astype(int), grid[:, 0].astype(int)] > bevel + 6]
    grid = grid[cKDTree(fixed).query(grid)[0] > spacing * 0.6]
    points = np.concatenate([fixed, grid])
    keep = ndimage.binary_dilation(mask)[np.clip(points[:, 1].round().astype(int), 0, SIZE - 1), np.clip(points[:, 0].round().astype(int), 0, SIZE - 1)]
    points = np.unique(points[keep].round(2), axis=0)
    tris = Delaunay(points).simplices
    middle = points[tris].mean(1).round().astype(int)
    tris = tris[ndimage.binary_dilation(mask)[middle[:, 1], middle[:, 0]]]
    corner = points[tris]
    a, b = corner[:, 1] - corner[:, 0], corner[:, 2] - corner[:, 0]
    area = np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0])
    return points, tris[area > 0.5], inside


def sample(image, points):
    return ndimage.map_coordinates(image, [points[:, 1], points[:, 0]], order=1, mode='nearest')


def occlusion(p, tris):
    canvas = np.full((SIZE, SIZE), -400.0, np.float32)
    where = np.stack([p[:, 0] / UNIT + CENTER[0], CENTER[1] - p[:, 1] / UNIT, p[:, 2] / UNIT], 1)
    for tri in tris:
        a, b, c = where[tri]
        low = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)[:2]).astype(int), 0)
        high = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c)[:2]).astype(int) + 1, SIZE)
        det = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(det) < 0.01 or (high <= low).any():
            continue
        gx, gy = np.meshgrid(np.arange(low[0], high[0]), np.arange(low[1], high[1]))
        u = ((b[1] - c[1]) * (gx - c[0]) + (c[0] - b[0]) * (gy - c[1])) / det
        v = ((c[1] - a[1]) * (gx - c[0]) + (a[0] - c[0]) * (gy - c[1])) / det
        z = np.where((u >= 0) & (v >= 0) & (u + v <= 1), u * a[2] + v * b[2] + (1 - u - v) * c[2], -400)
        box = canvas[low[1] : high[1], low[0] : high[0]]
        np.maximum(box, z, out=box)
    open_sky = np.ones(len(p))
    for reach in (5, 14, 34):
        weight = soft(canvas > -399, reach)
        around = soft(np.where(canvas > -399, canvas, 0), reach) / np.maximum(weight, 0.01)
        buried = sample(around, where[:, :2]) - where[:, 2]
        open_sky *= 1 - 0.55 * np.clip((buried - reach * 0.15) / (reach * 1.1 + 6), 0, 1)
    return np.maximum(open_sky, 0.22)


def shell(mask, front, rear, kind, box, spacing, part=0):
    for z_map, side, gap in ((front, kind, spacing), (rear, BACK, spacing * 1.4)):
        points, tris, inside = flat_mesh(mask, gap)
        near = np.clip(sample(inside, points) / (42 if side == BACK else 30), 0, 1)
        round_off = np.sqrt(1 - (1 - near) ** 2)
        round_off[sample(inside, points) <= 1.5] = 0
        seam = sample(front, points) * 0.45 + sample(rear, points) * 0.55
        z = seam + (sample(z_map, points) - seam) * round_off
        add(points, z, side, 'back' if side == BACK else box, tris, mirror=side == BACK, part=part)


def plate(mask, surface, box, kind=METAL, bevel=7, drop=9, thick=26, crown=0, spacing=17, part=0):
    points, tris, inside = flat_mesh(mask, spacing, bevel)
    deep = sample(inside, points)
    slope = np.clip((deep - 1) / (bevel - 1), 0, 1)
    z = sample(surface, points) - drop * (1 - slope) + crown * (1 - np.exp(-deep / 22))
    flat = deep[tris].min(1) >= bevel - 1.2
    first = tris[flat]
    for group in (first, tris[~flat]):
        if len(group):
            used, local = np.unique(group, return_inverse=True)
            add(points[used], z[used], EDGE if kind == METAL and group is not first else kind, box, local.reshape(-1, 3), part=part)
    ring = outline(mask, 14)
    after = np.roll(ring, -1, 0)
    top, top_after = sample(surface, ring) - drop, sample(surface, after) - drop
    count = len(ring)
    along = after - ring
    out = np.stack([along[:, 1], along[:, 0], np.zeros(count)], 1)
    area = (ring[:, 0] * after[:, 1] - after[:, 0] * ring[:, 1]).sum()
    out *= np.sign(area)
    corners = np.concatenate([ring, after, ring, after])
    depth = np.concatenate([top, top_after, top - thick, top_after - thick])
    i = np.arange(count)
    walls = np.concatenate([np.stack([i, i + count, i + 2 * count], 1), np.stack([i + count, i + 3 * count, i + 2 * count], 1)])
    add(corners, depth, kind, box, walls, normal=np.tile(out, (4, 1)), part=part)


ASIDE, SEAT, SLIM = np.radians(18), -10, 0.84


def seated(start):
    global total
    made = range(start, len(verts))
    local = np.concatenate([faces[i] for i in made]) - sum(len(entry[0]) for entry in verts[:start])
    p, normal, uv, kind, hang = [np.concatenate([verts[i][k] for i in made]) for k in range(5)]
    del verts[start:], faces[start:]
    total = sum(len(entry[0]) for entry in verts)
    middle = (PEAK[2] - CENTER[0]) * UNIT
    sin, cos = np.sin(DRAWN), np.cos(DRAWN)
    split = lambda v, x: (cos * x + sin * v[:, 2], cos * v[:, 2] - sin * x)
    width, ahead = split(p, p[:, 0] - middle)
    aside, facing = split(normal, normal[:, 0])
    width = np.maximum(width, 0) * SLIM
    sin, cos = np.sin(ASIDE), np.cos(ASIDE)
    for side in (-1, 1):
        turned = np.stack([side * width * cos - ahead * sin, p[:, 1], side * width * sin + ahead * cos + SEAT * UNIT], 1)
        tilted = np.stack([side * aside * cos - facing * sin, normal[:, 1], side * aside * sin + facing * cos], 1)
        verts.append((turned, tilted, uv, kind, hang))
        faces.append(local + total)
        total += len(p)


start = len(verts)
split = traced((648, 0))[0][0]
rim_w = soft(np.where(xx < split, plate_w, blade_w), 4)
for shape, width, bevel, drop, thick, crown in (
    (RIM, rim_w + 6, 5, 5, 34, 0),
    (LIP, plate_w - 4, 5, 6, 30, 0),
    (HOOD_LOW, plate_w + 4, 7, 9, 30, 4),
    (HOOD_TOP, plate_w, 7, 9, 30, 4),
    (BLADE_TOP, blade_w, 7, 8, 26, 3),
    (BLADE_LOW, blade_w, 6, 7, 26, 0),
):
    plate(region(shape), raised(width), 'hood', bevel=bevel, drop=drop, thick=thick, crown=crown, part=COWL)
points, tris, inside = flat_mesh(hood_mask, 17)
swell = np.sqrt(1 - (1 - np.clip(sample(inside, points) / 20, 0, 1)) ** 2)
add(points, sample(raised(0), points) + sample(core_w, points) * swell / np.sin(DRAWN), METAL, 'hood', tris, part=COWL)
seated(start)
lean = lambda points, slope: slope * (yy - np.array(points)[:, 1].mean())
plate(region(CHEVRON), face + 14 - 0.315 * np.abs(xx - 478), 'head', bevel=7, drop=10, thick=34)
plate(region(WING_TOP_L), face + 12 + lean(WING_TOP_L, 0.3), 'head', bevel=9, drop=13, thick=34, crown=7, part=BROW_LEFT)
plate(region(BROW_R), face + 13 + lean(BROW_R, 0.25), 'head', bevel=9, drop=13, thick=34, crown=7, part=BROW_RIGHT)
plate(region(WING_TOP_R), face + 16 + lean(WING_TOP_R, 0.45), 'head', bevel=8, drop=12, thick=30, crown=6, part=BROW_RIGHT)
under = face - 4 - 0.25 * (yy - 580)
plate(region(WING_LOW_L), under, 'head', bevel=6, drop=8, thick=24, crown=3)
plate(region(WING_LOW_R), under, 'head', bevel=6, drop=8, thick=24, crown=3)
jaw = head_mask & ~region(MOUTH_PLATE) & (yy > 636) & (ndimage.binary_dilation(region(WING_LOW_L) | region(WING_LOW_R), iterations=2) == 0)
plate(largest(jaw * 255), face + 2, 'head', bevel=6, drop=9, thick=30, crown=4)
plate(mouth_mask, face - 20 + 6 * np.exp(-((ax / 60) ** 2)), 'glow', kind=TEETH, bevel=5, drop=7, thick=22, spacing=15)
shell(head_mask, head_front, head_back, HEAD, 'head', 19)
solid = sum(len(f) for f in faces)


def sheet(depth, columns=22, rows=20):
    x, y, w, h, _ = BOXES['wisps']
    gx, gy = np.meshgrid(np.linspace(x + 20, x + w - 20, columns), np.linspace(y + 20, y + h - 20, rows))
    points = np.stack([gx.ravel(), gy.ravel()], 1)
    index = np.arange(columns * rows).reshape(rows, columns)
    a, b, c, d = index[:-1, :-1], index[:-1, 1:], index[1:, :-1], index[1:, 1:]
    tris = np.concatenate([np.stack([a, b, c], -1).reshape(-1, 3), np.stack([b, d, c], -1).reshape(-1, 3)])
    filled = ndimage.maximum_filter(wisps[..., 3], 45) > 8
    tris = tris[sample(filled.astype(float), points[tris].mean(1)) > 0.5]
    used, tris = np.unique(tris, return_inverse=True)
    points, tris = points[used], tris.reshape(-1, 3)
    out = np.abs(points[:, 0] - CENTER[0])
    return points, depth(points, out), tris, 0.55 * ramp(120, 400, out)


points, z, tris, sway = sheet(lambda p, out: -20 - 150 * (out / 400) ** 1.5 + 150 * ramp(650, 950, p[:, 1]))
add(points, z, WISP, 'wisps', tris, sway)
for side in (-1, 1):
    points, _, tris, _ = sheet(lambda p, out: out, 12, 14)
    keep = (points[tris][..., 0] > CENTER[0] - 30).all(1)
    used, tris = np.unique(tris[keep], return_inverse=True)
    points, tris = points[used], tris.reshape(-1, 3)
    reach = points[:, 0] - CENTER[0]
    start = len(verts)
    add(points, np.zeros(len(points)), WISP, 'wisps', tris, 0.5 * ramp(60, 400, reach), normal=np.tile([1.0, 0.0, 0.0], (len(points), 1)))
    p = verts[start][0]
    p[:, 0] = side * (70 + 60 * ramp(0, 380, reach)) * UNIT * (1 - 0.7 * ramp(750, 950, points[:, 1]))
    p[:, 1] -= 0.13 * ramp(60, 300, reach)
    p[:, 2] = (70 + 70 * ramp(650, 950, points[:, 1]) - reach) * UNIT

p, normal, uv, kind, hang = [np.concatenate(part) for part in zip(*verts)]
order = np.concatenate(faces)
open_sky = occlusion(p, order[:solid])
open_sky[kind >= COWL] = np.maximum(open_sky[kind >= COWL], 0.55)
open_sky[(kind % 8 == BACK) | (kind == WISP)] = 1
assert len(p) < 65536 and np.abs(p).max() < 1
data = np.zeros(len(p), dtype=[('p', '<i2', 3), ('kind', 'u1'), ('sway', 'u1'), ('n', 'i1', 3), ('ao', 'u1'), ('uv', '<u2', 2)])
data['p'] = np.round(p * 32767)
data['kind'] = kind
data['sway'] = np.round(np.clip(hang, 0, 1) * 255)
data['n'] = np.round(normal * 127)
data['ao'] = np.round(open_sky * 255)
data['uv'] = np.round(np.clip(uv, 0, 1) * 65535)
numbers = [*at['head'], *BOXES['head'][:4], *at['glow'], *BOXES['glow'][:4], *eyes[0], *eyes[1], *half]
with open(HERE / 'phantom.bin', 'wb') as file:
    file.write(struct.pack('<4I', len(data), order.size, solid * 3, data.itemsize))
    file.write(np.array(numbers, '<f4').tobytes() + data.tobytes() + order.astype('<u2').tobytes())
print('vertices', len(data), 'triangles', len(order), 'solid', solid, 'bounds', p.min(0).round(3), p.max(0).round(3))
