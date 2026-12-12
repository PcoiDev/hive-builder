// Generated data: the accessories the account tab picks from, one per body
// slot, from the Bee Swarm Simulator wiki's item pages. `effects` keeps the
// game's wording, one line per stat ("x1.5 Blue Pollen", "+75000 Capacity"),
// read the same way as a combo's; a bag also holds `capacity` pollen.

import type { Accessory } from "./types"

export const ACCESSORIES: Accessory[] = [
  {
    id: "Pouch",
    slot: "bag",
    capacity: 200,
    effects: [],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/7/79/Pouch.png/revision/latest/scale-to-width-down/96?cb=20190402214811",
  },
  {
    id: "Jar",
    slot: "bag",
    capacity: 750,
    effects: [],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/7/77/Jar.png/revision/latest/scale-to-width-down/96?cb=20190402214910",
  },
  {
    id: "Backpack",
    slot: "bag",
    capacity: 3500,
    effects: [],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/b/b1/Backpack.png/revision/latest/scale-to-width-down/96?cb=20190402215341",
  },
  {
    id: "Canister",
    slot: "bag",
    capacity: 10000,
    effects: ["+30% Convert Rate"],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/5/5f/Canister.png/revision/latest/scale-to-width-down/96?cb=20190402214838",
  },
  {
    id: "Mega-Jug",
    slot: "bag",
    capacity: 25000,
    effects: ["+40% Convert Rate"],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/d/d6/Mega-Jug.png/revision/latest/scale-to-width-down/96?cb=20190403021540",
  },
  {
    id: "Compressor",
    slot: "bag",
    capacity: 50000,
    effects: ["+55% Convert Rate"],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/a/ac/Compressor.png/revision/latest/scale-to-width-down/96?cb=20190403021556",
  },
  {
    id: "Elite Barrel",
    slot: "bag",
    capacity: 125000,
    effects: ["+70% Convert Rate"],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/6/62/Elite_Barrel.png/revision/latest/scale-to-width-down/96?cb=20190403021616",
  },
  {
    id: "Port-O-Hive",
    slot: "bag",
    capacity: 250000,
    effects: ["+100% Convert Rate", "+5% Instant Conversion"],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/4/4a/Port-O-Hive.png/revision/latest/scale-to-width-down/96?cb=20190403021635",
  },
  {
    id: "Blue Port-O-Hive",
    slot: "bag",
    capacity: 400000,
    effects: [
      "+150% Convert Rate",
      "+10% Blue Bee Convert Rate",
      "+10% Instant Blue Conversion",
      "+10% Blue Pollen",
    ],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/5/56/Blue_Port-O-Hive.png/revision/latest/scale-to-width-down/96?cb=20190405220756",
  },
  {
    id: "Red Port-O-Hive",
    slot: "bag",
    capacity: 400000,
    effects: [
      "+150% Convert Rate",
      "+10% Red Bee Convert Rate",
      "+10% Instant Red Conversion",
      "+10% Red Pollen",
    ],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/e/ed/Red_Port-O-Hive.png/revision/latest/scale-to-width-down/96?cb=20190405220757",
  },
  {
    id: "Porcelain Port-O-Hive",
    slot: "bag",
    capacity: 600000,
    effects: [
      "+250% Convert Rate",
      "x1.25 Convert Rate at Hive",
      "+10% Instant Conversion",
      "+50% White Pollen",
    ],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/5/59/Porcelain_O_Hive.png/revision/latest/scale-to-width-down/96?cb=20180718033113",
  },
  {
    id: "Coconut Canister",
    slot: "bag",
    capacity: 1000000,
    effects: [
      "+400% Convert Rate",
      "x1.5 Convert Rate at Hive",
      "+10% Instant Conversion",
      "+10% Instant White Conversion",
      "+100% White Pollen",
      "+Passive: Inspire Coconuts",
      "+Passive: Emergency Coconut Shield",
    ],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/9/9b/Coconut_Canister.png/revision/latest/scale-to-width-down/96?cb=20191006004936",
  },
  {
    id: "B.B.M. Mask",
    slot: "mask",
    effects: [
      "+75000 Capacity",
      "+25 Bee Convert Amount",
      "+50% Honey From Tokens",
      "+1 Blue Bee Attack",
    ],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/f/fd/BBMThumb.png/revision/latest/scale-to-width-down/96?cb=20251210193027",
  },
  {
    id: "Beekeeper's Mask",
    slot: "mask",
    effects: [
      "+20% Pollen",
      "+20% Bee Gather Pollen",
      "+10% Ability Rate",
      "+25% Defense",
    ],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/5/5e/Beekeeper%27s_Mask.png/revision/latest/scale-to-width-down/96?cb=20200403235417",
  },
  {
    id: "Bubble Mask",
    slot: "mask",
    effects: [
      "x1.5 Blue Pollen",
      "x1.5 Capacity",
      "x1.25 Blue Field Capacity",
      "x1.25 Bubble Pollen",
      "+30% Defense",
      "+15% Ability Rate",
      "+Passive: Bubble Bombs",
    ],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/4/42/Bubble_Mask.png/revision/latest/scale-to-width-down/96?cb=20190403020355",
  },
  {
    id: "Demon Mask",
    slot: "mask",
    effects: [
      "x1.5 Red Pollen",
      "+25% Pollen",
      "x1.5 Capacity",
      "x1.5 Red Field Capacity",
      "+20% Instant Red Conversion",
      "+50% Instant Flame Conversion",
      "x1.25 Flame Pollen",
      "+25% Bee Attack",
      "+35% Defense",
      "+20% Ability Rate",
      "+Passive: Ignite (Needs Fire Mask)",
      "+Passive: X-Flame",
    ],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/9/96/Demon_Mask.png/revision/latest/scale-to-width-down/96?cb=20210919013026",
  },
  {
    id: "Diamond Mask",
    slot: "mask",
    effects: [
      "x1.5 Blue Pollen",
      "+15% Instant Blue Conversion",
      "+25% Pollen",
      "x3 Capacity",
      "x1.5 Bubble Pollen",
      "+35% Defense",
      "+20% Ability Rate",
      "+Passive: Bubble Bombs (Needs Bubble Mask)",
      "+Passive: Diamond Drain",
    ],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/7/75/Diamond_Mask.png/revision/latest/scale-to-width-down/96?cb=20190403022722",
  },
  {
    id: "Fire Mask",
    slot: "mask",
    effects: [
      "x1.5 Red Pollen",
      "+15% Instant Red Conversion",
      "x1.5 Capacity",
      "+50% Instant Flame Conversion",
      "+15% Bee Attack",
      "+35% Defense",
      "+15% Ability Rate",
      "+Passive: Ignite",
    ],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/7/70/Fire_Mask.png/revision/latest/scale-to-width-down/96?cb=20190403020251",
  },
  {
    id: "Gummy Mask",
    slot: "mask",
    effects: [
      "+75% Goo",
      "+10% Instant Goo Conversion",
      "x1.25 White Pollen",
      "+25% Pollen",
      "x1.5 Capacity",
      "x1.5 White Field Capacity",
      "+30% Defense",
      "+20% Ability Rate",
      "+Passive: Coin Scatter (Needs Honey Mask)",
      "+Passive: Gummy Morph",
    ],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/5/50/Gummy_Mask.png/revision/latest/scale-to-width-down/96?cb=20210919012419",
  },
  {
    id: "Helmet",
    slot: "mask",
    effects: ["+10% Pollen", "+25% Defense"],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/3/37/Helmet.png/revision/latest/scale-to-width-down/96?cb=20190402215018",
  },
  {
    id: "Honey Mask",
    slot: "mask",
    effects: [
      "+25% Pollen",
      "+25% Bee Gather Pollen",
      "x1.25 Capacity",
      "+50% Honey From Tokens",
      "+80 Bee Convert Amount",
      "+30% Defense",
      "+15% Ability Rate",
      "+Passive: Coin Scatter",
    ],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/f/f0/Honey_Mask.png/revision/latest/scale-to-width-down/96?cb=20190403022334",
  },
  {
    id: "Mondo B.B.M. Mask",
    slot: "mask",
    effects: [
      "+250000 Capacity",
      "+50 Bee Convert Amount",
      "+100% Honey From Tokens",
      "+1 Bee Attack",
    ],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/0/00/Mondo_Bubble_Bee_Man_Mask.png/revision/latest/scale-to-width-down/96?cb=20181225185556",
  },
  {
    id: "Propeller Hat",
    slot: "mask",
    effects: [
      "+15% Pollen",
      "+5% Ability Rate",
      "+10% Defense",
      "+10 Jump Power",
    ],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/9/96/Propeller_Hat.png/revision/latest/scale-to-width-down/96?cb=20190403022321",
  },
  {
    id: "Strange Goggles",
    slot: "mask",
    effects: ["+77 Capacity", "+7% Defense"],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/4/45/Strange_Goggles.png/revision/latest/scale-to-width-down/96?cb=20201123141044",
  },
  {
    id: "Belt Bag",
    slot: "belt",
    effects: ["+25000 Capacity", "+20 Bee Convert Amount", "+50% Loot Luck"],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/c/c0/Belt_Bag.png/revision/latest/scale-to-width-down/96?cb=20190403022426",
  },
  {
    id: "Belt Pocket",
    slot: "belt",
    effects: ["+5000 Capacity", "+10 Bee Convert Amount", "+25% Loot Luck"],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/f/f2/Belt_Pocket.png/revision/latest/scale-to-width-down/96?cb=20190402215230",
  },
  {
    id: "Coconut Belt",
    slot: "belt",
    effects: [
      "+350000 Capacity",
      "+75% Capacity",
      "+120 Bee Convert Amount",
      "+102% Loot Luck",
      "+100% Honey From Tokens",
      "x1.1 Coconut Field Pollen",
      "+10% Gifted Bee Pollen",
      "+1 Bee Attack",
      "+Passive: Petal Storm (Needs Petal Belt)",
      "+Passive: Combo Coconuts",
    ],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/2/23/Coconut_Belt.png/revision/latest/scale-to-width-down/96?cb=20240525131914",
  },
  {
    id: "Honeycomb Belt",
    slot: "belt",
    effects: [
      "+150000 Capacity",
      "+25% Capacity",
      "+75 Bee Convert Amount",
      "+100% Loot Luck",
      "+20% Buzz Bomb Pollen",
      "+50% Honey From Tokens",
      "+1 White Bee Attack",
    ],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/4/41/Image-2.png/revision/latest/scale-to-width-down/96?cb=20190317064222",
  },
  {
    id: "Mondo Belt Bag",
    slot: "belt",
    effects: ["+100000 Capacity", "+50 Bee Convert Amount", "+75% Loot Luck"],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/a/ad/Mondo_Belt_Bag.png/revision/latest/scale-to-width-down/96?cb=20190403020419",
  },
  {
    id: "Petal Belt",
    slot: "belt",
    effects: [
      "+250000 Capacity",
      "+50% Capacity",
      "+100 Bee Convert Amount",
      "+101% Loot Luck",
      "+75% Honey From Tokens",
      "+30% Buzz Bomb Pollen",
      "+1 White Bee Attack",
      "+Passive: Petal Storm",
    ],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/0/0d/Petal_Belt.png/revision/latest/scale-to-width-down/96?cb=20210402170808",
  },
  {
    id: "Basic Boots",
    slot: "boots",
    effects: ["+4 Player Movespeed", "+2 Movement Collection"],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/7/7c/Basic_Boots.png/revision/latest/scale-to-width-down/96?cb=20190402214940",
  },
  {
    id: "Beekeeper's Boots",
    slot: "boots",
    effects: [
      "+25% Bee Gather Pollen",
      "+6 Player Movespeed",
      "+20 Jump Power",
      "+10 Movement Collection",
      "+1 Bee Attack",
    ],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/8/89/Beekeeper%27s_Boots.png/revision/latest/scale-to-width-down/96?cb=20190403024614",
  },
  {
    id: "Coconut Clogs",
    slot: "boots",
    effects: [
      "+15% Pollen",
      "x1.15 Coconut Field Pollen",
      "+25% Honey From Tokens",
      "+2 Bee Attack",
      "+7 Player Movespeed",
      "+22 Jump Power",
      "+14 Movement Collection",
      "+Passive: Coconut Haste",
    ],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/b/b2/CoconutClogsShop.png/revision/latest/scale-to-width-down/96?cb=20191006004608",
  },
  {
    id: "Gummy Boots",
    slot: "boots",
    effects: [
      "+25% Goo",
      "+20% Pollen",
      "+50% Honey From Tokens",
      "+3 Bee Attack",
      "+9 Player Movespeed",
      "+22 Jump Power",
      "+16 Movement Collection",
      "+Passive: Coconut Haste",
      "+Passive: Goo Trail",
    ],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/f/fb/Gummy_Boots.png/revision/latest/scale-to-width-down/96?cb=20181128213854",
  },
  {
    id: "Hiking Boots",
    slot: "boots",
    effects: [
      "+5 Player Movespeed",
      "+10 Jump Power",
      "+6 Movement Collection",
      "+1 Bee Attack",
    ],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/1/1e/Hiking_Boots.png/revision/latest/scale-to-width-down/96?cb=20190403022412",
  },
  {
    id: "Bomber Guard",
    slot: "leftGuard",
    effects: ["+15000 Capacity", "+5% White Pollen", "+15% Bomb Pollen"],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/7/7b/Bomber_Guard.png/revision/latest/scale-to-width-down/96?cb=20190403022713",
  },
  {
    id: "Crimson Guard",
    slot: "leftGuard",
    effects: [
      "+250000 Capacity",
      "+50% Red Pollen",
      "+20% Red Bomb Pollen",
      "+3 Red Bee Attack",
      "+10% Defense",
      "+10% Critical Chance",
      "+Passive: Focus Pulser",
    ],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/1/17/Crimson_Guard.png/revision/latest/scale-to-width-down/96?cb=20181128090650",
  },
  {
    id: "Elite Red Guard",
    slot: "leftGuard",
    effects: [
      "+75000 Capacity",
      "+25% Red Pollen",
      "+7% Defense",
      "+5% Critical Chance",
      "+1 Red Bee Attack",
    ],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/5/56/Elite_Red_Guard.png/revision/latest/scale-to-width-down/96?cb=20190403020221",
  },
  {
    id: "Looker Guard",
    slot: "leftGuard",
    effects: ["+15000 Capacity", "+1% Critical Chance", "+25% Critical Power"],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/d/dd/Looker_Guard-0.png/revision/latest/scale-to-width-down/96?cb=20200404011143",
  },
  {
    id: "Red Guard",
    slot: "leftGuard",
    effects: [
      "+25000 Capacity",
      "+15% Red Pollen",
      "+5% Defense",
      "+1 Red Bee Attack",
    ],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/4/4c/Red_Guard.png/revision/latest/scale-to-width-down/96?cb=20190403020205",
  },
  {
    id: "Riley Guard",
    slot: "leftGuard",
    effects: [
      "+150000 Capacity",
      "+35% Red Pollen",
      "+10% Defense",
      "+8% Critical Chance",
      "+2 Red Bee Attack",
    ],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/f/f8/Riley_Guard.png/revision/latest/scale-to-width-down/96?cb=20190403020236",
  },
  {
    id: "Blue Guard",
    slot: "rightGuard",
    effects: [
      "+25000 Capacity",
      "+15% Blue Pollen",
      "+5% Defense",
      "+1 Blue Bee Attack",
    ],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/9/94/Blue_Guard.png/revision/latest/scale-to-width-down/96?cb=20190403020304",
  },
  {
    id: "Brave Guard",
    slot: "rightGuard",
    effects: ["+15000 Capacity", "+5% White Pollen", "+1 White Bee Attack"],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/a/a1/Brave_Guard.png/revision/latest/scale-to-width-down/96?cb=20190403022436",
  },
  {
    id: "Bucko Guard",
    slot: "rightGuard",
    effects: [
      "+150000 Capacity",
      "+35% Blue Pollen",
      "+10% Blue Bomb Pollen",
      "+10% Defense",
      "+75% Critical Power",
      "+2 Blue Bee Attack",
    ],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/2/22/Bucko_Guard.png/revision/latest/scale-to-width-down/96?cb=20190403020330",
  },
  {
    id: "Cobalt Guard",
    slot: "rightGuard",
    effects: [
      "+250000 Capacity",
      "+50% Blue Pollen",
      "+20% Blue Bomb Pollen",
      "+3 Blue Bee Attack",
      "+10% Defense",
      "+100% Critical Power",
      "+Passive: Haste Pulser",
    ],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/3/3c/Cobalt_Guard.png/revision/latest/scale-to-width-down/96?cb=20181128090512",
  },
  {
    id: "Elite Blue Guard",
    slot: "rightGuard",
    effects: [
      "+75000 Capacity",
      "+25% Blue Pollen",
      "+7% Defense",
      "+50% Critical Power",
      "+1 Blue Bee Attack",
    ],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/8/8b/Elite_Blue_Guard.png/revision/latest/scale-to-width-down/96?cb=20190403020315",
  },
  {
    id: "Hasty Guard",
    slot: "rightGuard",
    effects: ["+15000 Capacity", "+1% Bee Movespeed", "x1.1 Player Movespeed"],
    image:
      "https://static.wikia.nocookie.net/bee-swarm-simulator/images/1/10/Hasty_Guard.png/revision/latest/scale-to-width-down/96?cb=20190403022730",
  },
]
