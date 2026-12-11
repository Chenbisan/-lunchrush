import "./style.css";
import { restaurants } from "../game/restaurants/index.ts";
import type { Restaurant } from "../game/types.ts";
import { renderShopResults, runShop } from "./shop/run.ts";
import { renderTitle } from "./ui/screens.ts";

const app = document.getElementById("app")!;
let stop: (() => void) | undefined;

function home() {
  stop?.();
  renderTitle(app, restaurants, play);
}

function play(r: Restaurant) {
  stop?.();
  stop = runShop(app, r, (s) => {
    stop?.();
    stop = undefined;
    renderShopResults(app, s, () => play(r), home);
  });
}

home();
