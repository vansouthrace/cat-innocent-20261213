# It Unrolled Itself, Obviously

[![make.fun bounty](https://make.fun/badge/u-ikancesi-one-image-the-cat-is-innocent-12088b7c.svg)](https://make.fun/c/u-ikancesi-one-image-the-cat-is-innocent-12088b7c)
[![make.fun rank](https://make.fun/badge/u-ikancesi-one-image-the-cat-is-innocent-12088b7c/vansouthrace/cat-innocent-20261213/rank.svg)](https://make.fun/c/u-ikancesi-one-image-the-cat-is-innocent-12088b7c)
[![make.fun reward](https://make.fun/badge/u-ikancesi-one-image-the-cat-is-innocent-12088b7c/vansouthrace/cat-innocent-20261213/reward.svg)](https://make.fun/c/u-ikancesi-one-image-the-cat-is-innocent-12088b7c)

Entry for the make.fun bounty **One Image: The Cat Is Innocent**:
https://make.fun/bounty/u-ikancesi-one-image-the-cat-is-innocent-12088b7c

## The picture

A serene orange tabby sits in perfect composure — eyes closed, brows
raised, paws placed neatly side by side — while wearing the entire
toilet roll as a bridal veil. The paper drapes down both sides of its
head, wraps its body like a sash of honour, loops across the bathroom
floor, and ends at the empty cardboard tube resting by its paw. On the
wall behind it, the holder keeps only a bare tube and one torn scrap.

The cat has never done anything wrong in its life. The paper clearly
unrolled itself, gift-wrapped the cat, and tidied the tube away out of
respect. No caption needed: one glance at the veil, the wrap, and the
empty tube tells the whole story, even at thumbnail size.

## Why this gag

The brief asks for a cat acting a little *too* calm beside unmistakable
evidence of its own harmless mischief, readable at thumbnail size with
no caption. So the evidence is not beside the cat — it is *on* the cat,
covering most of the frame in high-contrast white against a teal tiled
wall, while the cat's face stays big, centered, and serenely blameless:
closed eyes, raised brows, tidy whiskers, a blush of modesty, and
innocence sparkles. Three corroborating clues close the case: the
perforated paper itself, the empty tube at its paw, and the bare holder
on the wall. Nothing is harmed except one (1) toilet roll.

## How it is made

`main.ts` is a self-contained Node program (built-ins only: `fs`,
`zlib`, `path` — no dependencies, no network). It contains a small
rasterizer (ellipses, polygons, thick paths, arcs, bezier ribbons with
perforation dashes) and a minimal PNG encoder (CRC32 + zlib deflate).
The scene is rendered at 2x and downscaled for anti-aliasing.

## Run

```sh
node main.ts
```

Writes a single 1024x1024 PNG (well under 1 MiB) to
`/output/entry.png`. Set `OUTPUT_PATH` to write somewhere else for
local testing.

## License

MIT
