// Shared types for restaurants, orders and the shift engine.
// Restaurants are pure data (src/game/restaurants/); the engine (engine.ts) runs any of them.

export type Size = "mini" | "regular" | "giant";
export const SIZES: readonly Size[] = ["mini", "regular", "giant"];

export type IngredientKind = "bread" | "meat" | "cheese" | "topping" | "sauce";

export interface Ingredient {
  id: string;
  name: string;
  kind: IngredientKind;
  /** Swatch colour for the button and the sub on the board. */
  color: string;
  /** Optional emoji shown on the button. */
  icon?: string;
  /** Breads: how often customers ask for it (default 3 for the first bread, 2 otherwise). */
  orderWeight?: number;
  /** Breads: length of one loaf or roll in inches (default: one giant). */
  loafLength?: number;
  /** Breads: the only sizes it comes in (e.g. gluten-free rolls). */
  onlySizes?: Size[];
}

export interface MenuItem {
  id: string;
  /** Menu board number, e.g. 3 for "#3". */
  number: number;
  name: string;
  /** Sliced to order on the slicer. */
  meats: string[];
  cheeses: string[];
  /** Toppings that always come on it (e.g. bacon), on top of whatever the customer picks. */
  extras: string[];
  price: Record<Size, number>;
  /** Relative popularity when customers pick what to order. */
  popularity: number;
}

/** The one-tap house style (e.g. "Cali Way": onion, lettuce, tomato, vinegar, oil, spices). */
export interface HouseStyle {
  name: string;
  toppings: string[];
  sauces: string[];
}

export interface ShiftConfig {
  /** Real seconds the shift lasts. */
  lengthSec: number;
  /** Shown on the clock: the shift runs from openHour to closeHour. */
  openHour: number;
  closeHour: number;
  /** Customers per real minute at the quietest point. */
  baseRate: number;
  /** Extra customers per minute at the peak of the rush. */
  peakRate: number;
  /** Where the rush peaks, as a fraction of the shift (0..1). */
  peakAt: number;
  /** Seconds a customer will wait in line to order. */
  linePatience: number;
  /** Seconds a customer will wait for their food once ordered (giant subs get +10). */
  foodPatience: number;
  /** Most customers in line; anyone arriving to a full line walks away. */
  maxLine: number;
  /** Prep boards: how many orders can be built at once. */
  boards: number;
  /** Seconds the slicer takes per meat or cheese, by size. */
  sliceSec: Record<Size, number>;
  /** Seconds to wrap a finished sub. */
  wrapSec: number;
  startStars: number;
  /** Stars needed at closing to survive the rush. */
  passStars: number;
  /** Below this the manager sends you home early. */
  failStars: number;
}

export interface Restaurant {
  id: string;
  name: string;
  tagline: string;
  ingredients: Ingredient[];
  menu: MenuItem[];
  houseStyle: HouseStyle;
  /** Toppings and sauces a custom order can draw from (house style ones included). */
  customToppings: string[];
  customSauces: string[];
  shift: ShiftConfig;
  customers: { names: string[]; icons: string[] };
}

export interface Order {
  id: number;
  itemId: string;
  size: Size;
  bread: string;
  /** Everything that must end up on the sub, sorted. Includes the item's extras. */
  toppings: string[];
  sauces: string[];
  /** For the ticket: "Cali Way", "Cali Way, no onion, + pickles", or null for a custom order. */
  styleLabel: string | null;
}
