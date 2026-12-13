# BSS Hive Builder

Plan your Bee Swarm Simulator hive: drag in bees and combos, add beequips,
amulets and gear, and watch every stat and combo bonus add up.

**Live:** https://hive-builder.vercel.app

## What it does

- **Hive:** 25 to 50 slots. Drag bees in, swap them, set their level, gifted
  and mutation. Shift + click selects several bees.
- **Combos:** drag a whole combo onto the hive. The list shows the active
  combos and the ones you're close to finishing.
- **Stats:** every stat in one line, with a click to see what raises or lowers
  it. Capacity, pollen, conversion and attack come out as numbers.
- **Account:** your tool, bag, mask, belt, boots, guards and amulets count in
  the stats.
- **Optimizer:** rearranges your bees, or adds the ones combos need, for more
  combos (of one color if you pick it), pollen, conversion, attack or capacity.
- **Screenshot reader:** reads a hive from an in-game screenshot.
- **Sharing:** a link, a picture, or a JSON file to export and import.
- **Presets:** ready-made hives, each with who made it, to load in one click.

## Run it

```sh
npm install
npm run dev
```

Then open http://localhost:4321. `npm run build` writes a static site to
`dist/`.

## Where things are

- `src/hive-builder/`: the builder (hive, combos, stats, optimizer, screenshot reader)
- `src/components/`: the UI pieces, the footer and the background
- `public/hive-builder/faces/`: the bee faces, as copied from the game (the
  screenshot reader matches against them)
- `public/hive-builder/faces-wide/`: the same faces with their edges carried
  outward, the ones the hive draws; `node scripts/pad-faces.mjs` rebuilds
  them after a face is added or changed
- `src/hive-builder/scan-digits.ts`: the digits of the font the game prints
  levels in, for the screenshot reader; `node scripts/digits.mjs` rebuilds it
  (it says which two packages to install first)

## Adding a preset

Export the hive from the site, add a `name` and an `author` at the top of the
file, and put it in `src/hive-builder/presets/`. The
[presets guide](src/hive-builder/presets/README.md) has the details. To get
yours on the live site, contact pcoidev on
[Discord](https://discord.com/users/756858556816556103).

## License

The code is under the [GNU AGPL v3](LICENSE). You can use, change and share
it, but any copy or fork you share, including one you run as a website, has
to stay open source under the same license.

The bee, beequip, amulet, accessory and tool data come from the
[Bee Swarm Simulator wiki](https://bee-swarm-simulator.fandom.com/) and stay
under its CC BY-SA license. Bee Swarm Simulator and its art belong to Onett;
Roblox is a trademark of Roblox Corporation. This is a fan-made tool, not
affiliated with either.
