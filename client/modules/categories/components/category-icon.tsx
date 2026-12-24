import {
  Activity01Icon,
  Baby01Icon,
  Backpack01Icon,
  Bathtub01Icon,
  Book02Icon,
  BookOpen01Icon,
  Briefcase01Icon,
  CableIcon,
  Camera01Icon,
  CleaningBucketIcon,
  Coffee01Icon,
  ContainerIcon,
  DiamondIcon,
  DishWasherIcon,
  DropletIcon,
  FlashIcon,
  FridgeIcon,
  GridViewIcon,
  HeadphonesIcon,
  HighHeels01Icon,
  Home01Icon,
  KeyboardIcon,
  LaptopIcon,
  Layers01Icon,
  Leaf01Icon,
  Pan01Icon,
  Plug01Icon,
  PuzzleIcon,
  RunningShoesIcon,
  Shirt01Icon,
  SmartPhone01Icon,
  SmartWatch01Icon,
  SparklesIcon,
  ToyBrickIcon,
  Tv01Icon,
  WashingMachineIcon,
  WeightScaleIcon,
} from "@hugeicons/core-free-icons";

import { Icon, type IconSvgElement } from "~/ui/icon";

/** The icons a category can have, by the name the server stores (PRD §3.3).
 * Named one by one: the whole set would end up in the bundle. */
const ICONS: Record<string, IconSvgElement> = {
  Activity01Icon,
  Baby01Icon,
  Backpack01Icon,
  Bathtub01Icon,
  Book02Icon,
  BookOpen01Icon,
  Briefcase01Icon,
  CableIcon,
  Camera01Icon,
  CleaningBucketIcon,
  Coffee01Icon,
  ContainerIcon,
  DiamondIcon,
  DishWasherIcon,
  DropletIcon,
  FlashIcon,
  FridgeIcon,
  HeadphonesIcon,
  HighHeels01Icon,
  Home01Icon,
  KeyboardIcon,
  LaptopIcon,
  Layers01Icon,
  Leaf01Icon,
  Pan01Icon,
  Plug01Icon,
  PuzzleIcon,
  RunningShoesIcon,
  Shirt01Icon,
  SmartPhone01Icon,
  SmartWatch01Icon,
  SparklesIcon,
  ToyBrickIcon,
  Tv01Icon,
  WashingMachineIcon,
  WeightScaleIcon,
};

export function CategoryIcon({
  name,
  size,
  className,
}: {
  name: string | null;
  size: number;
  className?: string;
}) {
  return (
    <Icon
      icon={ICONS[name ?? ""] ?? GridViewIcon}
      size={size}
      className={className}
    />
  );
}
