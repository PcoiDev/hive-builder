// Who made this and where to find them: the footer's name links back to the
// portfolio, and its icons to the same profiles the portfolio's footer lists.

import { siDiscord, siGithub, siRoblox, type SimpleIcon } from "simple-icons"

export const SITE = {
  title: "BSS Hive Builder",
  /** The name link previews show above the title. */
  siteName: "Bee Swarm Simulator",
  description:
    "Plan your Bee Swarm Simulator hive: drag in bees and combos, add beequips, amulets and gear, and watch every stat and combo bonus add up.",
  author: "PcoiDev",
  /** The portfolio this tool comes from. */
  url: "https://pcoi.dev",
  /** Where the code lives. */
  repo: "https://github.com/PcoiDev/hive-builder",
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
