// One icon set for the whole app (Lucide), addressed by meaning so data files can name an icon without importing it.
import {
  ArrowRight, ArrowUpDown, Building2, Bus, Car, CarTaxiFront, Check, ChevronsRight, Clapperboard, Coffee, Database, Flower2,
  Gamepad2, GraduationCap, Hospital, IceCreamCone, Landmark, Lightbulb, Link, LocateFixed, MapPin, MapPinned, Martini, Network,
  Pause, Play, Plus, RotateCcw, Route, Search, ShoppingBag, SkipBack, StepForward, TrainFront, TramFront, Trees, TriangleAlert,
  UsersRound, UtensilsCrossed, Footprints, X, House,
} from 'lucide-react';

const ICONS = {
  walk: Footprints, auto: CarTaxiFront, cab: Car, bus: Bus, metro: TramFront, mmts: TrainFront, transit: TramFront,
  movie: Clapperboard, food: UtensilsCrossed, cafe: Coffee, dessert: IceCreamCone, mall: ShoppingBag, games: Gamepad2,
  nightlife: Martini, outdoors: Trees, culture: Landmark,
  area: House, hospital: Hospital, education: GraduationCap, office: Building2, worship: Flower2, landmark: MapPin,
  search: Search, locate: LocateFixed, pin: MapPinned, swap: ArrowUpDown, close: X, plus: Plus, check: Check, arrow: ArrowRight,
  hint: Lightbulb, warn: TriangleAlert, data: Database, link: Link, route: Route, people: UsersRound, graph: Network,
  play: Play, pause: Pause, replay: RotateCcw, first: SkipBack, step: StepForward, last: ChevronsRight,
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  const C = ICONS[name];
  return <C size={size} strokeWidth={1.9} aria-hidden className="icon" />;
}
