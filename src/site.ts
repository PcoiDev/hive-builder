// Who made this and where to find them: the footer's name links back to the
// portfolio, and its icons to the same profiles the portfolio's footer lists.

import { siDiscord, siGithub, siRoblox, type SimpleIcon } from "simple-icons"

export const SITE = {
  title: "Hive Builder",
  description:
    "plan a bee swarm simulator hive: drag bees and whole combos in, see the stats and every bonus and malus add up.",
  author: "PcoiDev",
  /** The portfolio this tool comes from. */
  url: "https://pcoi.dev",
}

export interface SocialLink {
  label: string
  url: string
  icon: SimpleIcon
}

export const SOCIAL_LINKS: SocialLink[] = [
  { label: "GitHub", url: "https://github.com/PcoiDev", icon: siGithub },
  {
    label: "Roblox",
    url: "https://www.roblox.com/users/521059478/profile",
    icon: siRoblox,
  },
  {
    label: "Discord",
    url: "https://discord.com/users/756858556816556103",
    icon: siDiscord,
  },
]
