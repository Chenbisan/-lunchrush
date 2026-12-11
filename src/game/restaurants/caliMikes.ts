import type { Restaurant } from "../types.ts";

/**
 * Cali Mike's: a sub shop run the way real sub shops run. Meat and cheese are
 * sliced to order, the sub is built down the line, and most people order it
 * "Cali Way" (onion, lettuce, tomato, red wine vinegar, oil and spices).
 * Workflow is modelled on real shops; every name here is our own.
 */
export const caliMikes: Restaurant = {
  id: "cali-mikes",
  name: "Cali Mike's",
  tagline: "Subs sliced fresh, served fast. Can you survive the lunch rush?",
  ingredients: [
    { id: "white", name: "White", kind: "bread", color: "#f3dfb3", icon: "🥖", orderWeight: 7 },
    { id: "rosemary", name: "Rosemary Parm", kind: "bread", color: "#d9a85e", icon: "🌿", orderWeight: 3 },
    { id: "glutenfree", name: "Gluten-Free", kind: "bread", color: "#efe3c8", icon: "🍞", orderWeight: 1, loafLength: 7.5, onlySizes: ["regular"] },

    { id: "turkey", name: "Turkey", kind: "meat", color: "#f1cfae" },
    { id: "ham", name: "Ham", kind: "meat", color: "#f4a6a6" },
    { id: "salami", name: "Salami", kind: "meat", color: "#b8404a" },
    { id: "pepperoni", name: "Pepperoni", kind: "meat", color: "#d0523a" },
    { id: "roastbeef", name: "Roast Beef", kind: "meat", color: "#8c4a3c" },

    { id: "provolone", name: "Provolone", kind: "cheese", color: "#fff1c2", icon: "🧀" },
    { id: "swiss", name: "Swiss", kind: "cheese", color: "#fbf3d6", icon: "🧀" },

    { id: "onion", name: "Onion", kind: "topping", color: "#efe6f5", icon: "🧅" },
    { id: "lettuce", name: "Lettuce", kind: "topping", color: "#9ad46b", icon: "🥬" },
    { id: "tomato", name: "Tomato", kind: "topping", color: "#ec4a3c", icon: "🍅" },
    { id: "pickles", name: "Pickles", kind: "topping", color: "#6e9b3a", icon: "🥒" },
    { id: "bananapeppers", name: "Banana Peppers", kind: "topping", color: "#f2d64b", icon: "🫑" },
    { id: "jalapenos", name: "Jalapeños", kind: "topping", color: "#3f8f3a", icon: "🌶️" },
    { id: "avocado", name: "Avocado", kind: "topping", color: "#a6c95a", icon: "🥑" },
    { id: "bacon", name: "Bacon", kind: "topping", color: "#c0573e", icon: "🥓" },

    { id: "vinegar", name: "Vinegar", kind: "sauce", color: "#9b2d4a", icon: "🍷" },
    { id: "oil", name: "Oil", kind: "sauce", color: "#d8c25a", icon: "🫒" },
    { id: "spices", name: "Spices", kind: "sauce", color: "#7a8a4a", icon: "🧂" },
    { id: "mayo", name: "Mayo", kind: "sauce", color: "#fbf6e6" },
    { id: "mustard", name: "Mustard", kind: "sauce", color: "#f2c230" },
  ],
  menu: [
    { id: "sunset", number: 1, name: "Sunset Strip", meats: ["ham"], cheeses: ["provolone"], extras: [], price: { mini: 8.25, regular: 11.25, giant: 17.95 }, popularity: 2 },
    { id: "venice", number: 2, name: "Venice Beach Turkey", meats: ["turkey"], cheeses: ["provolone"], extras: [], price: { mini: 8.75, regular: 11.95, giant: 18.95 }, popularity: 3 },
    { id: "northbeach", number: 3, name: "North Beach Italian", meats: ["ham", "salami", "pepperoni"], cheeses: ["provolone"], extras: [], price: { mini: 8.95, regular: 12.25, giant: 19.45 }, popularity: 4 },
    { id: "bigsur", number: 4, name: "Big Sur Club", meats: ["turkey", "ham"], cheeses: ["swiss"], extras: ["bacon"], price: { mini: 9.45, regular: 12.95, giant: 20.45 }, popularity: 2 },
    { id: "rosebowl", number: 5, name: "Rose Bowl Roast Beef", meats: ["roastbeef"], cheeses: ["provolone"], extras: [], price: { mini: 9.25, regular: 12.75, giant: 19.95 }, popularity: 2 },
    { id: "goldengate", number: 6, name: "Golden Gate Veggie", meats: [], cheeses: ["swiss", "provolone"], extras: ["avocado", "bananapeppers"], price: { mini: 7.95, regular: 10.75, giant: 16.95 }, popularity: 1 },
  ],
  houseStyle: { name: "Cali Way", toppings: ["onion", "lettuce", "tomato"], sauces: ["vinegar", "oil", "spices"] },
  customToppings: ["onion", "lettuce", "tomato", "pickles", "bananapeppers", "jalapenos", "avocado"],
  customSauces: ["vinegar", "oil", "spices", "mayo", "mustard"],
  shift: {
    lengthSec: 240,
    openHour: 11,
    closeHour: 14,
    baseRate: 2.4,
    peakRate: 4.2,
    peakAt: 0.45,
    linePatience: 35,
    foodPatience: 75,
    maxLine: 6,
    boards: 2,
    sliceSec: { mini: 1.2, regular: 1.8, giant: 2.6 },
    wrapSec: 0.8,
    startStars: 4,
    passStars: 3,
    failStars: 1,
  },
  customers: {
    names: ["Alex", "Bea", "Carlos", "Dee", "Eli", "Fern", "Gabe", "Hana", "Ivan", "Jo", "Kai", "Lupe", "Mo", "Nia", "Omar", "Pia", "Quinn", "Rosa", "Sam", "Tess", "Uma", "Vic", "Wes", "Xochi", "Yuki", "Zeke"],
    icons: ["🧑‍💼", "👷", "🧑‍🎓", "🧑‍⚕️", "🧑‍🔧", "🧑‍🏫", "👮", "🧑‍💻", "🧑‍🌾", "🧑‍🎨", "🏄", "🚴"],
  },
};
