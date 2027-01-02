"use client";

import { AppHeader, type NavItem } from "@enigmic-co/ui/AppHeader";
import { originalTheme } from "@/lib/theme";
import { Home, Layers, Search, Shapes } from "lucide-react";

const navItems: NavItem[] = [
  { href: "/", label: "Home", icon: Home, exact: true },
  { href: "/browse", label: "Browse", icon: Search },
  { href: "/sets", label: "Sets", icon: Layers },
  { href: "/archetypes", label: "Archetypes", icon: Shapes },
];

// The shared Enigmic header (@enigmic-co/ui, styling guide D-064). cards-web has
// no customer sign-in yet, so the right side is the theme control alone. Four
// links don't fit a 360px phone, so below `sm` (or `md` in v1) they go into the Menu button.
export function AppNav() {
  return (
    <AppHeader
      brand={{ href: "/", iconSrc: "/icon.svg", name: "Enigmic Cards" }}
      nav={navItems}
      phoneMenu
      menuBelow={originalTheme ? "md" : undefined}
    />
  );
}
