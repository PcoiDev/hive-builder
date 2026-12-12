# hive-builder

Plan a Bee Swarm Simulator hive in the browser: drag bees and whole combos in,
see the stats and every bonus and malus add up, read a hive from an in-game
screenshot, and let the optimizer line up more combos.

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
- `public/hive-builder/faces/`: the bee faces

Bee, beequip, amulet, accessory and tool data come from the
[Bee Swarm Simulator wiki](https://bee-swarm-simulator.fandom.com/) (CC BY-SA).
A fan-made tool, not affiliated with Onett or Roblox Corporation.
